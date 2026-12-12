import { applyChanges, difference } from './text';
import type { Change, HostMessage, Request, Snapshot } from './protocol';

const TYPING_IDLE_MS = 120;
const TYPING_MAX_MS = 200;
export type Typing = 'insert' | 'delete.backward' | 'delete.forward';

export type Recovery = {
  base: Snapshot;
  text: string;
  submitted?: string;
  savedText?: string;
  conflicted?: boolean;
};
export class Projection {
  snapshot?: Snapshot;
  text = '';
  sessionId = '';
  conflict = '';
  notice = '';
  private composing = false;
  private typing?: {
    kind: Typing;
    started: number;
    timer: ReturnType<typeof setTimeout>;
  };
  private sequence = 0;
  private flight?: {
    id: string;
    text: string;
    baseVersion: number;
    observedVersion?: number;
    acknowledgedVersion?: number;
  };
  private operation?: { id: string; method: string };
  private operations: ('save' | 'undo' | 'redo')[] = [];
  private recoveryBase?: Snapshot;
  private savedText?: string;
  constructor(
    private readonly send: (request: Request) => void,
    private readonly persist: (state: Recovery) => void
  ) {}

  initialize(snapshot: Snapshot, sessionId: string, recovery?: Recovery): void {
    this.clearTyping();
    this.snapshot = snapshot;
    this.sessionId = sessionId;
    const unsaved =
      recovery &&
      (recovery.base.dirty ||
        (recovery.savedText !== undefined &&
          recovery.savedText !== recovery.base.text));
    this.text =
      recovery &&
      (recovery.text !== recovery.base.text ||
        (recovery.submitted !== undefined &&
          recovery.text !== recovery.submitted) ||
        unsaved ||
        recovery.conflicted) &&
      recovery.text !== snapshot.text
        ? recovery.text
        : snapshot.text;
    this.flight = undefined;
    this.operation = undefined;
    this.operations = [];
    this.conflict = '';
    this.notice = '';
    this.composing = false;
    this.recoveryBase = undefined;
    this.savedText = recovery?.savedText;
    const restoreDirty =
      recovery &&
      unsaved &&
      !snapshot.dirty &&
      recovery.base.generation !== snapshot.generation &&
      recovery.savedText === snapshot.text;
    if (
      this.text !== snapshot.text &&
      (recovery?.conflicted ||
        recovery?.base.uri !== snapshot.uri ||
        (!restoreDirty &&
          recovery?.base.text !== snapshot.text &&
          recovery?.submitted !== snapshot.text))
    ) {
      this.recoveryBase = recovery?.base;
      this.fail('Document changed while the editor was disconnected.');
    }
    if (!this.conflict && !snapshot.dirty) this.savedText = snapshot.text;
    this.remember();
    this.flush();
  }

  local(text: string, kind?: Typing): void {
    if (this.typing && this.typing.kind !== kind) this.finishTyping();
    this.text = text;
    this.remember();
    if (kind && !this.composing && !this.conflict) {
      const now = Date.now();
      const started = this.typing?.started ?? now;
      this.clearTyping();
      this.typing = {
        kind,
        started,
        timer: setTimeout(
          () => this.finishTyping(),
          Math.max(0, Math.min(TYPING_IDLE_MS, TYPING_MAX_MS - (now - started)))
        ),
      };
    }
    this.flush();
  }

  finishTyping(): void {
    this.clearTyping();
    this.flush();
  }

  private clearTyping(): void {
    clearTimeout(this.typing?.timer);
    this.typing = undefined;
  }

  setComposing(composing: boolean): void {
    if (composing) this.finishTyping();
    this.composing = composing;
    this.flush();
  }

  get hasPendingInput(): boolean {
    return !!this.snapshot && this.text !== this.snapshot.text;
  }
  save(): void {
    if (this.conflict) return;
    this.operations.push('save');
    this.finishTyping();
  }
  history(direction: 'undo' | 'redo'): void {
    if (this.conflict) return;
    this.operations.push(direction);
    this.finishTyping();
  }
  disconnect(message: string): void {
    this.fail(message, false);
  }
  get waitingForHost(): boolean {
    return !this.conflict && Boolean(this.flight || this.operation);
  }

  receive(message: HostMessage): Change[] {
    if (
      !this.snapshot ||
      !('sessionId' in message) ||
      message.sessionId !== this.sessionId
    )
      return [];
    if (message.kind === 'event') {
      if (message.method === 'document.status') {
        if (message.params.version === this.snapshot.version) {
          this.snapshot = { ...this.snapshot, dirty: message.params.dirty };
          if (!message.params.dirty && !this.conflict)
            this.savedText = this.snapshot.text;
          this.remember();
        }
        return [];
      }
      const { snapshot, fromVersion, changes, origin } = message.params;
      if (snapshot.generation !== this.snapshot.generation) {
        this.fail('Document generation changed.');
        return [];
      }
      if (snapshot.version <= this.snapshot.version) return [];
      const own =
        this.flight &&
        origin?.sessionId === this.sessionId &&
        origin.requestId === this.flight.id &&
        snapshot.text === this.flight.text;
      if (this.conflict) {
        // VS Code may restore its dirty backup after the custom editor opens.
        if (
          this.recoveryBase &&
          !this.flight &&
          !this.operation &&
          snapshot.text === this.text
        ) {
          this.snapshot = snapshot;
          this.recoveryBase = undefined;
          this.conflict = '';
          this.remember();
          this.flush();
        }
        return [];
      }
      if (
        !own &&
        ((this.flight && this.flight.observedVersion === undefined) ||
          this.text !== this.snapshot.text)
      ) {
        this.fail('A host edit overlapped pending input.');
        return [];
      }
      let updates: Change[] = [];
      if (own && this.flight) this.flight.observedVersion = snapshot.version;
      else {
        // Snapshot fallback also covers EOL-only transitions and event gaps.
        try {
          updates =
            fromVersion === this.snapshot.version &&
            applyChanges(this.text, changes) === snapshot.text
              ? changes
              : difference(this.text, snapshot.text);
        } catch {
          updates = difference(this.text, snapshot.text);
        }
        this.text = snapshot.text;
      }
      this.snapshot = snapshot;
      this.completeFlight();
      this.remember();
      this.flush();
      return updates;
    }
    if (message.kind !== 'response') return [];
    if (
      message.requestId === this.operation?.id &&
      message.method === this.operation.method
    ) {
      this.operation = undefined;
      let updates: Change[] = [];
      if (message.ok === false) {
        if (!this.conflict) {
          this.notice = message.error.message;
          if (this.hasPendingInput && message.error.code === 'staleVersion')
            this.fail(message.error.message);
        }
      } else if ('saved' in message.result) {
        if (!message.result.saved)
          this.notice = 'Save did not complete. Try saving again.';
        if (message.result.version === this.snapshot.version)
          this.snapshot = { ...this.snapshot, dirty: message.result.dirty };
        if (
          message.result.saved &&
          !message.result.dirty &&
          message.result.version === this.snapshot.version
        )
          this.savedText = this.snapshot.text;
      } else if ('text' in message.result) {
        // A response snapshot also covers a missing or delayed history event.
        updates = this.receive({
          protocol: 1,
          kind: 'event',
          sessionId: this.sessionId,
          method: 'document.changed',
          params: {
            snapshot: message.result,
            fromVersion: this.snapshot.version,
            changes: difference(this.snapshot.text, message.result.text),
          },
        });
      }
      this.remember();
      this.flush();
      return updates;
    }
    if (
      !this.flight ||
      message.requestId !== this.flight.id ||
      message.method !== 'document.edit'
    )
      return [];
    if (message.ok === false) {
      this.fail(message.error.message);
      return [];
    }
    const result = message.result;
    if (
      !('applied' in result) ||
      result.generation !== this.snapshot.generation ||
      result.baseVersion !== this.flight.baseVersion ||
      (this.flight.observedVersion !== undefined &&
        result.version !== this.flight.observedVersion)
    )
      return [];
    this.flight.acknowledgedVersion = result.version;
    if (
      !result.applied &&
      result.version === this.snapshot.version &&
      this.flight.text === this.snapshot.text
    )
      this.flight.observedVersion = result.version;
    this.completeFlight();
    this.remember();
    this.flush();
    return [];
  }

  private completeFlight(): void {
    if (
      this.flight?.observedVersion !== undefined &&
      this.flight.observedVersion === this.flight.acknowledgedVersion
    )
      this.flight = undefined;
  }
  private fail(message: string, conflicted = true): void {
    this.clearTyping();
    if (conflicted) this.recoveryBase ??= this.snapshot;
    this.operations = [];
    this.conflict = `${message} Live Preview paused. Your text is retained here; copy it before reopening with the native editor.`;
    this.remember();
  }
  private remember(): void {
    if (this.snapshot) {
      this.persist({
        base: this.recoveryBase ?? this.snapshot,
        text: this.text,
        ...(this.recoveryBase ? { conflicted: true } : {}),
        ...(this.savedText !== undefined ? { savedText: this.savedText } : {}),
        ...(!this.recoveryBase &&
        this.flight &&
        this.flight.observedVersion === undefined
          ? { submitted: this.flight.text }
          : {}),
      });
    }
  }
  private flush(): void {
    if (
      !this.snapshot ||
      this.conflict ||
      this.flight ||
      this.operation ||
      this.typing ||
      this.composing
    )
      return;
    if (this.text === this.snapshot.text && !this.operations.length) return;
    this.notice = '';
    const requestId = String(++this.sequence);
    const envelope = {
      protocol: 1 as const,
      kind: 'request' as const,
      sessionId: this.sessionId,
      requestId,
    };
    if (this.text !== this.snapshot.text) {
      this.flight = {
        id: requestId,
        text: this.text,
        baseVersion: this.snapshot.version,
      };
      this.remember();
      this.send({
        ...envelope,
        method: 'document.edit',
        params: {
          generation: this.snapshot.generation,
          baseVersion: this.snapshot.version,
          changes: difference(this.snapshot.text, this.text),
        },
      });
    } else if (this.operations.length) {
      const method = `document.${this.operations.shift()!}` as
        | 'document.save'
        | 'document.undo'
        | 'document.redo';
      this.operation = { id: requestId, method };
      this.send({
        ...envelope,
        method,
        params: {
          generation: this.snapshot.generation,
          afterVersion: this.snapshot.version,
        },
      });
    }
  }
}

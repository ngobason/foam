import { applyChanges, difference } from '../shared/text';
import {
  hasRequestIdentity,
  isHello,
  isRequest,
  MAX_TEXT,
} from '../shared/protocol';
import type {
  Change,
  HistoryDirection,
  HostMessage,
  Request,
  Response,
  RpcError,
  Snapshot,
} from '../shared/protocol';

export interface DocumentAdapter {
  snapshot(): Snapshot;
  apply(changes: Change[], base: Snapshot): Promise<boolean>;
  save(): Promise<boolean>;
  history(direction: HistoryDirection, version: number): Promise<void>;
}
type Panel = {
  id: string;
  send(message: HostMessage): void;
  active: boolean;
  requests: Map<string, { payload: string; result: Promise<Response> }>;
};
class Rejection extends Error {
  constructor(readonly code: RpcError['code'], message: string) {
    super(message);
  }
}

export class DocumentSession {
  private panels = new Set<Panel>();
  private queue: Promise<unknown> = Promise.resolve();
  private current: Snapshot;
  private applying?: {
    sessionId: string;
    requestId: string;
    text: string;
    version?: number;
  };
  constructor(
    private readonly adapter: DocumentAdapter,
    private readonly newId: () => string
  ) {
    this.current = adapter.snapshot();
  }

  connect(send: Panel['send']): {
    receive(message: unknown): Promise<void>;
    dispose(): void;
  } {
    const panel: Panel = {
      id: this.newId(),
      send,
      active: true,
      requests: new Map(),
    };
    let ready = false;
    this.panels.add(panel);
    return {
      receive: async message => {
        if (!panel.active) return;
        if (isHello(message)) {
          if (!message.supported.includes(1))
            return send({
              kind: 'handshakeError',
              error: {
                code: 'unsupportedProtocol',
                message: 'Protocol 1 is required.',
              },
            });
          if (this.current.text.length > MAX_TEXT)
            return send({
              kind: 'handshakeError',
              error: {
                code: 'unavailable',
                message:
                  'Live Preview currently supports documents up to 4 Mi UTF-16 units. Use the native editor.',
              },
            });
          // A reload receives a fresh session; retired requests cannot mutate it.
          const sessionId = (panel.id = this.newId());
          panel.requests.clear();
          ready = false;
          // Let a previously submitted operation settle before recovering a reload.
          await this.queue;
          if (!panel.active || panel.id !== sessionId) return;
          this.current = this.adapter.snapshot();
          ready = true;
          send({
            protocol: 1,
            kind: 'welcome',
            instanceId: message.instanceId,
            sessionId: panel.id,
            snapshot: this.current,
          });
          return;
        }
        if (!isRequest(message)) {
          const error: RpcError = {
            code:
              hasRequestIdentity(message) && message.protocol !== 1
                ? 'unsupportedProtocol'
                : hasRequestIdentity(message) &&
                  ![
                    'document.edit',
                    'document.save',
                    'document.snapshot',
                    'document.undo',
                    'document.redo',
                  ].includes(message.method)
                ? 'unsupportedMethod'
                : 'invalidRequest',
            message: 'Malformed or unsupported editor request.',
          };
          if (hasRequestIdentity(message))
            send({
              protocol: 1,
              kind: 'response',
              sessionId: message.sessionId,
              requestId: message.requestId,
              method: message.method,
              ok: false,
              error,
            });
          else send({ kind: 'handshakeError', error });
          return;
        }
        const request = message;
        const error = (code: RpcError['code'], reason: string): Response => ({
          protocol: 1,
          kind: 'response',
          sessionId: request.sessionId,
          requestId: request.requestId,
          method: request.method,
          ok: false,
          error: { code, message: reason },
        });
        if (!ready || request.sessionId !== panel.id)
          return send(error('staleSession', 'The editor session has expired.'));
        const payload = JSON.stringify(request);
        const cached = panel.requests.get(request.requestId);
        if (cached) {
          const response =
            cached.payload === payload
              ? await cached.result
              : error(
                  'invalidRequest',
                  'Request ID reused with a different payload.'
                );
          if (panel.active && panel.id === request.sessionId) send(response);
          return;
        }
        // Do not evict mutation outcomes and risk replaying an old edit.
        if (panel.requests.size >= 10000)
          return send(
            error(
              'unavailable',
              'Session request limit reached. Save and reopen the editor.'
            )
          );
        const result = this.queue.then(async (): Promise<Response> => {
          try {
            if (!panel.active || panel.id !== request.sessionId)
              throw new Rejection(
                'staleSession',
                'The editor session has expired.'
              );
            const value = await this.execute(request);
            return {
              protocol: 1,
              kind: 'response',
              sessionId: request.sessionId,
              requestId: request.requestId,
              method: request.method,
              ok: true,
              result: value,
            };
          } catch (e) {
            return error(
              e instanceof Rejection ? e.code : 'applyFailed',
              e instanceof Error ? e.message : 'Document operation failed.'
            );
          }
        });
        this.queue = result;
        panel.requests.set(request.requestId, { payload, result });
        const response = await result;
        if (panel.active && panel.id === request.sessionId) send(response);
      },
      dispose: () => {
        panel.active = false;
        this.panels.delete(panel);
        panel.requests.clear();
      },
    };
  }

  changed(history?: HistoryDirection): void {
    const next = this.adapter.snapshot();
    const before = this.current;
    this.current = next;
    if (
      next.version === before.version &&
      next.text === before.text &&
      next.eol === before.eol
    ) {
      for (const panel of this.panels)
        panel.send({
          protocol: 1,
          kind: 'event',
          sessionId: panel.id,
          method: 'document.status',
          params: { version: next.version, dirty: next.dirty },
        });
      return;
    }
    const origin =
      !history &&
      this.applying &&
      this.applying.version === undefined &&
      next.text === this.applying.text
        ? {
            sessionId: this.applying.sessionId,
            requestId: this.applying.requestId,
          }
        : undefined;
    if (origin && this.applying) this.applying.version = next.version;
    for (const panel of this.panels)
      panel.send({
        protocol: 1,
        kind: 'event',
        sessionId: panel.id,
        method: 'document.changed',
        params: {
          snapshot: next,
          fromVersion: before.version,
          changes: difference(before.text, next.text),
          origin,
          history,
        },
      });
  }

  dispose(): void {
    for (const panel of this.panels) {
      panel.active = false;
      panel.requests.clear();
    }
    this.panels.clear();
  }

  private async execute(request: Request) {
    const snapshot = this.adapter.snapshot();
    if (request.params.generation !== snapshot.generation)
      throw new Rejection('staleSession', 'Document generation changed.');
    if (request.method === 'document.snapshot') return snapshot;
    const base =
      request.method === 'document.edit'
        ? request.params.baseVersion
        : request.params.afterVersion;
    if (base !== snapshot.version)
      throw new Rejection(
        'staleVersion',
        'The document changed elsewhere. Pending input has been preserved.'
      );
    if (request.method === 'document.save') {
      const saved = await this.adapter.save();
      const after = this.adapter.snapshot();
      return { saved, version: after.version, dirty: after.dirty };
    }
    if (request.method !== 'document.edit') {
      await this.adapter.history(
        request.method === 'document.undo' ? 'undo' : 'redo',
        base
      );
      this.changed();
      return this.adapter.snapshot();
    }
    let text: string;
    try {
      text = applyChanges(snapshot.text, request.params.changes);
    } catch {
      throw new Rejection(
        'conflict',
        'Edit ranges do not match the current document.'
      );
    }
    if (text.length > MAX_TEXT)
      throw new Rejection(
        'unavailable',
        'Document size limit reached. Pending input has been preserved.'
      );
    if (text === snapshot.text)
      return {
        generation: snapshot.generation,
        baseVersion: base,
        version: base,
        applied: false,
      };
    this.applying = {
      sessionId: request.sessionId,
      requestId: request.requestId,
      text,
    };
    try {
      const applied = await this.adapter.apply(
        request.params.changes,
        snapshot
      );
      const after = this.adapter.snapshot();
      if (!applied)
        throw new Rejection(
          'applyFailed',
          'VS Code rejected the edit. Pending input has been preserved.'
        );
      if (after.text !== text && this.applying.version === undefined)
        throw new Rejection(
          'conflict',
          'The document changed during the edit. Pending input has been preserved.'
        );
      return {
        generation: after.generation,
        baseVersion: base,
        version: this.applying.version ?? after.version,
        applied: true,
      };
    } finally {
      this.applying = undefined;
    }
  }
}

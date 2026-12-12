import { Annotation, EditorState, Transaction } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate,
  drawSelection,
  highlightActiveLine,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { defaultKeymap, indentWithTab } from '@codemirror/commands';
import {
  bracketMatching,
  defaultHighlightStyle,
  syntaxHighlighting,
} from '@codemirror/language';
import { markdown } from '@codemirror/lang-markdown';
import { livePreview } from './preview';
import { nativeDrag } from './native-drag';
import { isHostMessage, isSnapshot } from '../shared/protocol';
import type { HostMessage } from '../shared/protocol';
import { Projection } from '../shared/projection';
import type { Recovery } from '../shared/projection';
import {
  NativeHistorySelections,
  type EditSelection,
} from './selection-history';
import './editor.css';

const selectedText = Decoration.mark({ class: 'foam-selected-text' });
const inactiveSelectionForeground = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet = Decoration.none;

    update(update: ViewUpdate): void {
      if (!update.focusChanged && !update.selectionSet && !update.docChanged)
        return;
      // The focused native selection paints the foreground without changing
      // the syntax DOM. When focus leaves, CodeMirror draws its own selection.
      this.decorations = update.view.hasFocus
        ? Decoration.none
        : Decoration.set(
            update.state.selection.ranges.flatMap(range =>
              range.empty ? [] : [selectedText.range(range.from, range.to)]
            )
          );
    }
  },
  { decorations: plugin => plugin.decorations }
);

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: Recovery): void;
};
const vscode = acquireVsCodeApi();
const instanceId = crypto.randomUUID();
const remote = Annotation.define<boolean>();
const status = document.getElementById('status')!;
let view: EditorView | undefined;
let timeout: ReturnType<typeof setTimeout> | undefined;
let compositionEnd: ReturnType<typeof setTimeout> | undefined;
let composing = false;
const deferred: HostMessage[] = [];
const historySelections = new NativeHistorySelections();
const submittedSelections = new Map<string, EditSelection>();
let pendingSelection: EditSelection | undefined;
const watchHost = () => {
  clearTimeout(timeout);
  if (!composing)
    timeout = setTimeout(() => {
      if (projection.waitingForHost)
        projection.disconnect(
          'The host did not acknowledge the request and its document change.'
        );
      report();
    }, 15000);
};
const projection = new Projection(
  message => {
    if (message.method === 'document.edit' && pendingSelection) {
      submittedSelections.set(message.requestId, pendingSelection);
      pendingSelection = undefined;
    }
    watchHost();
    vscode.postMessage(message);
  },
  state => vscode.setState(state)
);
const saved = vscode.getState();
const recovery: Recovery | undefined =
  typeof saved === 'object' &&
  saved !== null &&
  'base' in saved &&
  'text' in saved &&
  isSnapshot(saved.base) &&
  typeof saved.text === 'string'
    ? {
        base: saved.base,
        text: saved.text,
        ...('conflicted' in saved && saved.conflicted === true
          ? { conflicted: true }
          : {}),
        ...('submitted' in saved && typeof saved.submitted === 'string'
          ? { submitted: saved.submitted }
          : {}),
        ...('savedText' in saved && typeof saved.savedText === 'string'
          ? { savedText: saved.savedText }
          : {}),
      }
    : undefined;
const report = () => {
  const text = projection.conflict || projection.notice;
  const hidden = !text;
  if (status.textContent !== text) status.textContent = text;
  if (status.hidden !== hidden) status.hidden = hidden;
};

const receive = (message: HostMessage) => {
  if (message.kind === 'handshakeError') {
    status.hidden = false;
    status.textContent = message.error.message;
    return;
  }
  if (message.kind === 'welcome') {
    if (message.instanceId !== instanceId || view) return;
    projection.initialize(message.snapshot, message.sessionId, recovery);
    view = new EditorView({
      parent: document.getElementById('editor')!,
      state: EditorState.create({
        doc: projection.text,
        extensions: [
          markdown(),
          nativeDrag,
          livePreview,
          syntaxHighlighting(defaultHighlightStyle),
          bracketMatching(),
          lineNumbers(),
          drawSelection(),
          inactiveSelectionForeground,
          highlightActiveLine(),
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({
            'aria-label': 'Foam Live Preview Markdown',
          }),
          // No CodeMirror history: VS Code remains the history owner.
          EditorView.domEventObservers({
            compositionstart: () => {
              clearTimeout(compositionEnd);
              clearTimeout(timeout);
              composing = true;
              projection.setComposing(true);
            },
            compositionend: () => {
              // CodeMirror incorporates the final DOM mutations after this event.
              compositionEnd = setTimeout(() => {
                composing = false;
                for (const message of deferred.splice(0)) receive(message);
                projection.setComposing(false);
                if (projection.waitingForHost) watchHost();
                report();
              }, 0);
            },
          }),
          EditorView.domEventHandlers({
            beforeinput: event => {
              if (
                event.inputType !== 'historyUndo' &&
                event.inputType !== 'historyRedo'
              )
                return false;
              event.preventDefault();
              projection.history(
                event.inputType === 'historyUndo' ? 'undo' : 'redo'
              );
              report();
              return true;
            },
          }),
          keymap.of([
            ...[
              { key: 'Mod-z', direction: 'undo' as const },
              { key: 'Mod-Shift-z', direction: 'redo' as const },
              { key: 'Mod-y', direction: 'redo' as const },
            ].map(({ key, direction }) => ({
              key,
              stopPropagation: true,
              run: () => {
                projection.history(direction);
                report();
                return true;
              },
            })),
            {
              key: 'Mod-s',
              stopPropagation: true,
              run: () => {
                projection.save();
                report();
                return true;
              },
            },
            ...defaultKeymap,
            indentWithTab,
          ]),
          EditorView.updateListener.of(update => {
            if (!update.docChanged) return;
            for (const transaction of update.transactions) {
              if (!transaction.docChanged || transaction.annotation(remote))
                continue;
              const text = transaction.newDoc.toString();
              if (text === projection.text) continue;
              pendingSelection = {
                before:
                  pendingSelection?.before ?? transaction.startState.selection,
                after: transaction.newSelection,
              };
              projection.local(text);
              if (!projection.hasPendingInput) pendingSelection = undefined;
            }
            report();
          }),
        ],
      }),
    });
    view.focus();
    report();
    return;
  }
  const before = projection.snapshot;
  const changes = projection.receive(message);
  if (!projection.hasPendingInput) pendingSelection = undefined;
  let restoredSelection;
  if (projection.conflict) {
    historySelections.clear();
    submittedSelections.clear();
    pendingSelection = undefined;
  } else if (before && projection.snapshot?.version !== before.version) {
    if (
      message.kind === 'event' &&
      message.method === 'document.changed' &&
      message.params.snapshot === projection.snapshot &&
      message.params.fromVersion === before.version
    ) {
      const { origin, history, changes } = message.params;
      if (origin?.sessionId === projection.sessionId) {
        const selection = submittedSelections.get(origin.requestId);
        submittedSelections.delete(origin.requestId);
        if (selection && changes.length === 1)
          historySelections.record(changes[0], selection);
        else historySelections.clear();
      } else {
        restoredSelection = historySelections.changed(changes, history);
      }
    } else {
      historySelections.clear();
    }
  }
  if (!projection.waitingForHost) clearTimeout(timeout);
  if (changes.length && view) {
    const selection = view.hasFocus ? restoredSelection : undefined;
    view.dispatch({
      changes: changes.map(c => ({ from: c.from, to: c.to, insert: c.insert })),
      selection,
      scrollIntoView: Boolean(selection),
      annotations: [remote.of(true), Transaction.addToHistory.of(false)],
    });
  }
  report();
};
const onMessage = (event: MessageEvent<unknown>) => {
  if (!isHostMessage(event.data)) return;
  if (composing) deferred.push(event.data);
  else receive(event.data);
};
window.addEventListener('message', onMessage);
window.addEventListener(
  'pagehide',
  () => {
    clearTimeout(timeout);
    clearTimeout(compositionEnd);
    window.removeEventListener('message', onMessage);
    view?.destroy();
  },
  { once: true }
);
vscode.postMessage({ kind: 'hello', instanceId, supported: [1] });

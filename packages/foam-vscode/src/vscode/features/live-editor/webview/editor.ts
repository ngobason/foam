import { Annotation, EditorState, Transaction } from '@codemirror/state';
import {
  Decoration,
  EditorView,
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
import { isHostMessage, isSnapshot } from '../shared/protocol';
import type { HostMessage } from '../shared/protocol';
import { Projection } from '../shared/projection';
import type { Recovery } from '../shared/projection';
import './editor.css';

const selectedText = Decoration.mark({ class: 'foam-selected-text' });
const selectionForeground = EditorView.decorations.compute(
  ['doc', 'selection'],
  state =>
    Decoration.set(
      state.selection.ranges.flatMap(range =>
        range.empty ? [] : [selectedText.range(range.from, range.to)]
      )
    )
);

function typingKind(transaction: Transaction) {
  const { startState, newDoc } = transaction;
  if (!startState.selection.main.empty || startState.doc.lines !== newDoc.lines)
    return;
  const event = transaction.annotation(Transaction.userEvent);
  if (event === 'input.type') return 'insert';
  if (event === 'delete.backward' || event === 'delete.forward') return event;
}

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
  status.textContent = projection.conflict || projection.notice;
  status.hidden = !status.textContent;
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
          syntaxHighlighting(defaultHighlightStyle),
          bracketMatching(),
          lineNumbers(),
          drawSelection(),
          selectionForeground,
          highlightActiveLine(),
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({
            'aria-label': 'Foam Live Preview Markdown',
          }),
          // No CodeMirror history: VS Code remains the history owner.
          EditorView.domEventObservers({
            blur: () => projection.finishTyping(),
            keydown: event => {
              if (
                (event.ctrlKey || event.metaKey) &&
                event.key.toLowerCase() === 'w'
              )
                projection.finishTyping();
            },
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
            for (const transaction of update.transactions) {
              if (transaction.annotation(remote)) continue;
              if (transaction.docChanged)
                projection.local(
                  transaction.newDoc.toString(),
                  typingKind(transaction)
                );
              else if (transaction.selection) projection.finishTyping();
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
  const changes = projection.receive(message);
  if (!projection.waitingForHost) clearTimeout(timeout);
  if (changes.length && view)
    view.dispatch({
      changes: changes.map(c => ({ from: c.from, to: c.to, insert: c.insert })),
      annotations: remote.of(true),
    });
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
    projection.finishTyping();
    clearTimeout(timeout);
    clearTimeout(compositionEnd);
    window.removeEventListener('message', onMessage);
    view?.destroy();
  },
  { once: true }
);
vscode.postMessage({ kind: 'hello', instanceId, supported: [1] });

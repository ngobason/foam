import { EditorState, Transaction } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { defaultKeymap } from '@codemirror/commands';

declare function acquireVsCodeApi(): { postMessage(value: unknown): void };
const api = acquireVsCodeApi();
let incoming = false;
const view = new EditorView({
  parent: document.querySelector('#editor')!,
  state: EditorState.create({
    extensions: [
      keymap.of(defaultKeymap),
      EditorView.updateListener.of(update => {
        if (incoming || !update.docChanged) return;
        for (const tr of update.transactions) {
          if (!tr.docChanged) continue;
          const changes: { from: number; to: number; insert: string }[] = [];
          tr.changes.iterChanges((from, to, _a, _b, insert) =>
            changes.push({ from, to, insert: insert.toString() })
          );
          api.postMessage({
            kind: 'input',
            input: {
              changes,
              before: {
                anchor: tr.startState.selection.main.anchor,
                head: tr.startState.selection.main.head,
              },
              selection: {
                anchor: tr.state.selection.main.anchor,
                head: tr.state.selection.main.head,
              },
              userEvent: tr.annotation(Transaction.userEvent) ?? 'input',
            },
          });
        }
      }),
      EditorView.domEventHandlers({
        keydown(event) {
          if (
            !(event.ctrlKey || event.metaKey) ||
            !['z', 'y'].includes(event.key.toLowerCase())
          )
            return false;
          event.preventDefault();
          event.stopPropagation();
          api.postMessage({
            kind: 'history',
            direction:
              event.shiftKey || event.key.toLowerCase() === 'y'
                ? 'redo'
                : 'undo',
          });
          return true;
        },
      }),
    ],
  }),
});
window.addEventListener('message', ({ data }) => {
  incoming = true;
  const changes =
    data.text === view.state.doc.toString()
      ? undefined
      : { from: 0, to: view.state.doc.length, insert: data.text };
  view.dispatch({
    changes,
    selection: data.selection,
    annotations: Transaction.addToHistory.of(false),
  });
  incoming = false;
});
// Test-only observation in the isolated Webview; no production hooks.
Object.assign(window, { historySpikeView: view });
api.postMessage({ kind: 'ready' });

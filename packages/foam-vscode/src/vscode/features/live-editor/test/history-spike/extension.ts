// EXPERIMENT ONLY. This provider deliberately exposes limitations, not a migration.
import * as vscode from 'vscode';
import { EditorState } from '@codemirror/state';
import {
  history,
  isolateHistory,
  undo,
  redo,
  undoDepth,
} from '@codemirror/commands';

type Input = {
  changes: { from: number; to: number; insert: string }[];
  selection: { anchor: number; head: number };
  before: { anchor: number; head: number };
  userEvent: string;
};
type RecordSelection = { text: string; selection: Input['selection'] };
type CustomDocument = vscode.CustomDocument & {
  state: EditorState;
  timer?: ReturnType<typeof setTimeout>;
  pending: boolean;
  eol: string;
  kind?: string;
};

export function activate(context: vscode.ExtensionContext) {
  const panels = new Set<vscode.WebviewPanel>();
  let native: vscode.TextEditor | undefined;
  let textDocument: vscode.TextDocument | undefined;
  let customDocument: CustomDocument | undefined;
  let lastTime = 0;
  let lastKind = '';
  let lastHead = -1;
  let groupBefore: RecordSelection | undefined;
  let groupAfter: RecordSelection | undefined;
  const selectionGroups: { before: RecordSelection; after: RecordSelection }[] =
    [];
  const trace: unknown[] = [];
  const changes = new vscode.EventEmitter<
    vscode.CustomDocumentEditEvent<CustomDocument>
  >();
  const snapshots = () => ({
    text: textDocument?.getText(),
    dirty: textDocument?.isDirty,
    custom: customDocument?.state.doc.toString(),
    customTabs: vscode.window.tabGroups.all
      .flatMap(g => g.tabs)
      .filter(t => t.input instanceof vscode.TabInputCustom)
      .map(t => ({
        dirty: t.isDirty,
        type: (t.input as vscode.TabInputCustom).viewType,
      })),
    visibleNative: vscode.window.visibleTextEditors.filter(
      e => e.document === textDocument
    ).length,
    trace,
  });
  const post = (
    panel: vscode.WebviewPanel,
    text: string,
    selection?: Input['selection']
  ) => panel.webview.postMessage({ text, selection });
  const broadcastCustom = () => {
    if (!customDocument) return;
    for (const panel of panels) {
      if (panel.viewType === 'foam.historySpike.document')
        void post(
          panel,
          customDocument.state.doc.toString(),
          customDocument.state.selection.main
        );
    }
  };
  function finishCustom() {
    const document = customDocument;
    if (!document?.pending) return;
    clearTimeout(document.timer);
    document.pending = false;
    trace.push({
      event: 'customHistoryPublished',
      depth: undoDepth(document.state),
    });
    // Events are immutable, finalized groups; no mutation of an already emitted edit.
    changes.fire({
      document,
      label: 'CM group',
      undo: () => {
        undo({
          state: document.state,
          dispatch: tr => {
            document.state = tr.state;
          },
        });
        broadcastCustom();
      },
      redo: () => {
        redo({
          state: document.state,
          dispatch: tr => {
            document.state = tr.state;
          },
        });
        broadcastCustom();
      },
    });
  }
  function setup(
    panel: vscode.WebviewPanel,
    initial: string,
    onInput: (input: Input) => Promise<void> | void
  ) {
    panels.add(panel);
    panel.onDidDispose(() => panels.delete(panel));
    panel.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(
          context.extensionUri,
          '../../../../../../out/history-spike'
        ),
      ],
    };
    const script = panel.webview.asWebviewUri(
      vscode.Uri.joinPath(
        context.extensionUri,
        '../../../../../../out/history-spike/webview.js'
      )
    );
    panel.webview.html = `<!DOCTYPE html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${panel.webview.cspSource}; style-src 'unsafe-inline'"><style>body{color:var(--vscode-editor-foreground);background:var(--vscode-editor-background)}.cm-content{min-height:200px}</style><div id="editor"></div><script src="${script}"></script>`;
    panel.webview.onDidReceiveMessage(async message => {
      if (message.kind === 'ready') await post(panel, initial);
      else if (message.kind === 'input') await onInput(message.input);
      else if (message.kind === 'history')
        await vscode.commands.executeCommand(message.direction);
    });
  }
  context.subscriptions.push(
    changes,
    vscode.workspace.onDidChangeTextDocument(event => {
      if (event.document !== textDocument || !event.contentChanges.length)
        return;
      const text = event.document.getText().replace(/\r\n/g, '\n');
      let selection: Input['selection'] | undefined;
      if (event.reason) {
        const group = [...selectionGroups]
          .reverse()
          .find(
            g =>
              (event.reason === vscode.TextDocumentChangeReason.Undo
                ? g.before.text
                : g.after.text) === text
          );
        selection =
          event.reason === vscode.TextDocumentChangeReason.Undo
            ? group?.before.selection
            : group?.after.selection;
      }
      trace.push({
        event: 'textChange',
        text,
        reason: event.reason,
        at: performance.now(),
      });
      for (const panel of panels)
        if (panel.viewType === 'foam.historySpike.text')
          void post(panel, text, selection);
    }),
    vscode.window.registerCustomEditorProvider(
      'foam.historySpike.text',
      {
        resolveCustomTextEditor(document, panel) {
          textDocument = document;
          setup(
            panel,
            document.getText().replace(/\r\n/g, '\n'),
            async input => {
              const now = performance.now();
              const kind = input.userEvent;
              const join =
                now - lastTime < 500 &&
                kind === lastKind &&
                input.before.head === lastHead &&
                (kind === 'input.type' ||
                  kind === 'delete.backward' ||
                  kind === 'delete.forward');
              const beforeText = document.getText().replace(/\r\n/g, '\n');
              if (!join) {
                groupBefore = { text: beforeText, selection: input.before };
                groupAfter = undefined;
              }
              if (!native)
                throw new Error(
                  'No native TextEditor: the supported edit route is unavailable'
                );
              const accepted = await native.edit(
                builder => {
                  for (const c of input.changes) {
                    // Spike fixtures use one line, except fidelity checks via the API.
                    const lines = beforeText.slice(0, c.from).split('\n');
                    const ends = beforeText.slice(0, c.to).split('\n');
                    builder.replace(
                      new vscode.Range(
                        lines.length - 1,
                        lines.at(-1)!.length,
                        ends.length - 1,
                        ends.at(-1)!.length
                      ),
                      c.insert
                    );
                  }
                },
                { undoStopBefore: !join, undoStopAfter: false }
              );
              trace.push({
                event: 'textAccepted',
                accepted,
                join,
                elapsed: performance.now() - now,
              });
              if (!accepted) throw new Error('Native edit refused');
              if (!groupAfter)
                selectionGroups.push({
                  before: groupBefore!,
                  after: { text: '', selection: input.selection },
                });
              groupAfter = {
                text: document.getText().replace(/\r\n/g, '\n'),
                selection: input.selection,
              };
              selectionGroups.at(-1)!.after = groupAfter;
              lastTime = now;
              lastKind = kind;
              lastHead = input.selection.head;
            }
          );
        },
      },
      { supportsMultipleEditorsPerDocument: true }
    ),
    vscode.window.registerCustomEditorProvider(
      'foam.historySpike.document',
      {
        onDidChangeCustomDocument: changes.event,
        async openCustomDocument(uri) {
          const text = new TextDecoder().decode(
            await vscode.workspace.fs.readFile(uri)
          );
          customDocument = {
            uri,
            eol: text.includes('\r\n') ? '\r\n' : '\n',
            pending: false,
            state: EditorState.create({
              doc: text,
              extensions: history({ newGroupDelay: 500 }),
            }),
            dispose() {
              clearTimeout(this.timer);
            },
          };
          return customDocument;
        },
        resolveCustomEditor(document, panel) {
          setup(panel, document.state.doc.toString(), input => {
            const previous = undoDepth(document.state);
            // Selection preceding replacement belongs to the history event.
            if (
              document.state.selection.main.anchor !== input.before.anchor ||
              document.state.selection.main.head !== input.before.head
            )
              document.state = document.state.update({
                selection: input.before,
              }).state;
            const isolated = ![
              'input.type',
              'delete.backward',
              'delete.forward',
            ].includes(input.userEvent);
            const tr = document.state.update({
              changes: input.changes,
              selection: input.selection,
              userEvent: input.userEvent,
              annotations: isolated
                ? isolateHistory.of('full')
                : document.kind !== input.userEvent
                ? isolateHistory.of('before')
                : [],
            });
            if (undoDepth(tr.state) > previous && document.pending)
              finishCustom();
            document.state = tr.state;
            document.kind = input.userEvent;
            document.pending = true;
            clearTimeout(document.timer);
            document.timer = setTimeout(finishCustom, 500);
            broadcastCustom();
          });
        },
        async saveCustomDocument(document) {
          finishCustom();
          document.state = document.state.update({
            annotations: isolateHistory.of('after'),
          }).state;
          await vscode.workspace.fs.writeFile(
            document.uri,
            new TextEncoder().encode(
              document.state.doc.toString().replace(/\n/g, document.eol)
            )
          );
        },
        async saveCustomDocumentAs() {
          throw new Error('Save As is outside this isolated probe');
        },
        async revertCustomDocument() {
          throw new Error('Revert is outside this isolated probe');
        },
        async backupCustomDocument() {
          throw new Error('Backup is outside this isolated probe');
        },
      } satisfies vscode.CustomEditorProvider<CustomDocument>,
      { supportsMultipleEditorsPerDocument: true }
    ),
    vscode.commands.registerCommand('foam.historySpike.inspect', snapshots),
    vscode.commands.registerCommand('foam.historySpike.captureNative', () => {
      native = vscode.window.activeTextEditor;
      textDocument = native?.document;
      return Boolean(native);
    }),
    vscode.commands.registerCommand('foam.historySpike.emptyBoundary', () =>
      native?.edit(() => {}, { undoStopBefore: true, undoStopAfter: true })
    ),
    vscode.commands.registerCommand(
      'foam.historySpike.groupedUndo',
      async (count: number) => {
        for (let i = 0; i < count; i++)
          await vscode.commands.executeCommand('undo');
      }
    )
  );
}

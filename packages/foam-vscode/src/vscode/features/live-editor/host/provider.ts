import * as vscode from 'vscode';
import { DocumentSession } from './document-session';
import type { DocumentAdapter } from './document-session';
import { applyChanges, normalize, positionAt } from '../shared/text';
import type { Snapshot } from '../shared/protocol';

export const VIEW_TYPE = 'foam.livePreviewEditor';
export function createDocumentAdapter(
  document: vscode.TextDocument,
  generation: string
): DocumentAdapter {
  const snapshot = (): Snapshot => ({
    uri: document.uri.toString(),
    generation,
    version: document.version,
    text: normalize(document.getText()),
    eol: document.eol === vscode.EndOfLine.CRLF ? 'CRLF' : 'LF',
    dirty: document.isDirty,
  });
  return {
    snapshot,
    apply: async (changes, base) => {
      if (document.isClosed || document.version !== base.version) return false;
      const text = snapshot().text;
      // Validate again at the I/O boundary, before constructing host ranges.
      applyChanges(text, changes);
      const edit = new vscode.WorkspaceEdit();
      for (const change of changes) {
        const from = positionAt(text, change.from);
        const to = positionAt(text, change.to);
        edit.replace(
          document.uri,
          new vscode.Range(from.line, from.character, to.line, to.character),
          document.eol === vscode.EndOfLine.CRLF
            ? change.insert.replace(/\n/g, '\r\n')
            : change.insert
        );
      }
      return vscode.workspace.applyEdit(edit);
    },
    save: async () => document.save(),
    history: async (direction, version) => {
      const isTargetActive = () => {
        const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
        return (
          (input instanceof vscode.TabInputCustom ||
            input instanceof vscode.TabInputText) &&
          input.uri.toString() === document.uri.toString()
        );
      };
      // The custom text editor workbench handler targets the active tab.
      // Refocusing the group would move focus out of CodeMirror.
      if (
        !isTargetActive() ||
        document.isClosed ||
        document.version !== version
      )
        throw new Error(
          'Document or focus changed before Undo/Redo. Input is retained.'
        );
      await vscode.commands.executeCommand(direction);
    },
  };
}

export class LiveEditorProvider
  implements vscode.CustomTextEditorProvider, vscode.Disposable
{
  private sessions = new Map<vscode.TextDocument, DocumentSession>();
  private panels = new Set<vscode.WebviewPanel>();
  private disposed = false;
  private subscriptions: vscode.Disposable[];
  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly foamReady: Promise<unknown>
  ) {
    this.subscriptions = [
      vscode.workspace.onDidChangeTextDocument(event => {
        const history =
          event.reason === vscode.TextDocumentChangeReason.Undo
            ? 'undo'
            : event.reason === vscode.TextDocumentChangeReason.Redo
            ? 'redo'
            : undefined;
        this.sessions.get(event.document)?.changed(history);
      }),
      vscode.workspace.onDidSaveTextDocument(document =>
        this.sessions.get(document)?.changed()
      ),
      vscode.workspace.onDidCloseTextDocument(document => {
        this.sessions.get(document)?.dispose();
        this.sessions.delete(document);
      }),
    ];
  }

  async resolveCustomTextEditor(
    document: vscode.TextDocument,
    panel: vscode.WebviewPanel,
    token: vscode.CancellationToken
  ): Promise<void> {
    // Reuse the feature registry's shared initialization; no new Foam instance.
    let panelClosed = false;
    const earlyClose = panel.onDidDispose(() => {
      panelClosed = true;
    });
    try {
      await this.foamReady;
    } finally {
      earlyClose.dispose();
    }
    if (
      token.isCancellationRequested ||
      panelClosed ||
      this.disposed ||
      document.isClosed
    )
      return;
    let entry = this.sessions.get(document);
    if (!entry) {
      const generation = globalThis.crypto.randomUUID();
      entry = new DocumentSession(
        createDocumentAdapter(document, generation),
        () => globalThis.crypto.randomUUID()
      );
      this.sessions.set(document, entry);
    }
    this.panels.add(panel);
    const connection = entry.connect(message => {
      void panel.webview.postMessage(message);
    });
    const media = vscode.Uri.joinPath(
      this.extensionUri,
      'out',
      'webviews',
      'live-preview'
    );
    panel.webview.options = {
      enableScripts: true,
      localResourceRoots: [media],
    };
    const received = panel.webview.onDidReceiveMessage(message => {
      void connection.receive(message);
    });
    let disposed = false;
    const dispose = () => {
      if (disposed) return;
      disposed = true;
      connection.dispose();
      received.dispose();
      cancelled.dispose();
      closed.dispose();
      this.panels.delete(panel);
    };
    const cancelled = token.onCancellationRequested(dispose);
    const closed = panel.onDidDispose(dispose);
    const nonce = globalThis.crypto.randomUUID().replace(/-/g, '');
    const script = panel.webview.asWebviewUri(
      vscode.Uri.joinPath(media, 'editor.js')
    );
    const style = panel.webview.asWebviewUri(
      vscode.Uri.joinPath(media, 'editor.css')
    );
    panel.webview.html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src ${panel.webview.cspSource} 'unsafe-inline';">
<link rel="stylesheet" href="${style}"></head><body><div id="status" role="status">Loading Foam Live Preview…</div><main id="editor"></main><script nonce="${nonce}" src="${script}"></script></body></html>`;
  }

  dispose(): void {
    this.disposed = true;
    for (const panel of this.panels) panel.dispose();
    for (const disposable of this.subscriptions) disposable.dispose();
    for (const session of this.sessions.values()) session.dispose();
    this.sessions.clear();
  }
}

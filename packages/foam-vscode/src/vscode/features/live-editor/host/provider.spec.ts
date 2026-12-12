import * as vscode from 'vscode';
import { history, isolateHistory, undo } from '@codemirror/commands';
import { EditorState, Transaction } from '@codemirror/state';
import { createDocumentAdapter, LiveEditorProvider } from './provider';
import { DocumentSession } from './document-session';
import type { HostMessage, Request } from '../shared/protocol';
import { Projection } from '../shared/projection';
import { difference } from '../shared/text';

describe('Live Preview TextDocument adapter', () => {
  it('keeps every WorkspaceEdit in native history, including a grouped CodeMirror inverse', async () => {
    const uri = vscode.Uri.joinPath(
      vscode.workspace.workspaceFolders![0].uri,
      `history-${crypto.randomUUID()}.md`
    );
    await vscode.workspace.fs.writeFile(
      uri,
      new TextEncoder().encode('# Note')
    );
    const document = await vscode.workspace.openTextDocument(uri);
    const adapter = createDocumentAdapter(document, 'g');
    const original = document.getText();
    let state = EditorState.create({
      doc: original,
      selection: { anchor: original.length },
      extensions: history({
        newGroupDelay: 500,
        joinToEvent: (_, adjacent) => adjacent,
      }),
    });
    const apply = async (text: string) => {
      const base = adapter.snapshot();
      expect(await adapter.apply(difference(base.text, text), base)).toBe(true);
      expect(document.getText()).toBe(text);
    };
    try {
      for (const [index, letter] of ['a', 'b'].entries()) {
        state = state.update(state.replaceSelection(letter), {
          annotations: [
            Transaction.time.of(1000 + index * 50),
            ...(index === 0 ? [isolateHistory.of('before')] : []),
          ],
          userEvent: 'input.type',
        }).state;
        await apply(state.doc.toString());
      }
      await vscode.window.showTextDocument(document);
      const version = document.version;
      expect(
        undo({
          state,
          dispatch: tr => {
            state = tr.state;
          },
        })
      ).toBe(true);
      expect(state.doc.toString()).toBe(original);
      expect(state.selection.main.anchor).toBe(original.length);
      await apply(state.doc.toString());

      // Native undo reverses the newly applied inverse and resurrects both letters.
      await adapter.history('undo', document.version);
      expect(document.getText()).toBe(original + 'ab');
      await adapter.history('undo', document.version);
      expect(document.getText()).toBe(original + 'a');
      await adapter.history('redo', document.version);
      expect(document.getText()).toBe(original + 'ab');
      expect(document.version).toBeGreaterThan(version);
    } finally {
      await document.save();
      await vscode.commands.executeCommand(
        'workbench.action.closeActiveEditor'
      );
      await vscode.workspace.fs.delete(uri);
    }
  });

  it('does not initialize a panel disposed while Foam is loading', async () => {
    const document = await vscode.workspace.openTextDocument({
      content: 'loading',
      language: 'markdown',
    });
    let ready!: () => void;
    const loading = new Promise<void>(resolve => {
      ready = resolve;
    });
    const extensionUri =
      vscode.extensions.getExtension('foam.foam-vscode')!.extensionUri;
    const provider = new LiveEditorProvider(extensionUri, loading);
    const closed = new vscode.EventEmitter<void>();
    const received = new vscode.EventEmitter<unknown>();
    const token = new vscode.CancellationTokenSource();
    const webview = {
      html: '',
      cspSource: 'test:',
      options: {},
      onDidReceiveMessage: received.event,
      asWebviewUri: (uri: vscode.Uri) => uri,
      postMessage: async () => true,
    };
    const panel = {
      webview,
      onDidDispose: closed.event,
      dispose: () => closed.fire(),
    } as unknown as vscode.WebviewPanel;
    try {
      const resolving = provider.resolveCustomTextEditor(
        document,
        panel,
        token.token
      );
      panel.dispose();
      ready();
      await resolving;
      expect(webview.html).toBe('');
    } finally {
      provider.dispose();
      token.dispose();
      received.dispose();
      closed.dispose();
    }
  });
  it('keeps the document generation after its last panel closes', async () => {
    const document = await vscode.workspace.openTextDocument({
      content: '# Lifecycle',
      language: 'markdown',
    });
    const extensionUri =
      vscode.extensions.getExtension('foam.foam-vscode')!.extensionUri;
    const provider = new LiveEditorProvider(
      extensionUri,
      Promise.resolve(undefined)
    );
    const token = new vscode.CancellationTokenSource();
    function panel() {
      const receive = new vscode.EventEmitter<unknown>();
      const close = new vscode.EventEmitter<void>();
      const messages: HostMessage[] = [];
      const value = {
        webview: {
          options: {},
          html: '',
          cspSource: 'test:',
          asWebviewUri: (uri: vscode.Uri) => uri,
          onDidReceiveMessage: receive.event,
          postMessage: async (message: HostMessage) => {
            messages.push(message);
            return true;
          },
        },
        onDidDispose: close.event,
        dispose: () => close.fire(),
      } as unknown as vscode.WebviewPanel;
      return {
        value,
        messages,
        hello: () =>
          receive.fire({ kind: 'hello', instanceId: 'i', supported: [1] }),
        dispose: () => {
          value.dispose();
          receive.dispose();
          close.dispose();
        },
      };
    }
    const first = panel();
    const second = panel();
    try {
      await provider.resolveCustomTextEditor(
        document,
        first.value,
        token.token
      );
      first.hello();
      await new Promise(resolve => setTimeout(resolve, 0));
      const welcome = first.messages.find(m => m.kind === 'welcome');
      expect(welcome?.kind).toBe('welcome');
      first.dispose();
      await provider.resolveCustomTextEditor(
        document,
        second.value,
        token.token
      );
      second.hello();
      await new Promise(resolve => setTimeout(resolve, 0));
      const next = second.messages.find(m => m.kind === 'welcome');
      if (welcome?.kind !== 'welcome' || next?.kind !== 'welcome')
        throw new Error('Missing welcome');
      expect(next.snapshot.generation).toBe(welcome.snapshot.generation);
    } finally {
      second.dispose();
      token.dispose();
      provider.dispose();
    }
  });
  it('preserves CRLF file bytes and applies incremental UTF-16 edits through VS Code', async () => {
    const root = vscode.workspace.workspaceFolders![0].uri;
    const uri = vscode.Uri.joinPath(
      root,
      `foundation-${crypto.randomUUID()}.md`
    );
    const original = '---\r\ntitle: Việt 😀\r\n---\r\n\t**bold**  \r\n';
    const encoder = new TextEncoder();
    await vscode.workspace.fs.writeFile(uri, encoder.encode(original));
    const document = await vscode.workspace.openTextDocument(uri);
    const adapter = createDocumentAdapter(document, 'g');
    const session = new DocumentSession(adapter, () => 's');
    const messages: HostMessage[] = [];
    const connection = session.connect(message => messages.push(message));
    const changed = vscode.workspace.onDidChangeTextDocument(event => {
      if (event.document === document) session.changed();
    });
    try {
      await connection.receive({
        kind: 'hello',
        instanceId: 'i',
        supported: [1],
      });
      expect(document.isDirty).toBe(false);
      expect(
        new TextDecoder().decode(await vscode.workspace.fs.readFile(uri))
      ).toBe(original);
      const snapshot = adapter.snapshot();
      expect(snapshot.eol).toBe('CRLF');
      const offset = snapshot.text.indexOf('bold');
      const request: Request = {
        protocol: 1,
        kind: 'request',
        sessionId: 's',
        requestId: 'edit',
        method: 'document.edit',
        params: {
          generation: 'g',
          baseVersion: snapshot.version,
          changes: [
            {
              from: offset,
              to: offset + 4,
              expected: 'bold',
              insert: 'new\nline 😀',
            },
          ],
        },
      };
      await connection.receive(request);
      expect(document.getText()).toBe(
        original.replace('bold', 'new\r\nline 😀')
      );
      expect(messages.at(-1)).toMatchObject({ ok: true });
      await connection.receive({ ...request, requestId: 'stale' });
      expect(messages.at(-1)).toMatchObject({
        ok: false,
        error: { code: 'staleVersion' },
      });
      await connection.receive({
        ...request,
        requestId: 'save',
        method: 'document.save',
        params: { generation: 'g', afterVersion: document.version },
      });
      expect(messages.at(-1)).toMatchObject({
        ok: true,
        result: { saved: true, dirty: false },
      });
      expect(
        new TextDecoder().decode(await vscode.workspace.fs.readFile(uri))
      ).toBe(original.replace('bold', 'new\r\nline 😀'));
    } finally {
      changed.dispose();
      connection.dispose();
      await vscode.workspace.fs.delete(uri);
    }
  });
  it('keeps conflicting panel input while real native and accepted panel edits converge', async () => {
    const document = await vscode.workspace.openTextDocument({
      content: 'abc',
      language: 'markdown',
    });
    const adapter = createDocumentAdapter(document, 'contention');
    let id = 0;
    const session = new DocumentSession(adapter, () => String(++id));
    const requests: Request[][] = [[], []];
    const projections = requests.map(
      sent =>
        new Projection(
          request => sent.push(request),
          () => {}
        )
    );
    const connections = projections.map(projection =>
      session.connect(message => {
        if (message.kind === 'welcome')
          projection.initialize(message.snapshot, message.sessionId);
        else projection.receive(message);
      })
    );
    const changed = vscode.workspace.onDidChangeTextDocument(event => {
      if (event.document === document) session.changed();
    });
    try {
      for (const connection of connections)
        await connection.receive({
          kind: 'hello',
          instanceId: 'panel',
          supported: [1],
        });
      projections[0].local('aBc');
      projections[1].local('aXc');
      await Promise.all(
        connections.map((connection, index) =>
          connection.receive(requests[index][0])
        )
      );
      expect(document.getText()).toBe('aBc');
      expect(projections[0].text).toBe('aBc');
      expect(projections[0].conflict).toBe('');
      expect(projections[1].text).toBe('aXc');
      expect(projections[1].conflict).toContain('paused');
      // Duplicate delivery must not mutate an already accepted document.
      const version = document.version;
      await connections[0].receive(requests[0][0]);
      expect(document.version).toBe(version);
      const editor = await vscode.window.showTextDocument(document);
      await editor.edit(edit =>
        edit.insert(new vscode.Position(0, 3), ' native')
      );
      expect(projections[0].text).toBe('aBc native');
      expect(projections[1].text).toBe('aXc');
    } finally {
      changed.dispose();
      connections.forEach(connection => connection.dispose());
      session.dispose();
      await vscode.commands.executeCommand(
        'workbench.action.revertAndCloseActiveEditor'
      );
    }
  });
});

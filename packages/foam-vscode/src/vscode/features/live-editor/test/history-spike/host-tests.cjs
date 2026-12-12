// Local file bridge between Playwright and the real extension host.
const vscode = require('vscode');
const fs = require('node:fs');
const path = require('node:path');
exports.run = async function () {
  await vscode.extensions
    .getExtension('foam-local.foam-history-feasibility-spike')
    .activate();
  const directory = process.env.FOAM_HISTORY_SPIKE_DIR;
  fs.writeFileSync(
    path.join(directory, 'ready.json'),
    JSON.stringify({ version: vscode.version })
  );
  let last = 0;
  while (true) {
    await new Promise(resolve => setTimeout(resolve, 10));
    const file = path.join(directory, 'request.json');
    if (!fs.existsSync(file)) continue;
    let request;
    try {
      request = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      continue;
    }
    if (request.id <= last) continue;
    last = request.id;
    let value;
    try {
      const uri = vscode.Uri.joinPath(
        vscode.workspace.workspaceFolders[0].uri,
        request.file ?? 'note.md'
      );
      switch (request.operation) {
        case 'openNative':
          await vscode.window.showTextDocument(
            await vscode.workspace.openTextDocument(uri),
            { viewColumn: request.column ?? 1, preview: false }
          );
          value = await vscode.commands.executeCommand(
            'foam.historySpike.captureNative'
          );
          break;
        case 'openCustom':
          await vscode.commands.executeCommand(
            'vscode.openWith',
            uri,
            'foam.historySpike.' + request.type,
            { viewColumn: request.column ?? 2, preview: false }
          );
          break;
        case 'nativeEdit': {
          const editor = vscode.window.activeTextEditor;
          value = await editor.edit(
            e =>
              e.replace(
                new vscode.Range(0, request.from, 0, request.to),
                request.text
              ),
            request.options
          );
          break;
        }
        case 'workspaceEdit': {
          const edit = new vscode.WorkspaceEdit();
          edit.replace(
            uri,
            new vscode.Range(0, request.from, 0, request.to),
            request.text
          );
          value = await vscode.workspace.applyEdit(edit);
          break;
        }
        case 'inspect':
          value = await vscode.commands.executeCommand(
            'foam.historySpike.inspect'
          );
          break;
        case 'command':
          value = await vscode.commands.executeCommand(
            request.command,
            ...(request.args ?? [])
          );
          break;
        case 'stop':
          fs.writeFileSync(
            path.join(directory, 'response.json'),
            JSON.stringify({ id: last, ok: true })
          );
          return;
        default:
          throw new Error('Unknown operation');
      }
      fs.writeFileSync(
        path.join(directory, 'response.json'),
        JSON.stringify({ id: last, ok: true, value })
      );
    } catch (error) {
      fs.writeFileSync(
        path.join(directory, 'response.json'),
        JSON.stringify({ id: last, ok: false, error: String(error) })
      );
    }
  }
};

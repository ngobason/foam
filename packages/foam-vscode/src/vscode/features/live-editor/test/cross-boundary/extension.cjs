// Disposable public-API host. Never imported by Foam or its build.
const vscode = require('vscode');
const fs = require('node:fs');
const path = require('node:path');
exports.activate = context => {
  for (const [command, file] of [
    ['foamSpike.open', 'controls.html'],
    ['foamSpike.cm', 'cm-controls.html'],
  ]) {
    context.subscriptions.push(
      vscode.commands.registerCommand(command, () => {
        const panel = vscode.window.createWebviewPanel(
          'foamSpike',
          'Selection control',
          vscode.ViewColumn.One,
          { enableScripts: true }
        );
        const nonce = 'crossBoundaryFeasibilityOnly';
        panel.webview.html = fs
          .readFileSync(path.join(__dirname, file), 'utf8')
          .replace(
            /<meta charset="utf-8"\s*\/?>/,
            `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">`
          )
          .replace('<script>', `<script nonce="${nonce}">`)
          .replace(
            '<!-- CODEMIRROR -->',
            () =>
              `<script nonce="${nonce}">${fs.readFileSync(
                path.join(__dirname, 'cm-controls.js'),
                'utf8'
              )}</script>`
          );
        panel.webview.onDidReceiveMessage(
          async message => {
            if (typeof message.trace !== 'string') return;
            const uri = await vscode.window.showSaveDialog({
              filters: { JSON: ['json'] },
            });
            if (uri)
              await vscode.workspace.fs.writeFile(
                uri,
                Buffer.from(message.trace)
              );
          },
          undefined,
          context.subscriptions
        );
      })
    );
  }
};

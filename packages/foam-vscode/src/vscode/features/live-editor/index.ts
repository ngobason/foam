import * as vscode from 'vscode';
import { LiveEditorProvider, VIEW_TYPE } from './host/provider';

export default function liveEditor(
  context: vscode.ExtensionContext,
  foamPromise: Promise<unknown>
): void {
  const provider = new LiveEditorProvider(context.extensionUri, foamPromise);
  context.subscriptions.push(
    provider,
    vscode.window.registerCustomEditorProvider(VIEW_TYPE, provider, {
      supportsMultipleEditorsPerDocument: true,
      webviewOptions: { retainContextWhenHidden: true },
    })
  );
}

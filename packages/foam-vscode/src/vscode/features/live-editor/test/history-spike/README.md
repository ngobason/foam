# History feasibility spike

Independent, opt-in test extension for [Phase 03.6](../../../../../../../../docs/live-preview/design/HISTORY_FEASIBILITY.md). It is not imported by Foam and is not a migration candidate.

From the repository root:

```powershell
node packages/foam-vscode/src/vscode/features/live-editor/test/history-spike/build.cjs
node packages/foam-vscode/src/vscode/features/live-editor/test/history-spike/run.cjs
```

Requires an installed desktop VS Code (`VSCODE_EXECUTABLE` overrides the Windows default). Uses existing dependencies, real CodeMirror Webviews, keyboard input, the Edit menu and extension-host APIs. It opens only disposable notes in a fresh profile. Output stays in `packages/foam-vscode/out/history-spike/run-*`; `results.json` records successful assertions and expected failures of architecture hypotheses.

The text probe uses a visible native editor's undo-stop controls. Its simple snapshot/selection matching and message handling are fixture conveniences. The custom-document probe deliberately delays immutable history events to demonstrate the dirty/early-Undo gap. Save As, backup and revert explicitly reject calls; do not use this editor for real notes. No proposed or internal VS Code API is enabled.

The local file bridge in `host-tests.cjs` is active only under `--extensionTestsPath` in this disposable host. It is not a Foam command transport. The script is intentionally separate from unit/e2e discovery so normal suites do not launch this experiment.

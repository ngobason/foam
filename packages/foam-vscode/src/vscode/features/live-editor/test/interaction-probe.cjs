const fs = require('node:fs');
const file = 'packages/foam-vscode/out/webviews/live-preview/editor.js';
const source = fs.readFileSync(file, 'utf8');
if (!source.includes('var vscode = acquireVsCodeApi();'))
  throw Error('Probe anchor missing');
fs.writeFileSync(
  file,
  source.replace(
    'var vscode = acquireVsCodeApi();',
    `var vscode = acquireVsCodeApi();
let productionExtensions;
window.interactionProbe = { configure: variant => { productionExtensions ??= view.state.config.base; view.dispatch({selection: {anchor: 0}, scrollIntoView: true, effects: StateEffect.reconfigure.of(variant === 'minimal' ? [markdown(), EditorView.lineWrapping, drawSelection(), keymap.of(defaultKeymap)] : productionExtensions.filter(extension => extension !== livePreview))}); } };
`
  )
);

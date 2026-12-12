// Run from the repository root. No production registration or bundle changes.
const esbuild = require('esbuild');
const path = require('node:path');
const output = path.resolve(__dirname, '../../../../../../out/history-spike');
for (const [entry, platform] of [
  ['extension', 'node'],
  ['webview', 'browser'],
]) {
  esbuild.buildSync({
    entryPoints: [path.join(__dirname, entry + '.ts')],
    outfile: path.join(output, entry + (platform === 'node' ? '.cjs' : '.js')),
    bundle: true,
    platform,
    format: platform === 'node' ? 'cjs' : 'iife',
    external: ['vscode'],
    sourcemap: true,
  });
}

#!/usr/bin/env node
//
// Releases foam-vscode to the VS Code Marketplace and OpenVSX.
//
// Invoked by the workspace `release` script. Packaging runs the shared
// vscode:prepublish checks and builds, including both Webviews after clean.
//
// Both registries authenticate through GitHub Actions OIDC (trusted
// publishing), so this only publishes from a workflow job with
// `id-token: write`. Both uploads skip a version the registry already has,
// so a rerun after a partial failure completes the other one.
//
const { execSync } = require('child_process');

const run = cmd => execSync(cmd, { stdio: 'inherit' });

// 1. Clean; package's vscode:prepublish rebuilds all required assets.
run('yarn clean');

// 2. Package the .vsix.
run('yarn package');

// 3. Upload to the Marketplace.
run('yarn publish:vscode');

// 4. Upload the same vsix to OpenVSX.
run('yarn publish:openvsx');

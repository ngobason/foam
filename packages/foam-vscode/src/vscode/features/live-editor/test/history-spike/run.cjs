// Run from the repo root after build.cjs. Uses a fresh profile and disposable files.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { _electron: electron } = require('playwright-core');
const directory = fs.mkdtempSync(
  path.resolve(__dirname, '../../../../../../out/history-spike/run-')
);
const workspace = path.join(directory, 'workspace');
fs.mkdirSync(workspace);
for (const name of ['note.md', 'commands.md', 'custom.md', 'empty.md'])
  fs.writeFileSync(path.join(workspace, name), '');
fs.mkdirSync(path.join(directory, 'profile/User'), { recursive: true });
fs.writeFileSync(
  path.join(directory, 'profile/User/settings.json'),
  JSON.stringify({
    'workbench.startupEditor': 'none',
    'workbench.tips.enabled': false,
    'security.workspace.trust.enabled': false,
    'files.autoSave': 'off',
    'telemetry.telemetryLevel': 'off',
    'update.mode': 'none',
    'git.enabled': false,
    'chat.disableAIFeatures': true,
  })
);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check, label) {
  const start = Date.now();
  while (Date.now() - start < 30000) {
    const result = await check();
    if (result) return result;
    await delay(25);
  }
  throw new Error('Timeout: ' + label);
}
let id = 0;
async function host(operation, data = {}) {
  const request = { id: ++id, operation, ...data };
  fs.writeFileSync(
    path.join(directory, 'request.json'),
    JSON.stringify(request)
  );
  const response = await until(() => {
    try {
      const r = JSON.parse(
        fs.readFileSync(path.join(directory, 'response.json'), 'utf8')
      );
      return r.id === request.id && r;
    } catch {
      return false;
    }
  }, operation);
  if (!response.ok) throw new Error(response.error);
  return response.value;
}
const results = [];
function record(name, observation) {
  results.push({ name, observation });
  console.log(name + ': ' + JSON.stringify(observation));
}
(async () => {
  const env = { ...process.env, FOAM_HISTORY_SPIKE_DIR: directory };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({
    executablePath:
      process.env.VSCODE_EXECUTABLE ??
      'C:/Users/OS/AppData/Local/Programs/Microsoft VS Code/Code.exe',
    args: [
      workspace,
      '--extensionDevelopmentPath=' + __dirname,
      '--extensionTestsPath=' + path.join(__dirname, 'host-tests.cjs'),
      '--user-data-dir=' + path.join(directory, 'profile'),
      '--extensions-dir=' + path.join(directory, 'extensions'),
      '--disable-gpu',
      '--disable-workspace-trust',
      '--disable-updates',
      '--skip-welcome',
      '--skip-release-notes',
      '--new-window',
    ],
    env,
  });
  try {
    const page = await app.firstWindow();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await until(
      () => fs.existsSync(path.join(directory, 'ready.json')),
      'host ready'
    );
    record(
      'environment',
      JSON.parse(fs.readFileSync(path.join(directory, 'ready.json'), 'utf8'))
    );
    const command = (name, args) => host('command', { command: name, args });
    async function editorFrame() {
      return until(async () => {
        for (const frame of page.frames())
          if (await frame.locator('.cm-content').count()) return frame;
      }, 'CodeMirror Webview');
    }
    const text = frame =>
      frame.evaluate(() => window.historySpikeView.state.doc.toString());
    const selection = frame =>
      frame.evaluate(() => {
        const s = window.historySpikeView.state.selection.main;
        return { anchor: s.anchor, head: s.head };
      });
    async function menuHistory(name) {
      await page.getByRole('menuitem', { name: 'Edit', exact: true }).click();
      const item = page.getByRole('menuitem', { name: new RegExp('^' + name) });
      await item.hover();
      await delay(150);
      await item.click();
      await item.waitFor({ state: 'hidden' });
    }
    async function expectText(frame, expected) {
      await until(
        async () => (await text(frame)) === expected,
        JSON.stringify(expected)
      );
    }
    await host('openNative');
    await host('openCustom', { type: 'text' });
    let frame = await editorFrame();
    await frame.locator('.cm-content').click();
    await page.keyboard.type('word', { delay: 40 });
    await until(
      async () => (await host('inspect')).text === 'word',
      'accepted word'
    );
    await page.keyboard.press('Control+z');
    await expectText(frame, '');
    assert.deepEqual(await selection(frame), { anchor: 0, head: 0 });
    assert.equal((await host('inspect')).dirty, false);
    await page.keyboard.press('Control+y');
    await expectText(frame, 'word');
    assert.deepEqual(await selection(frame), { anchor: 4, head: 4 });
    record('A rapid word undo/redo', {
      text: await text(frame),
      selection: await selection(frame),
      dirty: (await host('inspect')).dirty,
    });
    await menuHistory('Undo');
    await expectText(frame, '');
    assert.equal((await host('inspect')).dirty, false);
    await menuHistory('Redo');
    await expectText(frame, 'word');
    assert.equal((await host('inspect')).dirty, true);
    await frame.locator('.cm-content').click();
    await page.keyboard.press('End');
    record(
      'A Edit menu undo/redo',
      'Exact word and clean/dirty state restored'
    );
    await delay(650);
    await page.keyboard.type('x');
    await expectText(frame, 'wordx');
    await until(
      async () => (await host('inspect')).text === 'wordx',
      'accepted pause'
    );
    await page.keyboard.press('Control+z');
    await expectText(frame, 'word');
    record('A pause boundary', await text(frame));
    await delay(650);
    for (let n = 0; n < 3; n++) {
      await page.keyboard.press('Backspace');
      await delay(40);
    }
    await until(
      async () => (await host('inspect')).text === 'w',
      'accepted deletions'
    );
    await page.keyboard.press('Control+z');
    await expectText(frame, 'word');
    assert.deepEqual(await selection(frame), { anchor: 4, head: 4 });
    record('A repeated deletion undo', {
      text: await text(frame),
      selection: await selection(frame),
    });
    // A replacement boundary and historical selection.
    await page.keyboard.press('Control+a');
    await page.keyboard.type('Z');
    await until(
      async () => (await host('inspect')).text === 'Z',
      'accepted replacement'
    );
    await page.keyboard.press('Control+z');
    await expectText(frame, 'word');
    assert.deepEqual(await selection(frame), { anchor: 0, head: 4 });
    record('A replacement selection', await selection(frame));
    // Native Undo uses the same stack, then custom Redo returns to it.
    await host('openNative');
    await command('undo');
    // The replacement after deletion-Undo discarded that deletion's redo branch.
    // The next older operation is the original word insertion.
    assert.equal((await host('inspect')).text, '');
    await host('openCustom', { type: 'text' });
    frame = await editorFrame();
    await frame.locator('.cm-content').click();
    await page.keyboard.press('Control+y');
    await expectText(frame, 'word');
    record('A native/custom switch', (await host('inspect')).text);
    // Empty edits cannot seal an open group, even with both stops requested.
    await host('openNative', { file: 'empty.md' });
    await host('nativeEdit', {
      text: 'a',
      from: 0,
      to: 0,
      options: { undoStopBefore: true, undoStopAfter: false },
    });
    await command('foam.historySpike.emptyBoundary');
    await host('nativeEdit', {
      text: 'b',
      from: 1,
      to: 1,
      options: { undoStopBefore: false, undoStopAfter: false },
    });
    await command('undo');
    assert.equal((await host('inspect')).text, '');
    record('A empty boundary falsified', 'One Undo removed both a and b');
    // Replace the only native editor for this resource with a custom tab.
    await host('openNative', { file: 'empty.md' });
    await host('openCustom', { file: 'empty.md', type: 'text', column: 1 });
    await delay(300);
    record('A custom-only availability', {
      visibleNative: (await host('inspect')).visibleNative,
    });
    // Direct bridge request exercises the saved native reference without changing production.
    let hiddenError;
    try {
      await command('foam.historySpike.emptyBoundary');
    } catch (error) {
      hiddenError = String(error);
    }
    record(
      'A saved reference after replacement',
      hiddenError ?? 'empty edit returned (does not prove a real edit works)'
    );
    // Command-only grouping moves native history; no inverse text is written.
    await host('openNative', { file: 'commands.md' });
    for (let n = 0; n < 3; n++)
      await host('workspaceEdit', {
        file: 'commands.md',
        from: n,
        to: n,
        text: 'cat'[n],
      });
    await command('foam.historySpike.groupedUndo', [3]);
    assert.equal((await host('inspect')).text, '');
    for (let n = 0; n < 3; n++) await command('redo');
    await command('undo');
    assert.equal((await host('inspect')).text, 'ca');
    record('A command-only grouping falsified', {
      groupedShortcut: '',
      singleWorkbenchUndo: 'ca',
    });
    // Close text panes first so only the custom document's frame is returned.
    await command('workbench.action.files.saveAll');
    await command('workbench.action.closeAllEditors');
    await host('openCustom', {
      file: 'custom.md',
      type: 'document',
      column: 1,
    });
    frame = await editorFrame();
    await frame.locator('.cm-content').click();
    await page.keyboard.type('word', { delay: 40 });
    await until(
      async () => (await host('inspect')).custom === 'word',
      'custom draft'
    );
    const before = await host('inspect');
    await command('undo');
    const early = await host('inspect');
    record('C unpublished group hazard', {
      before: before.customTabs,
      afterUndo: early.custom,
    });
    assert.equal(before.customTabs[0].dirty, false);
    assert.equal(early.custom, 'word');
    await delay(650);
    await command('undo');
    await expectText(frame, '');
    await command('redo');
    await expectText(frame, 'word');
    assert.deepEqual(await selection(frame), { anchor: 4, head: 4 });
    record('B/C settled CM group', {
      text: await text(frame),
      selection: await selection(frame),
      tabs: (await host('inspect')).customTabs,
    });
    // Native editing does not observe a dirty CustomDocument buffer.
    await host('openNative', { file: 'custom.md', column: 2 });
    const split = await host('inspect');
    assert.equal(split.text, '');
    assert.equal(split.custom, 'word');
    record('C native interoperability falsified', {
      native: split.text,
      custom: split.custom,
      nativeDirty: split.dirty,
      tabs: split.customTabs,
    });
    fs.writeFileSync(
      path.join(directory, 'trace.json'),
      JSON.stringify(await host('inspect'), null, 2)
    );
    fs.writeFileSync(
      path.join(directory, 'results.json'),
      JSON.stringify(results, null, 2)
    );
    console.log('HISTORY_SPIKE_PASS ' + directory);
    await host('stop');
  } finally {
    fs.writeFileSync(
      path.join(directory, 'observations.json'),
      JSON.stringify(results, null, 2)
    );
    await app.close();
  }
})().catch(error => {
  console.error(error);
  console.error('Evidence: ' + directory);
  process.exitCode = 1;
});

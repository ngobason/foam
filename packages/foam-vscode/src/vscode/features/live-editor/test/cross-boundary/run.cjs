// Local-only feasibility measurement. Uses installed Playwright; no downloads.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { _electron, chromium } = require('playwright-core');
const { cmSmoke } = require('./cm-smoke.cjs');
const root = path.resolve(__dirname, '../../../../../../../..');
const output = path.join(
  root,
  'packages/foam-vscode/out/vscode/features/live-editor/test/cross-boundary'
);
fs.mkdirSync(output, { recursive: true });
for (const file of ['extension.cjs', 'controls.html', 'cm-controls.html'])
  fs.copyFileSync(path.join(__dirname, file), path.join(output, file));
const cmControl = process.argv.some(arg =>
  ['--prepare-cm', '--cm-smoke', '--cm-wrap-control', '--cm-stable'].includes(
    arg
  )
);
if (cmControl)
  require('esbuild').buildSync({
    entryPoints: [path.join(__dirname, 'cm-controls.ts')],
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    outfile: path.join(output, 'cm-controls.js'),
  });
fs.writeFileSync(
  path.join(output, 'package.json'),
  JSON.stringify({
    name: 'foam-selection-spike',
    publisher: 'local',
    version: '0.0.0',
    engines: { vscode: '^1.85.0' },
    main: './extension.cjs',
    activationEvents: ['onCommand:foamSpike.open', 'onCommand:foamSpike.cm'],
    contributes: {
      commands: [
        { command: 'foamSpike.open', title: 'Selection Spike: Open controls' },
        {
          command: 'foamSpike.cm',
          title: 'Selection Spike: Open CodeMirror controls',
        },
      ],
    },
  })
);
const code =
  process.env.FOAM_SPIKE_CODE ||
  'C:/Users/OS/AppData/Local/Programs/Microsoft VS Code/Code.exe';
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function measure(
  page,
  frame,
  label,
  kind,
  cancel = false,
  capture = false
) {
  const mouse = page.mouse;
  await frame.evaluate(
    ([kind, cancel, capture]) => window.probe.configure(kind, cancel, capture),
    [kind, cancel, capture]
  );
  await sleep(650); // Separate gestures so Chromium cannot classify a double click.
  const box = await frame.locator('#surface').boundingBox();
  const edge =
    frame === page.mainFrame()
      ? box.x
      : (await frame.frameElement()).boundingBox().then(b => b.x);
  const outside = (await edge) - 80;
  const stages = [];
  await mouse.move(box.x + 80, box.y + 84);
  await mouse.down();
  try {
    for (const line of [2, 1, 0, 2]) {
      await mouse.move(outside, box.y + line * 24 + 12, { steps: 16 });
      await sleep(100);
      stages.push({
        line,
        x: outside,
        y: box.y + line * 24 + 12,
        ...(await frame.evaluate(() => window.probe.snapshot())),
      });
    }
  } finally {
    await mouse.up();
  }
  await sleep(100);
  const released = await frame.evaluate(() => window.probe.snapshot());
  await mouse.move(box.x + 160, box.y + 36, { steps: 8 });
  await sleep(100);
  const result = {
    label,
    kind,
    cancel,
    capture,
    box,
    stages,
    released,
    returned: await frame.evaluate(() => window.probe.snapshot()),
    events: await frame.evaluate(() => window.probe.events),
    ua: await frame.evaluate(() => navigator.userAgent),
  };
  for (const state of [...stages, released, result.returned])
    assert.equal(
      state.source,
      'first **bold** river\nsecond bridge\nthird bank\nfourth shore'
    );
  assert.deepEqual(
    [result.returned.anchor, result.returned.head],
    [released.anchor, released.head],
    'Moving after outside release must not extend selection'
  );
  fs.writeFileSync(
    path.join(output, `${label}-${kind}-${cancel}-${capture}.json`),
    JSON.stringify(result, null, 2)
  );
  assert(
    result.events.some(
      event => event.type === 'pointerdown' && event.target === 'surface'
    ),
    'Input control did not reach the surface; no routing conclusion is valid'
  );
  console.log(
    label,
    kind,
    { cancel, capture },
    stages.map(s => [s.anchor, s.head]),
    'release',
    released.captured,
    'outside moves',
    result.events.filter(
      e => ['mousemove', 'pointermove'].includes(e.type) && e.x < 0
    ).length
  );
}
async function main() {
  if (
    process.argv.includes('--prepare') ||
    process.argv.includes('--prepare-cm')
  ) {
    console.log(output);
    return;
  }
  if (
    !process.argv.includes('--browser') &&
    !process.argv.includes('--serve') &&
    !process.argv.includes('--cross-port')
  ) {
    const profile = fs.mkdtempSync(path.join(output, 'profile-'));
    const user = path.join(profile, 'User');
    fs.mkdirSync(user);
    fs.writeFileSync(
      path.join(user, 'settings.json'),
      JSON.stringify({
        'window.dialogStyle': 'custom',
        'workbench.startupEditor': 'none',
        'security.workspace.trust.enabled': false,
        'telemetry.telemetryLevel': 'off',
        'update.mode': 'none',
        'extensions.autoCheckUpdates': false,
        'extensions.autoUpdate': false,
        'git.enabled': false,
      })
    );
    const app = await _electron.launch({
      executablePath: code,
      env,
      args: [
        `--extensionDevelopmentPath=${output}`,
        `--user-data-dir=${profile}`,
        `--extensions-dir=${path.join(profile, 'extensions')}`,
        '--skip-welcome',
        '--skip-release-notes',
        '--disable-gpu',
        '--new-window',
        root,
      ],
    });
    try {
      const runtime = await app.evaluate(() => process.versions);
      console.log('RUNTIME', runtime);
      fs.writeFileSync(
        path.join(output, 'runtime.json'),
        JSON.stringify(runtime, null, 2)
      );
      const page = await app.firstWindow();
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].setContentSize(1280, 800)
      );
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
      await page.locator('.monaco-workbench').waitFor();
      const input = page.getByRole('textbox', {
        name: 'Type the name of a command to run.',
      });
      const title = cmControl
        ? 'Selection Spike: Open CodeMirror controls'
        : 'Selection Spike: Open controls';
      for (let attempt = 0; attempt < 3; attempt++) {
        await page.keyboard.press('F1');
        try {
          await input.waitFor({ timeout: 5000 });
          await input.fill('>' + title);
          await page
            .getByRole('option', { name: title, exact: true })
            .first()
            .click({ timeout: 5000 });
          break;
        } catch (error) {
          if (attempt === 2) throw error;
          // The palette snapshots contributions before the development
          // extension has necessarily registered its command. Reopen it.
          await page.keyboard.press('Escape');
        }
      }
      let frame;
      for (let i = 0; i < 120 && !frame; i++) {
        for (const candidate of page.frames())
          if (
            await candidate
              .locator(cmControl ? '#mode' : '#surface')
              .count()
              .catch(() => 0)
          )
            frame = candidate;
        if (!frame) await sleep(250);
      }
      if (!frame) throw Error('Control Webview did not load');
      console.log(
        'FRAMES',
        page.frames().map(f => f.url())
      );
      if (cmControl) {
        await cmSmoke(page, frame, output, () =>
          app.evaluate(({ clipboard }) => clipboard.readText())
        );
        return;
      }
      for (const kind of ['plain', 'textarea', 'contenteditable'])
        await measure(page, frame, 'webview', kind);
      // New hypothesis: native default selection establishes a different routing
      // path, which mousedown cancellation removes, even with explicit capture.
      await measure(page, frame, 'webview', 'contenteditable', false, true);
      await measure(page, frame, 'webview', 'contenteditable', true, true);
    } finally {
      await app.close();
    }
    return;
  }
  const html = fs.readFileSync(path.join(__dirname, 'controls.html'), 'utf8');
  const handle = (req, res) => {
    res.setHeader('Content-Type', 'text/html');
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/parent') {
      const host = url.searchParams.get('cross') ? '127.0.0.1' : 'localhost';
      const port = url.searchParams.get('port')
        ? second.address().port
        : server.address().port;
      res.end(
        `<style>iframe{position:absolute;left:320px;top:100px;width:900px;height:550px;border:0}</style><p>Parent selection area</p><iframe src="http://${host}:${port}/"></iframe>`
      );
    } else res.end(html);
  };
  const server = http.createServer(handle);
  const second = http.createServer(handle);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  await new Promise(resolve => second.listen(0, '127.0.0.1', resolve));
  if (process.argv.includes('--serve')) {
    console.log(
      `Physical browser controls: http://localhost:${
        server.address().port
      }/parent?cross=1 (use ?port=1 for same-site cross-origin, remove query for same-origin, /parent for top page)`
    );
    return;
  }
  let browser;
  try {
    browser = await chromium.launch({
      channel: process.env.FOAM_SPIKE_BROWSER || 'msedge',
      headless: false,
    });
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
    });
    const base = `http://localhost:${server.address().port}`;
    console.log('BROWSER', browser.version());
    for (const mode of process.argv.includes('--cross-port')
      ? ['cross-port']
      : ['top', 'same', 'cross']) {
      await page.goto(
        mode === 'top'
          ? base
          : `${base}/parent${
              mode === 'cross'
                ? '?cross=1'
                : mode === 'cross-port'
                ? '?port=1'
                : ''
            }`
      );
      if (mode === 'top')
        await page.addStyleTag({ content: 'body{margin-left:344px}' });
      const frame =
        mode === 'top'
          ? page.mainFrame()
          : await page
              .locator('iframe')
              .contentFrame()
              .locator('#surface')
              .waitFor()
              .then(() => page.frames()[1]);
      for (const kind of mode === 'cross-port'
        ? ['contenteditable']
        : ['plain', 'textarea', 'contenteditable'])
        await measure(page, frame, mode, kind);
      if (mode === 'same' || mode === 'cross') {
        await measure(page, frame, mode, 'contenteditable', false, true);
        await measure(page, frame, mode, 'contenteditable', true, true);
      }
    }
  } finally {
    await browser?.close();
    server.close();
    second.close();
  }
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

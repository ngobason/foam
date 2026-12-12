const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// In-frame instrumentation and native DOM -> CM observer checks. These do not
// claim physical cross-frame feasibility, which needs the disposable controls.
exports.cmSmoke = async (page, frame, output, readClipboard) => {
  const results = [];
  const stabilization = process.argv.includes('--cm-stable');
  if (stabilization) await frame.locator('#stable').check();
  const cases = stabilization
    ? [['delegate', true, true]]
    : process.argv.includes('--cm-wrap-control')
    ? [['delegate', false, true]]
    : [
        ['cm', false, false],
        ['cm-no-draw', false, false],
        ['delegate', false, false],
        ['delegate-no-draw', false, false],
        ['delegate', true, false],
        ['delegate', true, true],
      ];
  for (const [mode, preview, wrapped] of cases) {
    const label = `${mode}-${preview}-${wrapped}`;
    console.log('CM_CASE', label);
    await frame.evaluate(
      ([mode, preview, wrapped]) =>
        window.cmProbe.configure(mode, preview, wrapped),
      [mode, preview, wrapped]
    );
    await sleep(650);
    const editor = await frame.locator('.cm-content').boundingBox();
    const point = async pos => {
      const inner = await frame.evaluate(pos => window.cmProbe.point(pos), pos);
      const host = await (await frame.frameElement()).boundingBox();
      return { x: host.x + inner.x, y: host.y + inner.y };
    };
    const anchor = wrapped ? 105 : 55;
    const start = await point(anchor);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    try {
      for (const pos of wrapped ? [75, 25, 90, 12] : [38, 25, 48, 12]) {
        const end = await point(pos);
        await page.mouse.move(end.x, end.y, { steps: 12 });
        await sleep(100);
        const state = await frame.evaluate(() => window.cmProbe.snapshot());
        const host = await (await frame.frameElement()).boundingBox();
        const hit = await frame.evaluate(point => window.cmProbe.hit(point), {
          x: end.x - host.x,
          y: end.y - host.y,
        });
        fs.writeFileSync(
          path.join(output, 'cm-last-gesture.json'),
          JSON.stringify(
            {
              label,
              start,
              end,
              pos,
              hit,
              editor,
              state,
              events: await frame.evaluate(() => window.cmProbe.events),
            },
            null,
            2
          )
        );
        assert.deepEqual(
          state.dom,
          state.cm,
          `${mode}: native DOM and CM must agree`
        );
        assert.equal(state.cm.anchor, anchor);
        // Revealed delimiters can move text under the stationary pointer.
        // Assert the actual final-coordinate mapping for decorated cases.
        assert.equal(state.cm.head, preview ? hit : pos);
        assert.equal(state.documentChanges, 0);
        assert.equal(state.exact, true);
      }
    } finally {
      await page.mouse.up();
    }
    const selected = await frame.evaluate(() => window.cmProbe.snapshot());
    if (stabilization) {
      assert.equal(selected.dragging, false);
      assert.equal(selected.cm.anchor, anchor);
      assert.equal(selected.cm.head, 12);
    }
    await page.keyboard.press('ControlOrMeta+C');
    let clipboard = '';
    for (let i = 0; i < 30; i++) {
      clipboard = await readClipboard();
      if (clipboard === selected.cm.selected) break;
      await sleep(100);
    }
    fs.writeFileSync(
      path.join(output, `cm-copy-${label}.json`),
      JSON.stringify(
        {
          clipboard,
          selected,
          events: await frame.evaluate(() => window.cmProbe.events),
        },
        null,
        2
      )
    );
    assert.equal(clipboard, selected.cm.selected);
    await page.keyboard.press('Shift+ArrowRight');
    await sleep(100);
    const keyboard = await frame.evaluate(() => window.cmProbe.snapshot());
    assert.equal(keyboard.cm.head, selected.cm.head + 1);
    assert.deepEqual(keyboard.cm, keyboard.dom);
    const bridge = await point(keyboard.source.indexOf('bridge') + 2);
    await sleep(650);
    await page.mouse.dblclick(bridge.x, bridge.y);
    await sleep(100);
    const doubleClick = await frame.evaluate(() => window.cmProbe.snapshot());
    assert.equal(doubleClick.cm.selected, 'bridge');
    assert.deepEqual(doubleClick.dom, doubleClick.cm);
    assert.equal(doubleClick.documentChanges, 0);
    const events = await frame.evaluate(() => window.cmProbe.events);
    const down = events.find(
      event =>
        event.type ===
        (mode.startsWith('delegate') ? 'delegated-mousedown' : 'mousedown')
    );
    assert(down, 'The mousedown positive control must reach the surface');
    assert.equal(down.prevented, !mode.startsWith('delegate'));
    assert.equal(
      events.find(event => event.type === 'copy')?.clipboard,
      selected.cm.selected
    );
    const result = {
      mode,
      preview,
      wrapped,
      editor,
      keyboard,
      doubleClick,
      clipboard,
      events,
    };
    fs.writeFileSync(
      path.join(output, `cm-smoke-${label}.json`),
      JSON.stringify(result, null, 2)
    );
    results.push({
      mode,
      preview,
      wrapped,
      downPrevented: down.prevented,
      keyboard,
      clipboard,
      records: events.length,
    });
  }
  console.log('CM_SMOKE', JSON.stringify(results));
  if (stabilization) {
    await frame.evaluate(() =>
      window.cmProbe.configure('delegate', true, true)
    );
    await sleep(650);
    const host = await (await frame.frameElement()).boundingBox();
    const point = await frame.evaluate(() => window.cmProbe.point(105));
    await page.mouse.move(host.x + point.x, host.y + point.y);
    await page.mouse.down();
    await page.mouse.move(host.x - 80, host.y + point.y, { steps: 12 });
    await page.mouse.up();
    await sleep(100);
    const outside = await frame.evaluate(() => window.cmProbe.snapshot());
    await page.mouse.move(host.x + point.x, host.y + point.y, { steps: 12 });
    await sleep(100);
    const returned = await frame.evaluate(() => window.cmProbe.snapshot());
    assert.equal(returned.dragging, false);
    assert.equal(returned.exact, true);
    assert.equal(returned.documentChanges, 0);
    assert.deepEqual(
      [returned.cm.anchor, returned.cm.head],
      [outside.cm.anchor, outside.cm.head]
    );
    assert.deepEqual(returned.dom, returned.cm);
    fs.writeFileSync(
      path.join(output, 'cm-stable-release.json'),
      JSON.stringify(
        {
          outside,
          returned,
          events: await frame.evaluate(() => window.cmProbe.events),
        },
        null,
        2
      )
    );
    console.log('STABLE_RELEASE', JSON.stringify({ outside, returned }));
  }
};

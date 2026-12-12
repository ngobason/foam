import { expect, test } from 'vitest';
import { openVSCode } from '../../../test/ui/vscode-window';
import { editorSnapshot } from './test/ui-editor';

const source = 'first **bold** river\nsecond bridge\nthird bank\nfourth shore';

test('native editor selects continuously while the pointer stays in Explorer', async () => {
  const window = await openVSCode({
    files: { 'native.md': source },
    settings: { 'foam.edit.linkReferenceDefinitions': 'off' },
  });
  await window.openFile('native.md');
  const lines = window.page.locator('.monaco-editor .view-lines .view-line');
  await expect.poll(() => lines.count()).toBe(4);
  const boxes = await Promise.all(
    [0, 1, 2, 3].map(i => lines.nth(i).boundingBox())
  );
  const outside = boxes[0]!.x - 100;
  await window.page.mouse.move(boxes[3]!.x + 80, boxes[3]!.y + 8);
  await window.page.mouse.down();
  try {
    for (const index of [2, 1, 0, 2]) {
      await window.page.mouse.move(outside, boxes[index]!.y + 8, { steps: 16 });
      const status = await window.page
        .locator('.statusbar-item')
        .allTextContents();
      const position = status.find(text => /Ln \d+, Col/.test(text));
      console.log('NATIVE_OUTSIDE', index, position);
      expect(position).toContain(`Ln ${index + 1}, Col 1`);
    }
  } finally {
    await window.page.mouse.up();
  }
});

test.each(
  process.env.FOAM_CAPTURE_EXPERIMENT
    ? ['raw', 'capture', 'editor-capture', 'delayed-capture']
    : ['production']
)(
  'records pointer delivery and selection while remaining outside: %s',
  async variant => {
    const window = await openVSCode({
      files: { 'capture.md': source },
      settings: {
        'workbench.editorAssociations': { '*.md': 'foam.livePreviewEditor' },
        'foam.edit.linkReferenceDefinitions': 'off',
      },
    });
    await window.openFile('capture.md');
    const frame = await window.webview('.cm-editor');
    const events = await frame.evaluateHandle(variant => {
      const events: unknown[] = [];
      const content = document.querySelector(
        variant === 'editor-capture' ? '.cm-editor' : '.cm-content'
      )!;
      if (variant.includes('capture'))
        content.addEventListener('pointerdown', event => {
          const e = event as PointerEvent;
          if (variant === 'delayed-capture')
            setTimeout(() => content.setPointerCapture(e.pointerId), 0);
          else content.setPointerCapture(e.pointerId);
        });
      for (const type of [
        'pointerdown',
        'gotpointercapture',
        'pointermove',
        'mousemove',
        'pointerup',
        'mouseup',
        'lostpointercapture',
        'pointercancel',
      ]) {
        document.addEventListener(type, event => {
          const e = event as PointerEvent;
          events.push({
            type,
            x: e.clientX,
            y: e.clientY,
            buttons: e.buttons,
            captured: content.hasPointerCapture(e.pointerId),
          });
        });
      }
      return events;
    }, variant);
    const lines = frame.locator('.cm-line');
    const boxes = await Promise.all(
      [0, 1, 2, 3].map(i => lines.nth(i).boundingBox())
    );
    const area = (await frame.locator('.cm-editor').boundingBox())!;
    await frame.locator('.cm-content').focus();
    await window.page.mouse.move(boxes[3]!.x + 80, boxes[3]!.y + 8);
    await window.page.mouse.down();
    await frame.evaluate(() => new Promise(resolve => setTimeout(resolve, 30)));
    const trace: unknown[] = [];
    try {
      for (const index of [2, 1, 0, 2]) {
        await window.page.mouse.move(area.x - 80, boxes[index]!.y + 8, {
          steps: 16,
        });
        trace.push({
          index,
          ...(await editorSnapshot(frame)),
          captured: await frame.evaluate(
            () =>
              document.querySelector('.cm-content')!.hasPointerCapture(1) ||
              document.querySelector('.cm-editor')!.hasPointerCapture(1)
          ),
        });
      }
    } finally {
      await window.page.mouse.up();
    }
    const afterRelease = await frame.evaluate(() => ({
      content: document.querySelector('.cm-content')!.hasPointerCapture(1),
      editor: document.querySelector('.cm-editor')!.hasPointerCapture(1),
    }));
    console.log('CAPTURE_RELEASE', variant, afterRelease);
    console.log(
      'CAPTURE_TRACE',
      variant,
      JSON.stringify(trace),
      'EVENTS',
      JSON.stringify(await events.jsonValue())
    );
    const state = await editorSnapshot(frame);
    expect(state.source).toBe(source);
    if (!process.env.FOAM_CAPTURE_EXPERIMENT)
      expect((trace[1] as { head: number }).head).toBe(
        source.indexOf('second bridge')
      );
  }
);

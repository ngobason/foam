import { expect, test } from 'vitest';
import type { EditorView } from '@codemirror/view';
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { openVSCode } from '../../../test/ui/vscode-window';
import { editorSnapshot } from './test/ui-editor';

test('native wrapped drag preserves endpoints through reveal and missing outside release', async () => {
  const source =
    'first **bold words with Vietnamese Tiếng Việt 😀 and enough words to wrap across several visual lines in this fixture** river\nsecond bridge\nthird bank\nfourth shore';
  const window = await openVSCode({
    files: { 'drag.md': source },
    settings: {
      'workbench.editorAssociations': { '*.md': 'foam.livePreviewEditor' },
      'foam.edit.linkReferenceDefinitions': 'off',
    },
  });
  await window.page.addInitScript(() => {
    const messages: string[] = [];
    Object.assign(globalThis, { dragMessages: messages });
    Object.defineProperty(globalThis, 'acquireVsCodeApi', {
      configurable: true,
      set(acquire) {
        Object.defineProperty(globalThis, 'acquireVsCodeApi', {
          value: () => {
            const api = acquire();
            return {
              ...api,
              postMessage(message: { method?: string }) {
                if (message.method) messages.push(message.method);
                api.postMessage(message);
              },
            };
          },
        });
      },
    });
  });
  await window.openFile('drag.md');
  const frame = await window.webview('.cm-editor');
  await frame.locator('.cm-editor').evaluate(el => {
    (el as HTMLElement).style.width = '700px';
  });
  const state = async () => ({
    ...(await editorSnapshot(frame)),
    ...(await frame.locator('.cm-content').evaluate(el => {
      const view = (
        el as HTMLElement & { cmTile: { root: { view: EditorView } } }
      ).cmTile.root.view;
      const sel = document.getSelection()!;
      return {
        domAnchor:
          sel.anchorNode && el.contains(sel.anchorNode)
            ? view.posAtDOM(sel.anchorNode, sel.anchorOffset)
            : null,
        domHead:
          sel.focusNode && el.contains(sel.focusNode)
            ? view.posAtDOM(sel.focusNode, sel.focusOffset)
            : null,
      };
    })),
  });
  const point = async (pos: number) => {
    const p = await frame.locator('.cm-content').evaluate((el, pos) => {
      const view = (
        el as HTMLElement & { cmTile: { root: { view: EditorView } } }
      ).cmTile.root.view;
      const rect = view.coordsAtPos(pos)!;
      return { x: rect.left, y: (rect.top + rect.bottom) / 2 };
    }, pos);
    const host = (await (await frame.frameElement()).boundingBox())!;
    return { x: host.x + p.x, y: host.y + p.y };
  };
  const mouse = window.page.mouse;
  await new Promise(resolve => setTimeout(resolve, 650));
  const start = await point(105);
  await mouse.move(start.x, start.y);
  await mouse.down();
  try {
    for (const pos of [75, 25, 90, 12]) {
      const p = await point(pos);
      await mouse.move(p.x, p.y, { steps: 12 });
      await expect.poll(async () => (await state()).head).toBe(pos);
      const s = await state();
      expect(s.anchor).toBe(105);
      expect(s.domAnchor).toBe(s.anchor);
      expect(s.domHead).toBe(s.head);
      expect(await frame.locator('.foam-preview-delimiter').count()).toBe(0);
    }
  } finally {
    await mouse.up();
  }
  await expect
    .poll(() => frame.locator('.foam-preview-delimiter').count())
    .toBe(2);
  expect(await state()).toMatchObject({
    anchor: 105,
    head: 12,
    domAnchor: 105,
    domHead: 12,
  });
  await window.page.keyboard.press('ControlOrMeta+C');
  await expect
    .poll(() => frame.evaluate(() => navigator.clipboard.readText()))
    .toBe(source.slice(12, 105));
  await window.page.keyboard.press('ControlOrMeta+Home');
  await new Promise(resolve => setTimeout(resolve, 650));
  const again = await point(105);
  await mouse.move(again.x, again.y);
  await mouse.down();
  const host = (await (await frame.frameElement()).boundingBox())!;
  await mouse.move(host.x - 80, again.y, { steps: 12 });
  await mouse.up();
  const outside = await state();
  await mouse.move(again.x, again.y, { steps: 12 });
  await expect
    .poll(async () => {
      const s = await state();
      return [s.anchor, s.head, s.domAnchor, s.domHead];
    })
    .toEqual([outside.anchor, outside.head, outside.anchor, outside.head]);
  await expect
    .poll(() => frame.locator('.foam-preview-delimiter').count())
    .toBe(2);
  expect((await state()).source).toBe(source);
  expect(readFileSync(join(window.workspacePath, 'drag.md'), 'utf8')).toBe(
    source
  );
  const messages = await frame.evaluate(
    () => (globalThis as unknown as { dragMessages: string[] }).dragMessages
  );
  expect(messages.filter(m => /document\.(edit|undo|redo)/.test(m))).toEqual(
    []
  );

  // A normal click completes reveal without a timer or an extra edit.
  await window.page.keyboard.press('ControlOrMeta+Home');
  await new Promise(resolve => setTimeout(resolve, 650));
  const click = await point(10);
  await mouse.click(click.x, click.y);
  await expect
    .poll(() => frame.locator('.foam-preview-delimiter').count())
    .toBe(2);
  const bridge = await point(source.indexOf('bridge') + 2);
  await mouse.dblclick(bridge.x, bridge.y);
  await expect.poll(async () => (await state()).selected).toBe('bridge');
  const word = await state();
  await window.page.keyboard.down('Shift');
  const shift = await point(source.length);
  await mouse.click(shift.x, shift.y);
  await window.page.keyboard.up('Shift');
  expect((await state()).anchor).toBe(word.anchor);
  await window.page.keyboard.press('Shift+ArrowLeft');
  expect((await state()).head).toBe(source.length - 1);

  await window.page.keyboard.press('ControlOrMeta+Home');
  await new Promise(resolve => setTimeout(resolve, 650));
  const allStart = await point(source.length - 2);
  await mouse.move(allStart.x, allStart.y);
  await mouse.down();
  const allEnd = await point(0);
  await mouse.move(allEnd.x, allEnd.y, { steps: 20 });
  await expect.poll(async () => (await state()).head).toBe(0);
  expect(await frame.locator('.foam-preview-delimiter').count()).toBe(0);
  await window.page.keyboard.press('ControlOrMeta+C');
  await expect
    .poll(() => frame.evaluate(() => navigator.clipboard.readText()))
    .toBe(source.slice(0, source.length - 2));
  expect(await state()).toMatchObject({
    anchor: source.length - 2,
    head: 0,
    domAnchor: source.length - 2,
    domHead: 0,
  });
  await mouse.up();

  for (const end of ['pointercancel', 'keydown', 'blur', 'compositionstart']) {
    await window.page.keyboard.press('ControlOrMeta+Home');
    await new Promise(resolve => setTimeout(resolve, 650));
    const p = await point(105);
    await mouse.move(p.x, p.y);
    await mouse.down();
    expect(await frame.locator('.foam-preview-delimiter').count()).toBe(0);
    if (end === 'keydown') await window.page.keyboard.press('Shift+ArrowLeft');
    else if (end === 'blur')
      await frame.evaluate(() => globalThis.dispatchEvent(new Event('blur')));
    else await frame.locator('.cm-content').dispatchEvent(end);
    if (end === 'compositionstart')
      await frame.locator('.cm-content').dispatchEvent('compositionend');
    await expect
      .poll(() => frame.locator('.foam-preview-delimiter').count())
      .toBe(2);
    await mouse.up();
  }
  await window.page.keyboard.press('ControlOrMeta+Home');
  await new Promise(resolve => setTimeout(resolve, 650));
  const remoteStart = await point(105);
  await mouse.move(remoteStart.x, remoteStart.y);
  await mouse.down();
  writeFileSync(
    join(window.workspacePath, 'drag.md'),
    source + '\nremote 😀',
    'utf8'
  );
  await expect
    .poll(async () => (await state()).source, { timeout: 10000 })
    .toBe(source + '\nremote 😀');
  await expect
    .poll(() => frame.locator('.foam-preview-delimiter').count())
    .toBe(2);
  await mouse.up();
  expect(
    await frame.evaluate(() =>
      (globalThis as unknown as { dragMessages: string[] }).dragMessages.filter(
        m => m === 'document.edit'
      )
    )
  ).toEqual([]);
  // Exercise CM's existing drag/drop data path and VS Code-owned inverse.
  const afterRemote = source + '\nremote 😀';
  const dragWord = await point(afterRemote.indexOf('bridge') + 2);
  await new Promise(resolve => setTimeout(resolve, 650));
  await mouse.dblclick(dragWord.x, dragWord.y);
  await expect.poll(async () => (await state()).selected).toBe('bridge');
  const carried = await frame.locator('.cm-content').evaluateHandle(el => {
    const data = new DataTransfer();
    el.dispatchEvent(
      new DragEvent('dragstart', {
        bubbles: true,
        cancelable: true,
        dataTransfer: data,
      })
    );
    return data;
  });
  expect(await carried.evaluate(data => data.getData('text/plain'))).toBe(
    'bridge'
  );
  await frame.locator('.cm-content').evaluate((el, data) => {
    const view = (
      el as HTMLElement & { cmTile: { root: { view: EditorView } } }
    ).cmTile.root.view;
    const rect = view.coordsAtPos(view.state.doc.length)!;
    el.dispatchEvent(
      new DragEvent('drop', {
        bubbles: true,
        cancelable: true,
        dataTransfer: data,
        clientX: rect.left,
        clientY: (rect.top + rect.bottom) / 2,
      })
    );
  }, carried);
  await expect
    .poll(async () => (await state()).source)
    .toBe(afterRemote.replace('bridge', '') + 'bridge');
  await window.page.keyboard.press('ControlOrMeta+Z');
  await expect.poll(async () => (await state()).source).toBe(afterRemote);
  await window.page.keyboard.press('ControlOrMeta+Home');
  await new Promise(resolve => setTimeout(resolve, 650));
  const disposeStart = await point(105);
  await mouse.move(disposeStart.x, disposeStart.y);
  await mouse.down();
  try {
    await window.runCommand('View: Close Editor');
  } finally {
    await mouse.up();
  }
  expect(readFileSync(join(window.workspacePath, 'drag.md'), 'utf8')).toBe(
    afterRemote
  );
});

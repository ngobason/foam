import { expect, test } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { openVSCode } from '../../../test/ui/vscode-window';
import { editorSnapshot } from './test/ui-editor';

test.each(
  process.env.FOAM_INTERACTION_REFERENCE
    ? ['live', 'disabled', 'minimal']
    : ['live']
)(
  'measures left drags, boundary return and outside release: %s',
  async variant => {
    const source =
      'first **bold** river\nsecond bridge\nthird bank\n' +
      'wrapped **bold words** '.repeat(35) +
      '\nlast shore';
    const window = await openVSCode({
      files: { 'left.md': source },
      settings: {
        'workbench.editorAssociations': { '*.md': 'foam.livePreviewEditor' },
        'foam.edit.linkReferenceDefinitions': 'off',
      },
    });
    await window.page.addInitScript(() => {
      (globalThis as any).interactionEditCount = 0;
      Object.defineProperty(globalThis, 'acquireVsCodeApi', {
        configurable: true,
        set(acquire) {
          Object.defineProperty(globalThis, 'acquireVsCodeApi', {
            value: () => {
              const api = acquire();
              return {
                ...api,
                postMessage(message: any) {
                  if (message.method === 'document.edit')
                    (globalThis as any).interactionEditCount++;
                  api.postMessage(message);
                },
              };
            },
          });
        },
      });
    });
    await window.openFile('left.md');
    const frame = await window.webview('.cm-editor');
    const { page } = window;
    const changes = await frame.evaluateHandle(() => {
      const events: unknown[] = [];
      addEventListener('message', e => {
        if (e.data?.method === 'document.changed') events.push(e.data);
      });
      return events;
    });
    {
      if (variant !== 'live')
        await frame.evaluate(
          variant => (globalThis as any).interactionProbe.configure(variant),
          variant
        );
      await frame.evaluate(
        () =>
          new Promise<void>(resolve =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
          )
      );
      await frame.locator('.cm-content').focus();
      await expect
        .poll(() => frame.locator('.cm-line').first().textContent())
        .toContain('first');
      const area = (await frame.locator('.cm-editor').boundingBox())!;
      const line = async (n: number) =>
        (await frame.locator('.cm-line').nth(n).boundingBox())!;
      const third = await line(2);
      const first = await line(0);
      const second = await line(1);
      const start = { x: third.x + 65, y: third.y + third.height / 2 };
      const trace: unknown[] = [];
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      try {
        for (const [place, x, y] of [
          ['padding', third.x + 2, second.y + second.height / 2],
          ['gutter', area.x + 2, first.y + first.height / 2],
          ['sidebar', area.x - 80, second.y + second.height / 2],
          ['sidebar-up', area.x - 80, first.y + first.height / 2],
          ['return', third.x + 2, second.y + second.height / 2],
        ] as const) {
          await page.mouse.move(x, y, { steps: 16 });
          const state = await editorSnapshot(frame);
          trace.push({
            place,
            x,
            y,
            ...state,
            source: undefined,
            painted: await frame.locator('.cm-selectionBackground').count(),
          });
          expect(state.selected).toBe(
            source.slice(
              Math.min(state.anchor, state.head),
              Math.max(state.anchor, state.head)
            )
          );
        }
      } finally {
        await page.mouse.up();
      }
      const selected = await editorSnapshot(frame);
      console.log('BOUNDARY_RESULT', variant, JSON.stringify(trace));
      expect(selected.head).toBe(source.indexOf('second bridge'));
      await page.keyboard.press('ControlOrMeta+C');
      const clipboard = await frame.evaluate(() =>
        navigator.clipboard.readText()
      );
      expect(clipboard.replace(/\r\n/g, '\n')).toBe(selected.selected);
      await window.screenshot(`left-${variant}`);
      console.log(
        'LEFT_TRACE',
        variant,
        JSON.stringify(trace),
        'clipboard',
        JSON.stringify(clipboard)
      );
      await page.keyboard.press('ArrowRight');
      // Release in the sidebar, then return without pressing: no stuck drag.
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(area.x - 80, first.y + first.height / 2, {
        steps: 16,
      });
      await page.mouse.up();
      await page.mouse.move(start.x, start.y, { steps: 16 });
      const released = await editorSnapshot(frame);
      await page.mouse.move(third.x + 30, second.y + second.height / 2, {
        steps: 16,
      });
      expect(await editorSnapshot(frame)).toEqual(released);
      await new Promise(resolve => setTimeout(resolve, 600));
      await page.mouse.click(start.x, start.y);
      expect((await editorSnapshot(frame)).selected).toBe('');
      const wrapped = frame.locator('.cm-line').nth(3);
      const hiddenHeight = (await wrapped.boundingBox())!.height;
      await page.keyboard.press('ControlOrMeta+A');
      const revealedHeight = (await wrapped.boundingBox())!.height;
      console.log('WRAP_GEOMETRY', variant, { hiddenHeight, revealedHeight });
      await page.keyboard.press('ControlOrMeta+End');
      await frame.locator('.cm-content').focus();
      await new Promise(resolve => setTimeout(resolve, 600));
      const wrapBox = (await wrapped.boundingBox())!;
      await page.mouse.move(wrapBox.x + 130, wrapBox.y + 10);
      await page.mouse.down();
      try {
        await page.mouse.move(wrapBox.x + 5, wrapBox.y + 65, { steps: 20 });
      } finally {
        await page.mouse.up();
      }
      await expect
        .poll(() => editorSnapshot(frame).then(s => s.selected.length))
        .toBeGreaterThan(0);
      const wrapSelection = await editorSnapshot(frame);
      expect(wrapSelection.selected.length).toBeGreaterThan(0);
      await page.keyboard.press('ControlOrMeta+C');
      expect(
        (await frame.evaluate(() => navigator.clipboard.readText())).replace(
          /\r\n/g,
          '\n'
        )
      ).toBe(wrapSelection.selected);
    }
    expect(await changes.jsonValue()).toEqual([]);
    expect(
      await frame.evaluate(() => (globalThis as any).interactionEditCount)
    ).toBe(0);
    expect(readFileSync(join(window.workspacePath, 'left.md'), 'utf8')).toBe(
      source
    );
  }
);

test('compares rasterized strong weights with the installed font', async () => {
  const window = await openVSCode({
    files: { 'weight.md': 'before **Bold Việt strong 012345** after\nend' },
    settings: {
      'workbench.editorAssociations': { '*.md': 'foam.livePreviewEditor' },
    },
  });
  await window.openFile('weight.md');
  const frame = await window.webview('.cm-editor');
  const strong = frame.locator('.foam-preview-strong');
  const shots: Buffer[] = [];
  for (const weight of ['700', '750']) {
    await strong.evaluate((el, weight) => {
      (el as HTMLElement).style.fontWeight = weight;
    }, weight);
    await window.page.mouse.move(100, 100);
    shots.push(await strong.screenshot());
    await window.screenshot(`weight-${weight}`);
  }
  console.log(
    'WEIGHT_COMPARISON',
    await strong.evaluate(el => ({
      font: getComputedStyle(el).fontFamily,
      size: getComputedStyle(el).fontSize,
    })),
    'identicalPNG',
    shots[0].equals(shots[1])
  );
});

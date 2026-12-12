import { expect, test } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import type { Frame, Page } from 'playwright-core';
import { openVSCode } from '../../../test/ui/vscode-window';

const source = 'alphabet river\nsecond bridge\nthird bank';

async function point(frame: Frame, line: number, offset: number) {
  const locator = frame.locator('.cm-line').nth(line);
  const box = (await locator.boundingBox())!;
  return locator.evaluate(
    (element, { box, offset }) => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      let remaining = offset;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const length = node.textContent!.length;
        if (remaining > length) {
          remaining -= length;
          continue;
        }
        const range = document.createRange();
        range.setStart(node, remaining);
        range.collapse(true);
        const caret = range.getBoundingClientRect();
        const rect = element.getBoundingClientRect();
        return {
          x: box.x + caret.x - rect.x,
          y: box.y + caret.y - rect.y + caret.height / 2,
        };
      }
      throw new Error('Text offset outside rendered line');
    },
    { box, offset }
  );
}

async function pixels(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number }
) {
  const png = await page.screenshot({
    scale: 'css',
    clip: {
      x: Math.ceil(from.x + 1),
      y: Math.floor(from.y + 7),
      width: Math.max(1, Math.floor(to.x - from.x - 3)),
      height: 2,
    },
  });
  return page.evaluate(async encoded => {
    const image = await createImageBitmap(
      new Blob([Uint8Array.from(atob(encoded), c => c.charCodeAt(0))], {
        type: 'image/png',
      })
    );
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    return Array.from(
      context.getImageData(0, 0, image.width, image.height).data
    );
  }, png.toString('base64'));
}

const changedPixels = (before: number[], after: number[]) => {
  let changed = 0;
  for (let i = 0; i < before.length; i += 4) {
    if (
      Math.abs(before[i] - after[i]) +
        Math.abs(before[i + 1] - after[i + 1]) +
        Math.abs(before[i + 2] - after[i + 2]) >
      12
    )
      changed++;
  }
  return changed / (before.length / 4);
};

test.each([
  ['Default Dark Modern', 'vscode-dark'],
  ['Default Light Modern', 'vscode-light'],
])('paints actual mouse selections in %s', async (theme, cls) => {
  const window = await openVSCode({
    files: { 'selection.md': source },
    settings: {
      'workbench.colorTheme': theme,
      'workbench.editorAssociations': { '*.md': 'foam.livePreviewEditor' },
      'foam.edit.linkReferenceDefinitions': 'off',
    },
  });
  await window.openFile('selection.md');
  const { page } = window;
  const frame = await window.webview('.cm-editor');
  const dragEvents = await frame.evaluateHandle(() => {
    const events: unknown[] = [];
    for (const type of ['mousedown', 'mousemove', 'mouseup', 'selectionchange'])
      document.addEventListener(
        type,
        event => {
          const e = event as MouseEvent;
          queueMicrotask(() =>
            events.push({
              type,
              detail: e.detail,
              buttons: e.buttons,
              prevented: e.defaultPrevented,
              selected: getSelection()?.toString(),
            })
          );
        },
        true
      );
    return events;
  });
  const hostChanges = await frame.evaluateHandle(() => {
    const changes: unknown[] = [];
    addEventListener('message', event => {
      if (event.data?.method === 'document.changed') changes.push(event.data);
    });
    return changes;
  });
  const selected = () => frame.evaluate(() => getSelection()?.toString());
  const drag = async (
    from: { x: number; y: number },
    to: { x: number; y: number }
  ) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    try {
      await page.mouse.move(to.x, to.y, { steps: 12 });
      await page.mouse.move(to.x, to.y + 1);
    } finally {
      await page.mouse.up();
    }
  };
  await expect
    .poll(() =>
      frame
        .locator('body')
        .evaluate((el, cls) => el.classList.contains(cls), cls)
    )
    .toBe(true);
  await frame.locator('.cm-editor').evaluate(
    (el, color) => {
      (el as HTMLElement).style.setProperty(
        '--vscode-editor-lineHighlightBackground',
        color
      );
    },
    cls === 'vscode-dark' ? '#292929' : '#eeeeee'
  );
  const first = await point(frame, 0, 1);
  const last = await point(frame, 0, 5);
  const reset = await point(frame, 2, 0);
  await page.mouse.click(reset.x, reset.y);
  await page.mouse.click(first.x + 8, first.y);
  await frame.locator('.cm-content').focus();
  await expect.poll(selected).toBe('');
  const background = await pixels(page, first, last);
  // Reassert focus after capture. The embedded window may lose it while the
  // workbench takes a screenshot.
  await frame.locator('.cm-content').focus();
  await drag(first, last);
  try {
    await expect.poll(selected).toBe('lpha');
  } finally {
    if ((await selected()) !== 'lpha')
      console.log(
        'SELECTION_FAILURE_EVENTS',
        JSON.stringify(await dragEvents.jsonValue())
      );
  }

  const outsideStart = await point(frame, 0, 9);
  const outsideEnd = await point(frame, 0, 13);
  const painted = await pixels(page, first, last);
  expect(changedPixels(background, painted)).toBeGreaterThan(0.5);
  expect(
    changedPixels(await pixels(page, outsideStart, outsideEnd), painted)
  ).toBeGreaterThan(0.5);
  await window.screenshot(`after-${cls}-single-line`);
  await page.getByRole('treeitem', { name: /^selection.md/ }).click();
  await expect
    .poll(() => frame.locator('.cm-editor.cm-focused').count())
    .toBe(0);
  const inactive = frame.locator('.foam-selected-text');
  await expect.poll(() => inactive.allTextContents()).toEqual(['lpha']);
  expect(
    changedPixels(
      await pixels(page, outsideStart, outsideEnd),
      await pixels(page, first, last)
    )
  ).toBeGreaterThan(0.5);
  await window.screenshot(`after-${cls}-unfocused`);
  await frame.locator('.cm-content').focus();

  const start = await point(frame, 0, 0);
  const wordEnd = await point(frame, 0, 8);
  const lineEnd = await point(frame, 0, 14);
  const lastLine = await point(frame, 2, 5);
  const area = (await frame.locator('.cm-scroller').boundingBox())!;
  const verify = async (
    from: { x: number; y: number },
    to: { x: number; y: number },
    expected: string
  ) => {
    const reset = await point(frame, 1, 0);
    await page.mouse.click(reset.x, reset.y);
    await expect.poll(selected).toBe('');
    await drag(from, to);
    await expect.poll(selected).toBe(expected);
    expect(
      await frame.locator('.cm-selectionBackground').count()
    ).toBeGreaterThan(0);
  };
  await verify(start, wordEnd, 'alphabet');
  await verify(lineEnd, start, 'alphabet river');
  expect(
    await frame.evaluate(() => {
      const range = getSelection()!;
      return [range.anchorOffset, range.focusOffset];
    })
  ).toEqual([14, 0]);
  await verify(wordEnd, lastLine, ' river\nsecond bridge\nthird');
  await verify(
    start,
    { x: area.x + area.width - 24, y: start.y },
    'alphabet river'
  );
  await verify(
    start,
    { x: area.x + area.width - 24, y: area.y + area.height / 2 },
    source
  );

  expect(await hostChanges.jsonValue()).toEqual([]);
  expect(readFileSync(join(window.workspacePath, 'selection.md'), 'utf8')).toBe(
    source
  );
  expect(
    await page
      .getByRole('tab', { name: /^selection.md/ })
      .evaluate(el => el.classList.contains('dirty'))
  ).toBe(false);
});

test('extends and reverses horizontal empty-space drags across short and wrapped lines', async () => {
  const wrapped = 'wrapped words '.repeat(24);
  const source = [
    'alphabet river',
    'second bridge',
    'third bank',
    wrapped,
    'final shore',
  ].join('\n');
  const window = await openVSCode({
    files: { 'horizontal.md': source },
    settings: {
      'workbench.editorAssociations': { '*.md': 'foam.livePreviewEditor' },
      'foam.edit.linkReferenceDefinitions': 'off',
    },
  });
  await window.openFile('horizontal.md');
  const { page } = window;
  const frame = await window.webview('.cm-editor');
  const state = () =>
    frame.locator('.cm-content').evaluate(element => {
      const selection = getSelection()!;
      const offset = (node: Node | null, offset: number) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        range.setEnd(node!, offset);
        // CodeMirror's line divs have no newline text nodes.
        const text = range.cloneContents();
        return (
          (text.textContent?.length ?? 0) +
          Math.max(0, text.querySelectorAll('.cm-line').length - 1)
        );
      };
      return {
        anchor: offset(selection.anchorNode, selection.anchorOffset),
        head: offset(selection.focusNode, selection.focusOffset),
        text: selection.toString(),
      };
    });
  for (const variant of [
    'live',
    ...(process.env.FOAM_SELECTION_REFERENCE ? ['minimal'] : []),
  ]) {
    if (variant === 'minimal') {
      await frame.evaluate(() =>
        (
          globalThis as unknown as {
            selectionProbe: { reference(value: string): void };
          }
        ).selectionProbe.reference('drawn')
      );
    }
    await frame.locator('.cm-content').focus();
    const area = (await frame.locator('.cm-scroller').boundingBox())!;
    const start = await point(frame, 0, 3);
    const second = await point(frame, 1, 0);
    const third = await point(frame, 2, 0);
    const wrappedEnd = await point(frame, 3, wrapped.length);
    const final = await point(frame, 4, 0);
    const right = area.x + area.width - 30;
    const check = async (y: number, head: number, anchor = 3) => {
      await page.mouse.move(right, y, { steps: 12 });
      await expect.poll(state).toEqual({
        anchor,
        head,
        text: source.slice(Math.min(anchor, head), Math.max(anchor, head)),
      });
      const hit = await frame.locator('.cm-content').evaluate(
        (content, relative) => {
          const rect = content.getBoundingClientRect();
          const hit = document.elementFromPoint(
            relative.x + rect.x,
            relative.y + rect.y
          );
          return {
            target: hit?.className,
            width: rect.width,
            pointerEvents: getComputedStyle(content).pointerEvents,
          };
        },
        {
          x: right - (await frame.locator('.cm-content').boundingBox())!.x,
          y: y - (await frame.locator('.cm-content').boundingBox())!.y,
        }
      );
      const actual = await state();
      const probe = await frame.evaluate(() =>
        (
          globalThis as unknown as {
            selectionProbe?: {
              snapshot(): {
                anchor: number;
                head: number;
                text: string;
                edits: number;
              };
            };
          }
        ).selectionProbe?.snapshot()
      );
      if (probe) {
        expect(probe.anchor).toBe(anchor);
        expect(probe.head).toBe(head);
        expect(probe.text).toBe(actual.text);
        expect(probe.edits).toBe(0);
      }
      console.log('HORIZONTAL_SELECTION', variant, { anchor, head, ...hit });
      expect(hit.pointerEvents).toBe('auto');
      expect(hit.target).toContain('cm-line');
    };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    try {
      await check(start.y, 14);
      const textEnd = await point(frame, 0, 14);
      const marker = (await frame
        .locator('.cm-selectionBackground')
        .first()
        .boundingBox())!;
      expect(marker.x + marker.width).toBeLessThan(right - 100);
      expect(Math.abs(marker.x + marker.width - textEnd.x)).toBeLessThan(3);
      await window.screenshot(`horizontal-${variant}-same-line`);
      await check(second.y, 28);
      await check(third.y, 39);
      await check(wrappedEnd.y, source.lastIndexOf('final shore') - 1);
      await check(second.y, 28);
      await check(start.y, 14);
      await page.mouse.move(start.x, start.y, { steps: 12 });
      await expect.poll(() => state().then(s => s.head)).toBe(3);
    } finally {
      await page.mouse.up();
    }
    // Start in the last line and select backwards through right-side space.
    await page.mouse.move(final.x, final.y);
    await page.mouse.down();
    const anchor = source.lastIndexOf('final shore');
    try {
      await check(wrappedEnd.y, anchor - 1, anchor);
      await check(third.y, 39, anchor);
      await check(start.y, 14, anchor);
      await check(third.y, 39, anchor);
    } finally {
      await page.mouse.up();
    }
    const probe = await frame.evaluate(() =>
      (
        globalThis as unknown as {
          selectionProbe?: { snapshot(): { edits: number } };
        }
      ).selectionProbe?.snapshot()
    );
    if (probe) {
      expect(probe.edits).toBe(0);
      console.log('HORIZONTAL_EDIT_RPC_COUNT', variant, probe.edits);
    }
    await window.screenshot(`horizontal-${variant}`);
  }
  expect(
    readFileSync(join(window.workspacePath, 'horizontal.md'), 'utf8')
  ).toBe(source);
  expect(
    await page
      .getByRole('tab', { name: /^horizontal.md/ })
      .evaluate(el => el.classList.contains('dirty'))
  ).toBe(false);
});

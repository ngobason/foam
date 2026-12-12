import { expect, test } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { openVSCode } from '../../../test/ui/vscode-window';
import {
  editorMessages,
  editorPoint,
  editorSnapshot,
  nativeEditorSelection,
  observeEditorMessages,
} from './test/ui-editor';

const settings = {
  'workbench.editorAssociations': { '*.md': 'foam.livePreviewEditor' },
  'foam.edit.linkReferenceDefinitions': 'off',
};
const fixture = readFileSync(
  join(__dirname, 'test/formatting.md'),
  'utf8'
).replace(/\r\n/g, '\n');

test.each([
  'Default Dark Modern',
  'Default Light Modern',
  'Default High Contrast',
  'Default High Contrast Light',
])('renders headings and inline source in %s', async theme => {
  const original = fixture.replace(/\n/g, '\r\n');
  const window = await openVSCode({
    files: { 'format.md': original },
    settings: { ...settings, 'workbench.colorTheme': theme },
  });
  await observeEditorMessages(window.page);
  await window.openFile('format.md');
  const frame = await window.webview('.cm-editor');
  await frame.locator('.cm-content').focus();
  await window.page.keyboard.press('ControlOrMeta+End');
  await window.page.keyboard.press('ControlOrMeta+Home');
  // Move off the heading before inspecting inactive rendering.
  await window.page.keyboard.press('ArrowDown');
  await window.page.keyboard.press('ArrowDown');
  const sizes: number[] = [];
  for (let level = 1; level <= 6; level++) {
    const line = frame.locator(`.foam-preview-h${level}`).first();
    sizes.push(
      await line.evaluate(el => parseFloat(getComputedStyle(el).fontSize))
    );
  }
  expect(sizes.every((size, i) => i === 0 || size < sizes[i - 1])).toBe(true);
  expect(
    await frame
      .locator('.foam-preview-strong')
      .first()
      .evaluate(el => getComputedStyle(el).fontWeight)
  ).toBe('700');
  expect(
    await frame
      .locator('.foam-preview-emphasis')
      .first()
      .evaluate(el => getComputedStyle(el).fontStyle)
  ).toBe('italic');
  expect(
    await frame
      .locator('.foam-preview-strike')
      .first()
      .evaluate(el => getComputedStyle(el).textDecorationLine)
  ).toContain('line-through');
  expect(await frame.locator('.foam-preview-code').first().textContent()).toBe(
    '**literal** ~~literal~~ ==literal=='
  );
  expect(
    await frame.locator('.foam-preview-highlight').count()
  ).toBeGreaterThan(0);
  await window.screenshot(`formatting-${theme}`);
  await window.page.keyboard.press('ControlOrMeta+A');
  await expect
    .poll(() => frame.locator('.cm-selectionBackground').count())
    .toBeGreaterThan(0);
  await window.page.keyboard.press('ControlOrMeta+C');
  expect(
    (await frame.evaluate(() => navigator.clipboard.readText())).replace(
      /\r\n/g,
      '\n'
    )
  ).toBe(fixture);
  await window.screenshot(`selected-formatting-${theme}`);
  // Inline fills sit above drawSelection's layer; their selected glyphs need
  // a visible native selection background even in High Contrast Light.
  const selectedCode = frame.locator('.foam-preview-code').first();
  const selectionFill = await selectedCode.evaluate(
    el => getComputedStyle(el, '::selection').backgroundColor
  );
  expect(selectionFill).not.toBe('rgba(0, 0, 0, 0)');
  expect(selectionFill).not.toBe('transparent');
  await window.page.getByRole('treeitem', { name: /^format.md/ }).click();
  await expect
    .poll(() => frame.locator('.foam-selected-text').count())
    .toBeGreaterThan(0);
  expect(
    await selectedCode.evaluate(el => getComputedStyle(el).backgroundColor)
  ).toBe(
    await frame
      .locator('.foam-selected-text')
      .first()
      .evaluate(el => {
        const sample = document.createElement('span');
        sample.style.backgroundColor =
          'var(--vscode-editor-inactiveSelectionBackground, var(--foam-selection-fallback))';
        el.ownerDocument.body.appendChild(sample);
        const color = getComputedStyle(sample).backgroundColor;
        sample.remove();
        return color;
      })
  );
  await window.screenshot(`unfocused-formatting-${theme}`);
  expect((await editorSnapshot(frame)).source).toBe(fixture);
  expect(readFileSync(join(window.workspacePath, 'format.md'))).toEqual(
    Buffer.from(original)
  );
  expect(
    (await editorMessages(frame)).filter(m =>
      /document\.(edit|undo|redo)/.test(m)
    )
  ).toEqual([]);
});

test('holds heading and nested inline DOM through native wrapped dragging', async () => {
  const source =
    '# **Heading with *nested italic*, ==highlight==, ~~strike~~ and `literal` ' +
    'wrapped words '.repeat(18) +
    '**\n\nsecond line\nthird line\nfinal shore';
  const window = await openVSCode({
    files: { 'drag-format.md': source },
    settings,
  });
  await observeEditorMessages(window.page);
  await window.openFile('drag-format.md');
  const frame = await window.webview('.cm-editor');
  await frame
    .locator('.cm-editor')
    .evaluate(el => ((el as HTMLElement).style.width = '650px'));
  await frame.locator('.cm-content').focus();
  await window.page.keyboard.press('ControlOrMeta+End');
  await new Promise(resolve => setTimeout(resolve, 650));
  const heading = frame.locator('.foam-preview-h1');
  const before = await heading.innerHTML();
  const anchor = source.indexOf('final shore') + 5;
  const start = await editorPoint(frame, anchor);
  const mouse = window.page.mouse;
  await mouse.move(start.x, start.y);
  await mouse.down();
  try {
    for (const head of [
      source.indexOf('second line'),
      130,
      source.indexOf('nested') + 3,
      150,
    ]) {
      const p = await editorPoint(frame, head);
      await mouse.move(p.x, p.y, { steps: 16 });
      await expect
        .poll(() => editorSnapshot(frame).then(s => s.head))
        .toBe(head);
      expect((await editorSnapshot(frame)).anchor).toBe(anchor);
      expect(await nativeEditorSelection(frame)).toEqual({ anchor, head });
      expect(await heading.innerHTML()).toBe(before);
    }
  } finally {
    await mouse.up();
  }
  await expect
    .poll(() => editorSnapshot(frame).then(s => [s.anchor, s.head]))
    .toEqual([anchor, 150]);
  expect(await nativeEditorSelection(frame)).toEqual({ anchor, head: 150 });
  await window.page.keyboard.press('ControlOrMeta+C');
  expect(
    (await frame.evaluate(() => navigator.clipboard.readText())).replace(
      /\r\n/g,
      '\n'
    )
  ).toBe(source.slice(150, anchor));
  expect(
    (await editorMessages(frame)).filter(m =>
      /document\.(edit|undo|redo)/.test(m)
    )
  ).toEqual([]);
  expect((await editorSnapshot(frame)).source).toBe(source);
  expect(
    readFileSync(join(window.workspacePath, 'drag-format.md'), 'utf8')
  ).toBe(source);
});

test('reveals new syntax on clicks and edits delimiters through native history', async () => {
  const source =
    '## Heading\n\n==marked== and `code` and _italic_ and ~~strike~~\nend';
  const window = await openVSCode({
    files: { 'edit-format.md': source.replace(/\n/g, '\r\n') },
    settings,
  });
  await observeEditorMessages(window.page);
  await window.openFile('edit-format.md');
  const frame = await window.webview('.cm-editor');
  const keys = window.page.keyboard;
  for (const cls of ['highlight', 'code', 'emphasis', 'strike']) {
    await frame.locator(`.foam-preview-${cls}`).first().click();
    await expect
      .poll(() => frame.locator('.foam-preview-delimiter').count())
      .toBeGreaterThan(0);
    await keys.press('ControlOrMeta+End');
  }
  await keys.press('ControlOrMeta+Home');
  await keys.press('Delete');
  await expect
    .poll(() => editorSnapshot(frame).then(s => s.source))
    .toBe(source.slice(1));
  await expect.poll(() => frame.locator('.foam-preview-h1').count()).toBe(1);
  await keys.press('ControlOrMeta+Z');
  await expect
    .poll(() => editorSnapshot(frame).then(s => s.source))
    .toBe(source);
  await keys.press('ControlOrMeta+Shift+Z');
  await expect
    .poll(() => editorSnapshot(frame).then(s => s.source))
    .toBe(source.slice(1));
  await window.runCommand('Undo');
  await expect
    .poll(() => editorSnapshot(frame).then(s => s.source))
    .toBe(source);
  await frame.locator('.foam-preview-highlight').click();
  await keys.press('Home');
  await keys.press('Delete');
  const deleted = source.replace('==marked==', '=marked==');
  await expect
    .poll(() => editorSnapshot(frame).then(s => s.source))
    .toBe(deleted);
  await expect
    .poll(() => frame.locator('.foam-preview-highlight').count())
    .toBe(0);
  await keys.press('ControlOrMeta+Z');
  await expect
    .poll(() => editorSnapshot(frame).then(s => s.source))
    .toBe(source);
  await keys.press('ControlOrMeta+S');
  await expect
    .poll(() =>
      readFileSync(join(window.workspacePath, 'edit-format.md'), 'utf8')
    )
    .toBe(source.replace(/\n/g, '\r\n'));
});

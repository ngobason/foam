import { expect, test } from 'vitest';
import { openVSCode } from '../../../test/ui/vscode-window';
import { editorSnapshot } from './test/ui-editor';

test.each([
  'Default Dark Modern',
  'Default Light Modern',
  'Default High Contrast',
  'Default High Contrast Light',
])('revealed delimiters remain readable in %s', async theme => {
  const source = 'a **bold** z\nend';
  const window = await openVSCode({
    files: { 'delimiter.md': source },
    settings: {
      'workbench.colorTheme': theme,
      'workbench.editorAssociations': { '*.md': 'foam.livePreviewEditor' },
      'foam.edit.linkReferenceDefinitions': 'off',
    },
  });
  await window.openFile('delimiter.md');
  const frame = await window.webview('.cm-editor');
  await frame.locator('.cm-content').focus();
  await window.page.keyboard.press('ControlOrMeta+Home');
  await window.page.keyboard.press('ArrowRight');
  await window.page.keyboard.press('ArrowRight');
  const first = frame.locator('.cm-line').first();
  await expect.poll(() => first.textContent()).toBe('a **bold** z');
  const colors = await first.evaluate(line => {
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    let marker: Element | null = null;
    while (walker.nextNode())
      if (walker.currentNode.textContent?.includes('**')) {
        marker = walker.currentNode.parentElement;
        break;
      }
    return {
      delimiter: getComputedStyle(marker!).color,
      content: getComputedStyle(line.querySelector('.foam-preview-strong')!)
        .color,
      editor: getComputedStyle(document.querySelector('.cm-editor')!)
        .backgroundColor,
      foreground: getComputedStyle(document.querySelector('.cm-editor')!).color,
      themeMarker: getComputedStyle(document.body)
        .getPropertyValue('--vscode-editorLink-activeForeground')
        .trim(),
    };
  });
  console.log('DELIMITER_COLORS', theme, colors);
  await window.screenshot(
    `${process.env.FOAM_DELIMITER_BEFORE ? 'before' : 'after'}-${theme}`
  );
  if (!process.env.FOAM_DELIMITER_BEFORE) {
    expect(await first.locator('.foam-preview-delimiter').count()).toBe(2);
    expect(colors.delimiter).not.toBe(colors.editor);
    expect(colors.delimiter).toBe(colors.foreground);
    expect(
      await first
        .locator('.foam-preview-strong')
        .evaluate(el => getComputedStyle(el).fontWeight)
    ).toBe('700');
    await window.page.keyboard.press('ControlOrMeta+A');
    await expect
      .poll(() => frame.locator('.cm-selectionBackground').count())
      .toBeGreaterThan(0);
    await window.screenshot(`selected-${theme}`);
  }
  expect((await editorSnapshot(frame)).source).toBe(source);
});

import { expect, test } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { openVSCode } from '../../../test/ui/vscode-window';

test('opens without source edits, saves typing and receives native editor changes', async () => {
  const original = '---\ntitle: Việt 😀\n---\n# Note\n\n  source **bold**  \n';
  const window = await openVSCode({
    files: { 'foundation.md': original },
    settings: { 'foam.edit.linkReferenceDefinitions': 'off' },
  });
  await window.openFile('foundation.md');
  const reopen = async (editor: string) => {
    await window.runCommand('View: Reopen Editor With...');
    await window.page
      .getByRole('option', { name: new RegExp(editor) })
      .first()
      .click();
  };
  await reopen('Foam Live Preview');
  let frame = await window.webview('.cm-editor');
  const content = frame.locator('.cm-content');
  const text = () =>
    frame
      .locator('.cm-line')
      .allTextContents()
      .then(lines => lines.join('\n'));
  await expect.poll(text).toBe(original);
  // Opening the projection must leave VS Code's document clean.
  expect(
    await window.page
      .getByRole('tab', { name: /^foundation.md/ })
      .getAttribute('aria-label')
  ).not.toContain('unsaved');
  await content.click();
  await window.page.keyboard.press('ControlOrMeta+End');
  await window.page.keyboard.insertText('Live 😀');
  await expect.poll(text).toBe(original + 'Live 😀');
  await window.page.keyboard.press('ControlOrMeta+Z');
  await expect.poll(text).toBe(original);
  await window.page.keyboard.press('ControlOrMeta+Shift+Z');
  await expect.poll(text).toBe(original + 'Live 😀');
  await expect
    .poll(() =>
      content.evaluate(
        element => element.ownerDocument.activeElement === element
      )
    )
    .toBe(true);
  await window.runCommand('Undo');
  await expect.poll(text).toBe(original);
  await window.runCommand('Redo');
  await expect.poll(text).toBe(original + 'Live 😀');
  await content.click();
  await window.page.keyboard.press('ControlOrMeta+S');
  await expect.poll(text).toBe(original + 'Live 😀');
  await reopen('Text Editor');
  await reopen('Foam Live Preview');
  frame = await window.webview('.cm-editor');
  await expect.poll(text).toBe(original + 'Live 😀');
  await window.runCommand('View: Split Editor Right');
  await expect
    .poll(async () => {
      const counts = await Promise.all(
        window.page.frames().map(f =>
          f
            .locator('.cm-editor')
            .count()
            .catch(() => 0)
        )
      );
      return counts.reduce((sum, count) => sum + count, 0);
    })
    .toBe(2);
  await window.page
    .getByRole('tab', { name: /^foundation.md/ })
    .last()
    .click();
  const frames = window.page.frames();
  const panels = [];
  for (const candidate of frames) {
    if (
      await candidate
        .locator('.cm-editor')
        .count()
        .catch(() => 0)
    )
      panels.push(candidate);
  }
  const second = panels.find(candidate => candidate !== frame)!;
  await second.locator('.cm-content').click();
  await window.page.keyboard.press('ControlOrMeta+End');
  await window.page.keyboard.insertText(' second');
  await expect.poll(text).toBe(original + 'Live 😀 second');
  await window.page.keyboard.press('ControlOrMeta+Z');
  await expect.poll(text).toBe(original + 'Live 😀');
  await reopen('Text Editor');
  await window.page.keyboard.press('ControlOrMeta+End');
  await window.page.keyboard.insertText('\nnative');
  await expect.poll(text).toBe(original + 'Live 😀\nnative');
  await window.page.keyboard.press('ControlOrMeta+Z');
  await expect.poll(text).toBe(original + 'Live 😀');
  await window.page.keyboard.press('ControlOrMeta+Shift+Z');
  await expect.poll(text).toBe(original + 'Live 😀\nnative');
  await window.page.keyboard.press('ControlOrMeta+S');
  await window.screenshot('native and live preview');
});

test('preserves clean source on close and follows workbench rename and delete', async () => {
  const original = '---\r\ntitle: Tiếng Việt 😀\r\n---\r\n\ttext  \r\n';
  const window = await openVSCode({
    files: { 'lifecycle.md': original },
    settings: {
      'foam.edit.linkReferenceDefinitions': 'off',
      'explorer.confirmDelete': false,
      'window.dialogStyle': 'custom',
      'workbench.editorAssociations': { '*.md': 'foam.livePreviewEditor' },
    },
  });
  const path = (name: string) => join(window.workspacePath, name);
  const open = async () => {
    await window.openFile('lifecycle.md');
    return window.webview('.cm-editor');
  };
  await open();
  await window.runCommand('View: Close Editor');
  await expect
    .poll(() => window.page.getByRole('tab', { name: /^lifecycle.md/ }).count())
    .toBe(0);
  expect(readFileSync(path('lifecycle.md'), 'utf8')).toBe(original);

  await open();
  await window.page.getByRole('treeitem', { name: /^lifecycle.md/ }).click();
  await window.page.keyboard.press('F2');
  const renameField = window.page.getByRole('textbox', {
    name: /Type file name/i,
  });
  await renameField.fill('renamed.md', { timeout: 5000 });
  await renameField.press('Enter');
  await expect.poll(() => existsSync(path('renamed.md'))).toBe(true);
  expect(existsSync(path('lifecycle.md'))).toBe(false);
  const tab = window.page.getByRole('tab', { name: /^renamed.md/ });
  await tab.click();
  const frame = await window.webview('.cm-editor', { timeout: 8000 });
  const content = frame.locator('.cm-content');
  const dirty = () =>
    tab.evaluate(element => element.classList.contains('dirty'));
  await content.click();
  await window.page.keyboard.press('ControlOrMeta+End');
  await content.dispatchEvent('compositionstart');
  await window.page.keyboard.insertText('Tiếng Việt');
  await expect.poll(() => content.textContent()).toContain('Tiếng Việt');
  expect(await dirty()).toBe(false);
  await content.dispatchEvent('compositionend');
  await expect.poll(dirty).toBe(true);
  await window.page.keyboard.press('ControlOrMeta+S');
  await expect
    .poll(() => readFileSync(path('renamed.md'), 'utf8'))
    .toBe(original + 'Tiếng Việt');
  expect(existsSync(path('lifecycle.md'))).toBe(false);

  await window.page.keyboard.insertText(' discard');
  await expect.poll(dirty).toBe(true);
  await window.runCommand('View: Close Editor');
  await window.page
    .getByRole('button', { name: /Don.t Save/ })
    .click({ timeout: 5000 });
  await expect.poll(() => tab.count()).toBe(0);
  expect(readFileSync(path('renamed.md'), 'utf8')).toBe(
    original + 'Tiếng Việt'
  );
  await window.openFile('renamed.md');
  await window.webview('.cm-editor');
  await window.page.getByRole('treeitem', { name: /^renamed.md/ }).click();
  await window.page.keyboard.press('Delete');
  await expect.poll(() => existsSync(path('renamed.md'))).toBe(false);
  await expect.poll(() => tab.count()).toBe(0);
});

test('groups rapid typing in native history and renders themed selections', async () => {
  const window = await openVSCode({
    files: { 'typing.md': '# **Note**\n' },
    settings: {
      'workbench.editorAssociations': { '*.md': 'foam.livePreviewEditor' },
      'foam.edit.linkReferenceDefinitions': 'off',
    },
  });
  await window.openFile('typing.md');
  const frame = await window.webview('.cm-editor');
  const content = frame.locator('.cm-content');
  const line = frame.locator('.cm-line').last();
  const keys = window.page.keyboard;
  await content.click();
  await keys.press('ControlOrMeta+End');
  await keys.type('word', { delay: 12 });
  await keys.press('ControlOrMeta+Z');
  await expect.poll(async () => (await line.textContent())?.trim()).toBe('');
  await keys.press('ControlOrMeta+Shift+Z');
  await expect.poll(() => line.textContent()).toBe('word');
  await keys.press('ControlOrMeta+End');
  await keys.type('s');
  await keys.press('ControlOrMeta+Z');
  await expect.poll(() => line.textContent()).toBe('word');

  await keys.press('ControlOrMeta+End');
  await keys.press('Backspace');
  await keys.press('Backspace');
  await expect.poll(() => line.textContent()).toBe('wo');
  await keys.press('Home');
  await keys.type('X');
  await keys.press('ControlOrMeta+Z');
  await expect.poll(() => line.textContent()).toBe('wo');
  await keys.press('ControlOrMeta+Z');
  await expect.poll(() => line.textContent()).toBe('word');

  for (const [theme, themeClass] of [
    ['Default Dark Modern', 'vscode-dark'],
    ['Default Light Modern', 'vscode-light'],
  ]) {
    await window.updateSettings({ 'workbench.colorTheme': theme });
    await expect
      .poll(() =>
        frame
          .locator('body')
          .evaluate((body, cls) => body.classList.contains(cls), themeClass)
      )
      .toBe(true);
    await content.click();
    await keys.press('ControlOrMeta+A');
    const colors = () =>
      frame
        .locator('.cm-selectionBackground')
        .first()
        .evaluate(marker => {
          const editor = marker.closest('.cm-editor')!;
          const focused = editor.classList.contains('cm-focused');
          const getColor = (value: string) => {
            const probe = document.createElement('span');
            probe.style.color = value;
            editor.append(probe);
            const result = getComputedStyle(probe).color;
            probe.remove();
            return result;
          };
          const text = editor.querySelector('.foam-selected-text');
          const background = getComputedStyle(marker).backgroundColor;
          const foreground = getComputedStyle(
            text!.querySelector('*') ?? text!
          ).color;
          // Stock theme colors are sRGB. Composite translucent selection over the editor.
          const rgb = (color: string) => color.match(/[\d.]+/g)!.map(Number);
          const editorBackground = rgb(
            getComputedStyle(editor).backgroundColor
          );
          const selection = rgb(background);
          const alpha = selection[3] ?? 1;
          const luminance = (channels: number[]) =>
            channels
              .slice(0, 3)
              .map(channel => channel / 255)
              .map(value =>
                value <= 0.04045
                  ? value / 12.92
                  : ((value + 0.055) / 1.055) ** 2.4
              )
              .reduce(
                (sum, value, index) =>
                  sum + value * [0.2126, 0.7152, 0.0722][index],
                0
              );
          const a = luminance(rgb(foreground));
          const b = luminance(
            editorBackground.map(
              (channel, index) =>
                channel * (1 - alpha) + selection[index] * alpha
            )
          );
          return {
            focused,
            contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
            background,
            themeBackground: getColor(
              focused
                ? 'var(--vscode-editor-selectionBackground)'
                : 'var(--vscode-editor-inactiveSelectionBackground)'
            ),
            foreground,
            themeForeground: getColor(
              focused
                ? 'var(--vscode-editor-selectionForeground, var(--vscode-editor-foreground))'
                : 'var(--vscode-editor-foreground)'
            ),
          };
        });
    const active = await colors();
    expect(active).toMatchObject({
      focused: true,
      background: active.themeBackground,
      foreground: active.themeForeground,
    });
    expect(active.contrast).toBeGreaterThanOrEqual(4.5);
    await window.page.getByRole('treeitem', { name: /^typing.md/ }).click();
    await expect.poll(async () => (await colors()).focused).toBe(false);
    const inactive = await colors();
    expect(inactive).toMatchObject({
      background: inactive.themeBackground,
      foreground: inactive.themeForeground,
    });
    expect(inactive.background).not.toBe(active.background);
    expect(inactive.contrast).toBeGreaterThanOrEqual(4.5);
  }
});

test('observes Foam save hooks, auto-saves and restores accepted dirty text after reload', async () => {
  const original = '# Saved\r\n\r\n[[target]]\r\n';
  const window = await openVSCode({
    files: { 'saved.md': original, 'target.md': '# Target\r\n' },
    settings: {
      'foam.edit.linkReferenceDefinitions': 'withExtensions',
      'files.autoSave': 'off',
    },
  });
  await window.openFile('saved.md');
  await window.runCommand('View: Reopen Editor With...');
  await window.page.getByRole('option', { name: /Foam Live Preview/ }).click();
  let frame = await window.webview('.cm-editor');
  const text = () =>
    frame
      .locator('.cm-line')
      .allTextContents()
      .then(lines => lines.join('\n'));
  const tab = () => window.page.getByRole('tab', { name: /^saved.md/ });
  const dirty = () =>
    tab().evaluate(element => element.classList.contains('dirty'));
  const disk = () =>
    readFileSync(join(window.workspacePath, 'saved.md'), 'utf8');
  await expect.poll(text).toBe(original.replace(/\r\n/g, '\n'));
  await frame.locator('.cm-content').click();
  await window.page.keyboard.press('ControlOrMeta+End');
  await window.page.keyboard.insertText('user 😀  ');
  await window.page.keyboard.press('ControlOrMeta+S');
  await expect.poll(text).toContain('[target]: target.md "Target"');
  await expect.poll(dirty).toBe(false);
  expect(await text()).toContain('user 😀  ');
  await expect.poll(disk).toBe((await text()).replace(/\n/g, '\r\n'));
  await expect
    .poll(() => frame.locator('#status').textContent(), { timeout: 5000 })
    .toBe('');

  await window.updateSettings({
    'files.autoSave': 'afterDelay',
    'files.autoSaveDelay': 500,
  });
  await frame.locator('.cm-content').click();
  await window.page.keyboard.press('ControlOrMeta+Home');
  await window.page.keyboard.insertText('auto ');
  await expect.poll(text).toContain('auto # Saved');
  await expect
    .poll(disk, { timeout: 5000 })
    .toBe((await text()).replace(/\n/g, '\r\n'));
  await window.updateSettings({ 'files.autoSave': 'off' });
  // Reopening verifies the save reached the document and keeps the same source.
  const saved = await text();
  const detached = window.page.waitForEvent('framedetached', {
    predicate: candidate => candidate === frame,
  });
  await window.runCommand('Developer: Reload Webviews');
  await detached;
  frame = await window.webview('.cm-editor');
  await expect.poll(text).toBe(saved);
  await frame.locator('.cm-content').click();
  await window.page.keyboard.press('ControlOrMeta+Home');
  await window.page.keyboard.insertText('dirty ');
  await expect.poll(dirty).toBe(true);
  const pending = await text();
  await window.reload();
  frame = await window.webview('.cm-editor');
  await expect.poll(text).toBe(pending);
  await expect.poll(dirty).toBe(true);
  await expect
    .poll(() => frame.locator('#status').textContent(), { timeout: 5000 })
    .toBe('');
  await frame.locator('.cm-content').click();
  await window.page.keyboard.press('ControlOrMeta+S');
  await expect.poll(dirty).toBe(false);
});

import { expect, test } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { openVSCode } from '../../../test/ui/vscode-window';
import { editorSnapshot } from './test/ui-editor';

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
  const text = () => editorSnapshot(frame).then(state => state.source);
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
  const editMenu = window.page.getByRole('menuitem', {
    name: 'Edit',
    exact: true,
  });
  const chooseHistory = async (name: RegExp) => {
    await content.click();
    await editMenu.click();
    const item = window.page.getByRole('menuitem', { name });
    await item.hover();
    // The workbench briefly suppresses mouse activation after opening a menu.
    await new Promise(resolve => setTimeout(resolve, 150));
    await item.click();
    await item.waitFor({ state: 'hidden' });
  };
  await chooseHistory(/^Undo/);
  await expect.poll(text).toBe(original);
  await chooseHistory(/^Redo/);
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
  await window.page.keyboard.press('ControlOrMeta+Z');
  const lastLine = frame.locator('.cm-line').last();
  await expect.poll(() => lastLine.textContent()).toBe('');
  await window.page.keyboard.press('ControlOrMeta+Shift+Z');
  await expect.poll(() => lastLine.textContent()).toBe('Tiếng Việt');
  await window.page.keyboard.press('ControlOrMeta+S');
  await expect
    .poll(() => readFileSync(path('renamed.md'), 'utf8'))
    .toBe(original + 'Tiếng Việt');
  expect(existsSync(path('lifecycle.md'))).toBe(false);

  await window.page.keyboard.insertText(' discard');
  // This checks closing host-accepted dirty text. Delivery before the host
  // receives an edit has its separately accepted durability limitation.
  await expect.poll(dirty).toBe(true);
  await expect
    .poll(() => editorSnapshot(frame).then(state => state.source))
    .toBe((original + 'Tiếng Việt discard').replace(/\r\n/g, '\n'));
  await window.runCommand('View: Close Editor');
  const discard = window.page.getByRole('button', { name: /Don.t Save/ });
  await discard.click({ timeout: 5000 });
  await expect.poll(() => tab.count()).toBe(0);
  expect(readFileSync(path('renamed.md'), 'utf8')).toBe(
    original + 'Tiếng Việt'
  );
  await window.openFile('renamed.md');
  const reopened = await window.webview('.cm-editor');
  await expect
    .poll(() => editorSnapshot(reopened).then(state => state.source))
    .toBe((original + 'Tiếng Việt').replace(/\r\n/g, '\n'));
  await window.page.getByRole('treeitem', { name: /^renamed.md/ }).click();
  await window.page.keyboard.press('Delete');
  await expect.poll(() => existsSync(path('renamed.md'))).toBe(false);
  await expect.poll(() => tab.count()).toBe(0);
});

test('uses native history for rapid and paused input and renders themed selections', async () => {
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
  let undos = 0;
  while ((await line.textContent()) && undos < 4) {
    const previous = await line.textContent();
    await keys.press('ControlOrMeta+Z');
    await expect.poll(() => line.textContent()).not.toBe(previous);
    undos++;
  }
  await expect.poll(async () => (await line.textContent())?.trim()).toBe('');
  for (let i = 0; i < undos; i++) {
    const previous = await line.textContent();
    await keys.press('ControlOrMeta+Shift+Z');
    await expect.poll(() => line.textContent()).not.toBe(previous);
  }
  await expect.poll(() => line.textContent()).toBe('word');
  await new Promise(resolve => setTimeout(resolve, 550));
  await keys.type('s');
  await keys.press('ControlOrMeta+Z');
  await expect.poll(() => line.textContent()).toBe('word');

  await keys.press('ControlOrMeta+End');
  await keys.press('Backspace');
  await keys.press('Backspace');
  await expect.poll(() => line.textContent()).toBe('wo');
  await keys.press('ControlOrMeta+Z');
  await expect.poll(() => line.textContent()).not.toBe('wo');
  if ((await line.textContent()) === 'wor') {
    await keys.press('ControlOrMeta+Z');
  }
  await expect.poll(() => line.textContent()).toBe('word');
  await keys.press('Home');
  await keys.press('Delete');
  await keys.press('Delete');
  await expect.poll(() => line.textContent()).toBe('rd');
  await keys.press('ControlOrMeta+Z');
  await expect.poll(() => line.textContent()).not.toBe('rd');
  if ((await line.textContent()) === 'ord') {
    await keys.press('ControlOrMeta+Z');
  }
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
          const text = editor.querySelector(
            focused
              ? '.cm-line span'
              : '.foam-selected-text span, .foam-selected-text'
          )!;
          const background = getComputedStyle(marker).backgroundColor;
          const foreground = getComputedStyle(
            text,
            focused ? '::selection' : undefined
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

test('extends a drag into empty space and scrolls through a long note without editing it', async () => {
  const short = '# **Short**\nlast line';
  const long = Array.from({ length: 150 }, (_, i) => `**Line ${i + 1}**`).join(
    '\n'
  );
  const window = await openVSCode({
    files: { 'short.md': short, 'long.md': long },
    settings: {
      'workbench.editorAssociations': { '*.md': 'foam.livePreviewEditor' },
      'foam.edit.linkReferenceDefinitions': 'off',
    },
  });
  const { mouse } = window.page;
  for (const theme of ['Default Dark Modern', 'Default Light Modern']) {
    await window.updateSettings({ 'workbench.colorTheme': theme });
    await window.openFile('short.md');
    const frame = await window.webview('.cm-editor');
    const scroller = frame.locator('.cm-scroller');
    const first = frame.locator('.cm-line').first();
    const start = (await first.boundingBox())!;
    const area = (await scroller.boundingBox())!;
    const selected = () => frame.evaluate(() => getSelection()?.toString());
    await mouse.move(start.x + 16, start.y + start.height / 2);
    await mouse.down();
    try {
      await mouse.move(start.x + 45, start.y + start.height / 2, { steps: 4 });
      await expect
        .poll(async () => (await selected())?.length ?? 0)
        .toBeGreaterThan(0);
      await mouse.move(area.x + area.width - 30, start.y + 80, { steps: 12 });
      await expect.poll(selected).toContain('last line');
    } finally {
      await mouse.up();
    }
    // Selecting highlighted text should reuse the syntax DOM during a drag.
    expect(await frame.locator('.foam-selected-text').count()).toBe(0);
    await window.runCommand('Undo');
    await expect
      .poll(() => frame.locator('.cm-content').textContent())
      .toContain('last line');
    expect(readFileSync(join(window.workspacePath, 'short.md'), 'utf8')).toBe(
      short
    );
    expect(
      await window.page
        .getByRole('tab', { name: /^short.md/ })
        .evaluate(tab => tab.classList.contains('dirty'))
    ).toBe(false);
    await window.runCommand('View: Close Editor');
  }

  await window.openFile('long.md');
  const frame = await window.webview('.cm-editor');
  const scroller = frame.locator('.cm-scroller');
  const start = (await frame.locator('.cm-line').first().boundingBox())!;
  const area = (await scroller.boundingBox())!;
  await mouse.move(start.x + 16, start.y + start.height / 2);
  await mouse.down();
  try {
    await mouse.move(area.x + 100, area.y + area.height + 3, { steps: 60 });
    // Use a separate final move so the last in-frame mouse event reaches the
    // edge even when Chromium coalesces the interpolated events.
    await mouse.move(area.x + 101, area.y + area.height + 3);
    // Chromium can throttle the autoscroll interval in a background test window.
    await expect
      .poll(() => scroller.evaluate(el => el.scrollTop), { timeout: 10000 })
      .toBeGreaterThan(50);
  } finally {
    await mouse.up();
  }
  expect(
    await frame.locator('.cm-selectionBackground').count()
  ).toBeGreaterThan(0);
  await expect
    .poll(() => frame.evaluate(() => getSelection()?.toString()))
    .toContain('**Line 35**');
  expect(
    await window.page
      .getByRole('tab', { name: /^long.md/ })
      .evaluate(tab => tab.classList.contains('dirty'))
  ).toBe(false);
  expect(readFileSync(join(window.workspacePath, 'long.md'), 'utf8')).toBe(
    long
  );
});

test('restores the selection for undo of a replacement, paste and cut', async () => {
  const window = await openVSCode({
    files: { 'selection.md': 'alpha bravo' },
    settings: {
      'workbench.editorAssociations': { '*.md': 'foam.livePreviewEditor' },
      'foam.edit.linkReferenceDefinitions': 'off',
    },
  });
  await window.openFile('selection.md');
  const frame = await window.webview('.cm-editor');
  const content = frame.locator('.cm-content');
  const keys = window.page.keyboard;
  const selected = () => frame.evaluate(() => getSelection()?.toString());
  await content.click();
  await keys.press('End');
  for (let i = 0; i < 5; i++) await keys.press('Shift+ArrowLeft');
  await expect.poll(selected).toBe('bravo');

  await keys.insertText('replacement');
  await keys.press('ControlOrMeta+Z');
  await expect.poll(() => content.textContent()).toBe('alpha bravo');
  await expect.poll(selected).toBe('bravo');
  await keys.press('ControlOrMeta+Shift+Z');
  await expect.poll(() => content.textContent()).toBe('alpha replacement');
  await expect.poll(selected).toBe('');
  expect(await frame.evaluate(() => getSelection()?.focusOffset)).toBe(17);
  await keys.press('ControlOrMeta+Z');
  await expect.poll(selected).toBe('bravo');

  await content.evaluate(element => {
    const data = new DataTransfer();
    data.setData('text/plain', 'pasted');
    element.dispatchEvent(
      new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: data,
      })
    );
  });
  await expect.poll(() => content.textContent()).toBe('alpha pasted');
  await keys.press('ControlOrMeta+Z');
  await expect.poll(selected).toBe('bravo');
  const cut = await content.evaluate(element => {
    const data = new DataTransfer();
    element.dispatchEvent(
      new ClipboardEvent('cut', {
        bubbles: true,
        cancelable: true,
        clipboardData: data,
      })
    );
    return data.getData('text/plain');
  });
  expect(cut).toBe('bravo');
  await expect.poll(() => content.textContent()).toBe('alpha ');
  await keys.press('ControlOrMeta+Z');
  await expect.poll(selected).toBe('bravo');
});

test('observes Foam save hooks, auto-saves and restores dirty text after reload', async () => {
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
  await window.reload();
  frame = await window.webview('.cm-editor');
  await expect.poll(text).toBe('dirty ' + saved);
  await expect.poll(dirty).toBe(true);
  await expect
    .poll(() => frame.locator('#status').textContent(), { timeout: 5000 })
    .toBe('');
  await frame.locator('.cm-content').click();
  await window.page.keyboard.press('ControlOrMeta+S');
  await expect.poll(dirty).toBe(false);
});

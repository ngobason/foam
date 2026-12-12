import { expect, test } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import type { Frame, Locator, Page } from 'playwright-core';
import { openVSCode } from '../../../test/ui/vscode-window';
import { editorSnapshot } from './test/ui-editor';

// Observe the actual API boundary before the Webview acquires it. Production
// bundles need no probe, test mode or alternate editor configuration.
async function observeMessages(page: Page) {
  await page.addInitScript(() => {
    const messages: { method?: string }[] = [];
    Object.defineProperty(globalThis, 'previewMessages', { value: messages });
    Object.defineProperty(globalThis, 'acquireVsCodeApi', {
      configurable: true,
      set(acquire: () => { postMessage(message: unknown): void }) {
        Object.defineProperty(globalThis, 'acquireVsCodeApi', {
          configurable: true,
          value: () => {
            const api = acquire();
            return {
              ...api,
              postMessage(message: { method?: string }) {
                messages.push(message);
                api.postMessage(message);
              },
            };
          },
        });
      },
    });
  });
}

const snapshot = async (frame: Frame) => ({
  ...(await editorSnapshot(frame)),
  ...(await frame.evaluate(() => {
    const messages = (
      globalThis as unknown as { previewMessages: { method?: string }[] }
    ).previewMessages;
    return {
      edits: messages.filter(message => message.method === 'document.edit')
        .length,
      histories: messages.filter(
        message =>
          message.method === 'document.undo' ||
          message.method === 'document.redo'
      ).length,
    };
  })),
});

async function point(line: Locator, offset: number) {
  const box = (await line.boundingBox())!;
  return line.evaluate(
    (element, { offset, box }) => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (offset > node.textContent!.length) {
          offset -= node.textContent!.length;
          continue;
        }
        const range = document.createRange();
        range.setStart(node, offset);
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
    { offset, box }
  );
}

test.each(['Default Dark Modern', 'Default Light Modern'])(
  'reveals strong syntax with keyboard and mouse while preserving source in %s',
  async theme => {
    const original = [
      'before **bold** after',
      '**one** **two**',
      '**a **b** c**',
      '**multi',
      'line**',
      '\\**escaped** and **open',
      'Việt 😀  ',
      '',
    ].join('\r\n');
    const window = await openVSCode({
      files: { 'preview.md': original },
      settings: {
        'workbench.colorTheme': theme,
        'workbench.editorAssociations': { '*.md': 'foam.livePreviewEditor' },
        'foam.edit.linkReferenceDefinitions': 'off',
      },
    });
    await observeMessages(window.page);
    await window.openFile('preview.md');
    const frame = await window.webview('.cm-editor');
    const { page } = window;
    const first = frame.locator('.cm-line').first();
    const text = () => first.textContent();
    const strong = first.locator('.foam-preview-strong');
    await expect.poll(text).toBe('before bold after');
    expect(await strong.evaluate(el => getComputedStyle(el).fontWeight)).toBe(
      '700'
    );
    expect((await snapshot(frame)).source).toBe(
      original.replace(/\r\n/g, '\n')
    );

    await frame.locator('.cm-content').focus();
    await page.keyboard.press('ControlOrMeta+Home');
    for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowRight');
    await expect.poll(text).toBe('before **bold** after');
    for (let offset = 8; offset <= 16; offset++) {
      await page.keyboard.press('ArrowRight');
      expect((await snapshot(frame)).head).toBe(offset);
    }
    await expect.poll(text).toBe('before bold after');
    await page.keyboard.press('ArrowLeft');
    await expect.poll(text).toBe('before **bold** after');
    expect((await snapshot(frame)).head).toBe(15);
    await page.keyboard.press('ControlOrMeta+End');
    await expect.poll(text).toBe('before bold after');

    // Clicking rendered content must reveal its original Markdown.
    await strong.click();
    await expect.poll(text).toBe('before **bold** after');
    const from = await point(first, 11);
    const to = await point(first, 4);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    try {
      await page.mouse.move(to.x, to.y, { steps: 12 });
    } finally {
      await page.mouse.up();
    }
    await expect
      .poll(() => snapshot(frame).then(s => s.selected))
      .toBe('re **bo');
    expect(
      await frame.locator('.cm-selectionBackground').count()
    ).toBeGreaterThan(0);
    await window.screenshot(`strong-${theme}-mouse-selection`);
    await page.keyboard.press('ControlOrMeta+A');
    await expect
      .poll(() => frame.locator('.cm-line').allTextContents())
      .toEqual(original.replace(/\r\n/g, '\n').split('\n'));
    await page.keyboard.press('ControlOrMeta+End');
    await expect.poll(text).toBe('before bold after');

    const state = await snapshot(frame);
    expect(state.edits).toBe(0);
    expect(state.histories).toBe(0);
    expect(state.source).toBe(original.replace(/\r\n/g, '\n'));
    expect(readFileSync(join(window.workspacePath, 'preview.md'))).toEqual(
      Buffer.from(original)
    );
    expect(
      await page
        .getByRole('tab', { name: /^preview.md/ })
        .evaluate(el => el.classList.contains('dirty'))
    ).toBe(false);
    console.log('PREVIEW_NAVIGATION', {
      theme,
      edits: state.edits,
      sourceBytes: Buffer.byteLength(original),
    });
  }
);

test('edits revealed delimiters and preserves exact native Undo/Redo content', async () => {
  const original = 'before **bold** after\r\nViệt 😀\r\n';
  const raw = original.replace(/\r\n/g, '\n');
  const window = await openVSCode({
    files: { 'history.md': original },
    settings: {
      'workbench.editorAssociations': { '*.md': 'foam.livePreviewEditor' },
      'foam.edit.linkReferenceDefinitions': 'off',
    },
  });
  await observeMessages(window.page);
  await window.openFile('history.md');
  const frame = await window.webview('.cm-editor');
  const { page } = window;
  const source = () => snapshot(frame).then(s => s.source);
  const first = frame.locator('.cm-line').first();
  await frame.locator('.cm-content').focus();
  await page.keyboard.press('ControlOrMeta+Home');
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight');
  await expect.poll(() => first.textContent()).toBe('before **bold** after');
  await page.keyboard.press('Backspace');
  await expect.poll(source).toBe(raw.replace('**bold', '*bold'));
  await expect
    .poll(() => first.locator('.foam-preview-strong').count())
    .toBe(0);
  await expect.poll(() => snapshot(frame).then(s => s.edits)).toBe(1);
  await page.keyboard.press('ControlOrMeta+Z');
  await expect.poll(source).toBe(raw);
  await page.keyboard.press('ControlOrMeta+Shift+Z');
  await expect.poll(source).toBe(raw.replace('**bold', '*bold'));
  await window.runCommand('Undo');
  await expect.poll(source).toBe(raw);

  // A presentation refresh and navigation must not add a source edit/history
  // step. Workbench Redo still reapplies the original delimiter deletion.
  await frame.locator('.cm-content').focus();
  await page.keyboard.press('ControlOrMeta+End');
  await expect.poll(() => first.textContent()).toBe('before bold after');
  const edits = (await snapshot(frame)).edits;
  await window.runCommand('Redo');
  await expect.poll(source).toBe(raw.replace('**bold', '*bold'));
  expect((await snapshot(frame)).edits).toBe(edits);
  await window.runCommand('Undo');
  await expect.poll(source).toBe(raw);

  // Synthetic composition protects the final source path; real OS IME stays
  // on the manual acceptance checklist.
  await frame.locator('.cm-content').focus();
  await page.keyboard.press('ControlOrMeta+Home');
  for (let i = 0; i < 11; i++) await page.keyboard.press('ArrowRight');
  await frame
    .locator('.cm-content')
    .dispatchEvent('compositionstart', { data: '' });
  await page.keyboard.insertText('ệ');
  await expect.poll(source).toBe(raw.slice(0, 11) + 'ệ' + raw.slice(11));
  expect((await snapshot(frame)).edits).toBe(edits);
  await frame
    .locator('.cm-content')
    .dispatchEvent('compositionend', { data: 'ệ' });
  await expect.poll(() => snapshot(frame).then(s => s.edits)).toBe(edits + 1);
  await page.keyboard.press('ControlOrMeta+Z');
  await expect.poll(source).toBe(raw);
  await page.keyboard.press('ControlOrMeta+Shift+Z');
  await expect.poll(source).toBe(raw.slice(0, 11) + 'ệ' + raw.slice(11));
  await page.keyboard.press('ControlOrMeta+S');
  await expect
    .poll(() => readFileSync(join(window.workspacePath, 'history.md'), 'utf8'))
    .toBe((raw.slice(0, 11) + 'ệ' + raw.slice(11)).replace(/\n/g, '\r\n'));
});

test('decorates newly visible syntax after a jump beyond the initial parse', async () => {
  const original =
    '**top**\n\n' + 'plain paragraph\n\n'.repeat(5000) + '**tail**\nend';
  const window = await openVSCode({
    files: { 'viewport.md': original },
    settings: {
      'workbench.editorAssociations': { '*.md': 'foam.livePreviewEditor' },
      'foam.edit.linkReferenceDefinitions': 'off',
    },
  });
  await observeMessages(window.page);
  await window.openFile('viewport.md');
  const frame = await window.webview('.cm-editor');
  await frame.locator('.cm-content').focus();
  await expect
    .poll(() => frame.locator('.foam-preview-strong').allTextContents())
    .toEqual(['top']);
  await window.page.keyboard.press('ControlOrMeta+End');
  await expect
    .poll(() => frame.locator('.foam-preview-strong').allTextContents(), {
      timeout: 10000,
    })
    .toEqual(['tail']);
  await expect
    .poll(() => frame.locator('.cm-line').allTextContents())
    .not.toContain('**tail**');
  await frame.locator('.foam-preview-strong').click();
  await expect
    .poll(() => frame.locator('.cm-line').allTextContents())
    .toContain('**tail**');
  await window.page.keyboard.press('ControlOrMeta+Home');
  await expect
    .poll(() => frame.locator('.foam-preview-strong').allTextContents())
    .toEqual(['top']);
  const state = await snapshot(frame);
  expect(state.source).toBe(original);
  expect(state.edits).toBe(0);
  expect(readFileSync(join(window.workspacePath, 'viewport.md'))).toEqual(
    Buffer.from(original)
  );
  console.log('PREVIEW_VIEWPORT', {
    sourceBytes: Buffer.byteLength(original),
    edits: state.edits,
  });
});

import { expect, test } from 'vitest';
import type { EditorView } from '@codemirror/view';
import { readFileSync } from 'fs';
import { join } from 'path';
import { openVSCode } from '../../../test/ui/vscode-window';
import { editorSnapshot } from './test/ui-editor';

test('native editor distinguishes left and right space below the final line', async () => {
  const window = await openVSCode({
    files: { 'native-end.md': 'first river\nsecond bridge\nfinal shore' },
    settings: { 'foam.edit.linkReferenceDefinitions': 'off' },
  });
  await window.openFile('native-end.md');
  const lines = window.page.locator('.monaco-editor .view-lines .view-line');
  await expect.poll(() => lines.count()).toBe(3);
  const first = (await lines.first().boundingBox())!,
    last = (await lines.last().boundingBox())!;
  const editor = (await window.page
    .locator('.monaco-editor')
    .first()
    .boundingBox())!;
  await window.page.mouse.move(first.x + 25, first.y + 8);
  await window.page.mouse.down();
  try {
    await window.page.mouse.move(editor.x - 80, last.y + last.height + 35, {
      steps: 20,
    });
    const position = () =>
      window.page
        .locator('.statusbar-item')
        .allTextContents()
        .then(values => values.find(value => /Ln \d+, Col/.test(value)));
    console.log('NATIVE_EOF_OUTSIDE', await position());
    await expect.poll(position).toContain('Ln 3, Col 1');
    await window.page.mouse.move(
      editor.x + editor.width - 30,
      last.y + last.height + 35,
      { steps: 20 }
    );
    await expect.poll(position).toContain('Ln 3, Col 12');
  } finally {
    await window.page.mouse.up();
  }
});

test.each([false, true])(
  'forward selection reaches final visual line and EOF, wrapped=%s',
  async wrapped => {
    const last = wrapped
      ? 'final shore words '.repeat(18) + 'END'
      : 'final shore';
    const base = 'first river\nsecond bridge\n' + last;
    const window = await openVSCode({
      files: { 'end.md': base, 'newline.md': base + '\n' },
      settings: {
        'workbench.editorAssociations': { '*.md': 'foam.livePreviewEditor' },
        'foam.edit.linkReferenceDefinitions': 'off',
      },
    });
    await window.page.addInitScript(() => {
      Object.assign(globalThis, { endEditCount: 0 });
      Object.defineProperty(globalThis, 'acquireVsCodeApi', {
        configurable: true,
        set(acquire) {
          Object.defineProperty(globalThis, 'acquireVsCodeApi', {
            value: () => {
              const api = acquire();
              return {
                ...api,
                postMessage(message: { method?: string }) {
                  if (message.method === 'document.edit')
                    (globalThis as unknown as { endEditCount: number })
                      .endEditCount++;
                  api.postMessage(message);
                },
              };
            },
          });
        },
      });
    });
    for (const newline of [false, true]) {
      const name = newline ? 'newline.md' : 'end.md';
      const source = base + (newline ? '\n' : '');
      await window.openFile(name);
      const frame = await window.webview('.cm-editor');
      await frame.locator('.cm-editor').evaluate(el => {
        (el as HTMLElement).style.width = '600px';
      });
      const point = async (pos: number) => {
        const rect = await frame.locator('.cm-content').evaluate((el, pos) => {
          const view = (
            el as HTMLElement & { cmTile: { root: { view: EditorView } } }
          ).cmTile.root.view;
          const r = view.coordsAtPos(pos)!;
          return { x: r.left, y: (r.top + r.bottom) / 2 };
        }, pos);
        const host = (await (await frame.frameElement()).boundingBox())!;
        return { x: host.x + rect.x, y: host.y + rect.y };
      };
      const state = async () => ({
        ...(await editorSnapshot(frame)),
        ...(await frame.locator('.cm-content').evaluate(el => {
          const view = (
            el as HTMLElement & { cmTile: { root: { view: EditorView } } }
          ).cmTile.root.view;
          const s = getSelection()!;
          return {
            domAnchor:
              s.anchorNode && el.contains(s.anchorNode)
                ? view.posAtDOM(s.anchorNode, s.anchorOffset)
                : null,
            domHead:
              s.focusNode && el.contains(s.focusNode)
                ? view.posAtDOM(s.focusNode, s.focusOffset)
                : null,
            nativeText: s.toString(),
            focusNode: s.focusNode?.nodeName,
            focusOffset: s.focusOffset,
            bounds: el.getBoundingClientRect().toJSON(),
            rects: document.querySelectorAll('.cm-selectionBackground').length,
          };
        })),
      });
      await new Promise(resolve => setTimeout(resolve, 650));
      const start = await point(3),
        final = await point(base.length),
        eof = await point(source.length);
      const area = (await frame.locator('.cm-editor').boundingBox())!;
      const finalVisualStart = await frame
        .locator('.cm-content')
        .evaluate((el, end) => {
          const view = (
            el as HTMLElement & { cmTile: { root: { view: EditorView } } }
          ).cmTile.root.view;
          const rect = view.coordsAtPos(end)!;
          return view.posAtCoords({
            x: el.getBoundingClientRect().left - 2,
            y: (rect.top + rect.bottom) / 2,
          });
        }, base.length);
      const right = area.x + area.width - 20;
      const mouse = window.page.mouse;
      await mouse.move(start.x, start.y);
      await mouse.down();
      try {
        for (const [label, x, y, head] of [
          ['beside-final-right', right, final.y, base.length],
          ['below-final-right', right, eof.y + 35, source.length],
          [
            'final-left',
            area.x + 18,
            final.y,
            wrapped ? finalVisualStart : base.indexOf(last),
          ],
          ['return-final-right', right, final.y, base.length],
          [
            'below-final-left',
            area.x + 18,
            eof.y + 35,
            newline
              ? source.length
              : wrapped
              ? finalVisualStart
              : base.indexOf(last),
          ],
          ['contract', right, start.y, 11],
          ['expand-EOF', right, eof.y + 35, source.length],
        ] as const) {
          await mouse.move(x, y, { steps: 16 });
          await new Promise(resolve => setTimeout(resolve, 100));
          const host = (await (await frame.frameElement()).boundingBox())!;
          const hit = await frame.locator('.cm-content').evaluate(
            (el, p) => {
              const view = (
                el as HTMLElement & { cmTile: { root: { view: EditorView } } }
              ).cmTile.root.view;
              return {
                target: document.elementFromPoint(p.x, p.y)?.className,
                cmHit: view.posAtCoords(p),
              };
            },
            { x: x - host.x, y: y - host.y }
          );
          console.log('END_SELECTION', {
            wrapped,
            newline,
            label,
            x,
            y,
            expected: head,
            length: source.length,
            final,
            eof,
            hit,
            ...(await state()),
          });
          if (head !== undefined)
            await expect.poll(async () => (await state()).head).toBe(head);
          const s = await state();
          expect(s.anchor).toBe(3);
          expect(s.domAnchor).toBe(3);
          expect(s.domHead).toBe(s.head);
        }
        // CDP's known cross-frame delivery limitation is recorded separately;
        // these samples must not be counted as physical continuous-selection proof.
        for (const y of [final.y, eof.y + 35, start.y, eof.y + 35]) {
          await mouse.move(area.x - 80, y, { steps: 12 });
          const s = await state();
          console.log('EOF_OUTSIDE_CDP', {
            wrapped,
            newline,
            x: area.x - 80,
            y,
            ...s,
          });
          expect(s.domAnchor).toBe(s.anchor);
          expect(s.domHead).toBe(s.head);
        }
        await mouse.move(right, eof.y + 35, { steps: 12 });
        await expect.poll(async () => (await state()).head).toBe(source.length);
      } finally {
        await mouse.up();
      }
      expect(await frame.locator('.foam-native-drag').count()).toBe(0);
      expect(
        await frame
          .locator('.cm-gutters')
          .evaluate(el => getComputedStyle(el).pointerEvents)
      ).toBe('auto');
      expect((await state()).rects).toBeGreaterThan(0);
      await window.page.keyboard.press('ControlOrMeta+C');
      await expect
        .poll(() => frame.evaluate(() => navigator.clipboard.readText()))
        .toBe(source.slice(3));
      expect((await state()).source).toBe(source);
      expect(readFileSync(join(window.workspacePath, name), 'utf8')).toBe(
        source
      );
      expect(
        await frame.evaluate(
          () => (globalThis as unknown as { endEditCount: number }).endEditCount
        )
      ).toBe(0);
      await window.runCommand('View: Close Editor');
    }
  }
);

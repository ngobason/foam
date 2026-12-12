import type { EditorView } from '@codemirror/view';
import type { Frame, Page } from 'playwright-core';

/** Read source separately from decorated DOM; never change editor state. */
export const editorSnapshot = (frame: Frame) =>
  frame.locator('.cm-content').evaluate(element => {
    // Installed CM 6.44 exposes its view through the content DOM tile.
    const view = (
      element as HTMLElement & { cmTile: { root: { view: EditorView } } }
    ).cmTile.root.view;
    const selection = view.state.selection.main;
    return {
      source: view.state.doc.toString(),
      anchor: selection.anchor,
      head: selection.head,
      selected: view.state.sliceDoc(selection.from, selection.to),
    };
  });

export async function editorPoint(frame: Frame, pos: number) {
  const point = await frame.locator('.cm-content').evaluate((element, pos) => {
    const view = (
      element as HTMLElement & { cmTile: { root: { view: EditorView } } }
    ).cmTile.root.view;
    const rect = view.coordsAtPos(pos)!;
    return { x: rect.left, y: (rect.top + rect.bottom) / 2 };
  }, pos);
  const box = (await (await frame.frameElement()).boundingBox())!;
  return { x: box.x + point.x, y: box.y + point.y };
}

export const nativeEditorSelection = (frame: Frame) =>
  frame.locator('.cm-content').evaluate(element => {
    const view = (
      element as HTMLElement & { cmTile: { root: { view: EditorView } } }
    ).cmTile.root.view;
    const selection = document.getSelection()!;
    return {
      anchor: view.posAtDOM(selection.anchorNode!, selection.anchorOffset),
      head: view.posAtDOM(selection.focusNode!, selection.focusOffset),
    };
  });

/** Observe the API boundary before acquisition; never instrument production. */
export async function observeEditorMessages(page: Page) {
  await page.addInitScript(() => {
    const messages: string[] = [];
    Object.assign(globalThis, { editorMessages: messages });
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
}

export const editorMessages = (frame: Frame) =>
  frame.evaluate(
    () => (globalThis as unknown as { editorMessages: string[] }).editorMessages
  );

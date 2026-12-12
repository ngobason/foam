import type { EditorView } from '@codemirror/view';
import type { Frame } from 'playwright-core';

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

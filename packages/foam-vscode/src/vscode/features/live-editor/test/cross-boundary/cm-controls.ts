import { EditorState } from '@codemirror/state';
import {
  EditorView,
  ViewPlugin,
  drawSelection,
  keymap,
  type ViewUpdate,
} from '@codemirror/view';
import { defaultKeymap } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { InlinePreview, livePreview } from '../../webview/preview';

const short = 'first **bold** river\nsecond bridge\nthird bank\nfourth shore';
const long =
  'first **bold words with Vietnamese Tiếng Việt 😀 and enough words to wrap across several visual lines in this fixture** river\nsecond bridge\nthird bank\nfourth shore';
const element = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const mode = element<HTMLSelectElement>('mode');
const preview = element<HTMLInputElement>('preview');
const wrapped = element<HTMLInputElement>('wrapped');
const cancel = element<HTMLInputElement>('cancel');
const stable = element<HTMLInputElement>('stable');
let dragging = false;
const stablePreview = ViewPlugin.define(
  current => {
    const engine = new InlinePreview();
    engine.update(current.state, current.visibleRanges);
    return {
      decorations: engine.decorations,
      update(update: ViewUpdate) {
        if (update.docChanged) dragging = false;
        if (dragging || update.view.compositionStarted) {
          this.decorations = this.decorations.map(update.changes);
          return;
        }
        engine.update(update.state, update.view.visibleRanges);
        this.decorations = engine.decorations;
      },
    };
  },
  { decorations: plugin => plugin.decorations }
);
const mount = element<HTMLDivElement>('mount');
const events: Record<string, unknown>[] = [];
let view: EditorView | undefined;
let source = short;
let documentChanges = 0;
let selectionUpdates = 0;
let lastSample = '';
const api = (
  window as Window & {
    acquireVsCodeApi?: () => { postMessage: (message: unknown) => void };
  }
).acquireVsCodeApi?.();

// Experimental, ordinary primary-button gestures only. Public ViewPlugin/DOM
// APIs bypass CM's mousedown handler without canceling the browser's default.
// CM's existing DOMObserver alone imports native selection into editor state.
const nativeDrag = ViewPlugin.define(current => {
  const onDown = (event: MouseEvent) => {
    if (
      event.button !== 0 ||
      event.buttons !== 1 ||
      event.detail !== 1 ||
      event.shiftKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      current.compositionStarted ||
      !current.contentDOM.contains(event.target as Node)
    )
      return;
    const pos = current.posAtCoords({ x: event.clientX, y: event.clientY });
    const range = current.state.selection.main;
    // Keep CM's existing selected-text drag/drop path.
    if (pos === null || (!range.empty && pos >= range.from && pos <= range.to))
      return;
    event.stopPropagation();
    dragging = stable.checked && preview.checked;
    if (cancel.checked) event.preventDefault();
    record('delegated-mousedown', event);
  };
  current.dom.addEventListener('mousedown', onDown, true);
  return {
    destroy() {
      dragging = false;
      current.dom.removeEventListener('mousedown', onDown, true);
    },
  };
});

function domOffset(node: Node | null, offset: number): number | null {
  const content = view?.contentDOM ?? document.getElementById('native');
  if (!node || !content?.contains(node)) return null;
  if (view) return view.posAtDOM(node, offset);
  const range = document.createRange();
  range.selectNodeContents(content);
  range.setEnd(node, offset);
  return range.toString().length;
}

function snapshot() {
  const selection = document.getSelection();
  const range = view?.state.selection.main;
  const anchor = selection
    ? domOffset(selection.anchorNode, selection.anchorOffset)
    : null;
  const head = selection
    ? domOffset(selection.focusNode, selection.focusOffset)
    : null;
  return {
    mode: mode.value,
    preview: preview.checked,
    wrapped: wrapped.checked,
    cancel: cancel.checked,
    dom: { anchor, head, selected: selection?.toString() },
    cm: range
      ? {
          anchor: range.anchor,
          head: range.head,
          selected: view!.state.sliceDoc(range.from, range.to),
        }
      : null,
    source:
      view?.state.doc.toString() ??
      document.getElementById('native')?.textContent,
    exact:
      (view?.state.doc.toString() ??
        document.getElementById('native')?.textContent) === source,
    documentChanges,
    selectionUpdates,
    dragging,
    stable: stable.checked,
    shownDelimiters:
      view?.dom.querySelectorAll('.foam-preview-delimiter').length ?? 0,
  };
}

function record(type: string, event?: Event) {
  if (events.length >= 6000) return;
  const pointer = event as PointerEvent | undefined;
  events.push({
    type,
    at: performance.now(),
    x: pointer?.clientX,
    y: pointer?.clientY,
    buttons: pointer?.buttons,
    detail: pointer?.detail,
    trusted: event?.isTrusted,
    prevented: event?.defaultPrevented,
    clipboard:
      event?.type === 'copy'
        ? (event as ClipboardEvent).clipboardData?.getData('text/plain')
        : undefined,
    ...snapshot(),
  });
}

function configure(
  value = mode.value,
  decorations = preview.checked,
  wrap = wrapped.checked
) {
  view?.destroy();
  dragging = false;
  view = undefined;
  mount.replaceChildren();
  document.getSelection()?.removeAllRanges();
  mode.value = value;
  preview.checked = decorations;
  wrapped.checked = wrap;
  source = wrap ? long : short;
  events.length = documentChanges = selectionUpdates = 0;
  lastSample = '';
  if (value === 'native') {
    const native = document.createElement('pre');
    native.id = 'native';
    native.contentEditable = 'true';
    native.textContent = source;
    native.addEventListener('mousedown', event => {
      if (cancel.checked) event.preventDefault();
    });
    mount.append(native);
  } else {
    view = new EditorView({
      parent: mount,
      state: EditorState.create({
        doc: source,
        extensions: [
          EditorView.lineWrapping,
          keymap.of(defaultKeymap),
          ...(value.endsWith('no-draw') ? [] : [drawSelection()]),
          ...(value.startsWith('delegate') ? [nativeDrag] : []),
          ...(decorations
            ? [markdown(), stable.checked ? stablePreview : livePreview]
            : []),
          EditorView.updateListener.of(update => {
            if (update.docChanged) documentChanges++;
            if (update.selectionSet) selectionUpdates++;
            if (update.docChanged || update.selectionSet) record('cm-update');
          }),
        ],
      }),
    });
  }
}

function endGesture(reason: string) {
  if (!dragging) return;
  dragging = false;
  view?.dispatch({});
  record('gesture-end:' + reason);
}
document.addEventListener('mouseup', () => endGesture('mouseup'));
document.addEventListener('pointerup', () => endGesture('pointerup'));
document.addEventListener('pointercancel', () => endGesture('cancel'));
document.addEventListener('mousemove', event => {
  if (event.buttons === 0) endGesture('re-entry');
});
document.addEventListener('compositionstart', () => endGesture('composition'));
window.addEventListener('blur', () => endGesture('blur'));
for (const type of [
  'pointerdown',
  'pointermove',
  'mousedown',
  'mousemove',
  'pointerup',
  'mouseup',
  'pointercancel',
  'gotpointercapture',
  'lostpointercapture',
  'selectionchange',
  'copy',
  'dragstart',
  'drop',
  'compositionstart',
  'compositionend',
]) {
  document.addEventListener(type, event => {
    record(type, event);
    if (type === 'selectionchange')
      queueMicrotask(() => record('selection-settled'));
  });
}
// Observe native evolution even if no outside mousemove or selectionchange is
// delivered. This timer only reads; it never dispatches or writes selection.
setInterval(() => {
  const state = snapshot();
  const signature = JSON.stringify(state);
  if (signature !== lastSample) {
    lastSample = signature;
    record('sample');
  }
  const counts = events.reduce<Record<string, number>>((all, event) => {
    const type = String(event.type);
    all[type] = (all[type] ?? 0) + 1;
    return all;
  }, {});
  element('status').textContent = JSON.stringify(
    { ...state, events: counts },
    null,
    2
  );
}, 100);
mode.onchange =
  preview.onchange =
  wrapped.onchange =
  stable.onchange =
    () => configure();
element('reset').onclick = () => {
  events.length = documentChanges = selectionUpdates = 0;
  lastSample = '';
};
element('export').onclick = () =>
  api?.postMessage({
    trace: JSON.stringify(
      { ua: navigator.userAgent, state: snapshot(), events },
      null,
      2
    ),
  });
Object.assign(window, {
  cmProbe: {
    events,
    snapshot,
    configure,
    point(pos: number) {
      if (!view) throw new Error('Choose a CodeMirror mode');
      const rect = view.coordsAtPos(pos);
      if (!rect) throw new Error('Position is outside the viewport');
      return { x: rect.left, y: (rect.top + rect.bottom) / 2 };
    },
    hit(point: { x: number; y: number }) {
      return view?.posAtCoords(point);
    },
  },
});
configure();

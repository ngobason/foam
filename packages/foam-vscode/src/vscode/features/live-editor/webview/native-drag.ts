import { EditorSelection } from '@codemirror/state';
import { EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';

/** Native selection is input; CM remains the selection/document state owner. */
class NativeDrag {
  active = false;
  private disposed = false;
  private pointerType = '';
  private readonly document: Document;
  private readonly window: Window;

  constructor(private readonly view: EditorView) {
    this.document = view.contentDOM.ownerDocument;
    this.window = this.document.defaultView!;
    view.dom.addEventListener('mousedown', this.start, true);
    view.dom.addEventListener('focusout', this.focusOut);
    for (const type of [
      'pointerup',
      'mouseup',
      'pointercancel',
      'mousemove',
      'pointermove',
      'keydown',
      'compositionstart',
    ])
      this.document.addEventListener(type, this.end, true);
    view.dom.addEventListener('pointerdown', this.pointerDown, true);
    this.window.addEventListener('blur', this.finish);
  }

  private pointerDown = (event: PointerEvent) => {
    this.pointerType = event.pointerType;
  };

  private start = (event: MouseEvent) => {
    const view = this.view;
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.buttons !== 1 ||
      event.detail !== 1 ||
      event.shiftKey ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      (this.pointerType && this.pointerType !== 'mouse') ||
      view.compositionStarted ||
      !view.state.facet(EditorView.editable) ||
      view.state.readOnly ||
      view.state.selection.ranges.length !== 1
    )
      return;
    const target = event.target as HTMLElement;
    if (
      !view.contentDOM.contains(target) ||
      !target.closest('.cm-line') ||
      target.closest('[contenteditable="false"]')
    )
      return;
    const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
    const selection = view.state.selection.main;
    if (
      pos === null ||
      (!selection.empty && pos >= selection.from && pos <= selection.to)
    )
      return;
    this.active = true;
    // Keep the nonselectable gutter out of native selection hit testing.
    view.dom.classList.add('foam-native-drag');
    // CM 6.44's content mousedown handler would cancel browser selection.
    // Stop only this eligible event before that handler; retain its default.
    event.stopPropagation();
  };

  private end = (event: Event) => {
    if (
      /^(mouse|pointer)(move|up)$/.test(event.type) &&
      (event as MouseEvent).buttons & 1
    )
      return;
    this.finish();
  };

  private focusOut = (event: FocusEvent) => {
    if (
      !event.relatedTarget ||
      !this.view.dom.contains(event.relatedTarget as Node)
    )
      this.finish();
  };

  private finish = () => {
    if (!this.active) return;
    this.active = false;
    this.view.dom.classList.remove('foam-native-drag');
    const doc = this.view.state.doc;
    // Let the event and CM's DOM observer settle before changing decorations.
    // A newer gesture, disposal or text update invalidates this refresh.
    queueMicrotask(() => {
      if (this.disposed || this.active || this.view.state.doc !== doc) return;
      const view = this.view;
      const dom = this.document.getSelection();
      let selection: EditorSelection | undefined;
      if (
        view.hasFocus &&
        dom?.anchorNode &&
        dom.focusNode &&
        view.contentDOM.contains(dom.anchorNode) &&
        view.contentDOM.contains(dom.focusNode)
      ) {
        selection = EditorSelection.single(
          view.posAtDOM(dom.anchorNode, dom.anchorOffset),
          view.posAtDOM(dom.focusNode, dom.focusOffset)
        );
      }
      view.dispatch({ selection });
    });
  };

  update(update: ViewUpdate): void {
    // Never defer text, remote changes, or native history to stabilize layout.
    if (update.docChanged) {
      this.active = false;
      this.view.dom.classList.remove('foam-native-drag');
    }
  }

  destroy(): void {
    this.disposed = true;
    this.active = false;
    this.view.dom.classList.remove('foam-native-drag');
    this.view.dom.removeEventListener('mousedown', this.start, true);
    this.view.dom.removeEventListener('focusout', this.focusOut);
    this.view.dom.removeEventListener('pointerdown', this.pointerDown, true);
    for (const type of [
      'pointerup',
      'mouseup',
      'pointercancel',
      'mousemove',
      'pointermove',
      'keydown',
      'compositionstart',
    ])
      this.document.removeEventListener(type, this.end, true);
    this.window.removeEventListener('blur', this.finish);
  }
}

export const nativeDrag = ViewPlugin.fromClass(NativeDrag);

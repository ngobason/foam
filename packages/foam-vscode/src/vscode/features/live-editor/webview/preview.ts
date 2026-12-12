import { syntaxTree } from '@codemirror/language';
import { nativeDrag } from './native-drag';
import { StateEffect, type EditorState } from '@codemirror/state';
import {
  Decoration,
  ViewPlugin,
  type DecorationSet,
  type EditorView,
  type ViewUpdate,
} from '@codemirror/view';
import {
  isSyntaxActive,
  previewSyntax,
  type PreviewSyntax,
  type SourceRange,
} from './preview-syntax';

const hideDelimiter = Decoration.replace({});
const showDelimiter = Decoration.mark({ class: 'foam-preview-delimiter' });
const refreshPreview = StateEffect.define<null>();

/** Visible syntax is cached independently of cursor/selection activity. */
export class InlinePreview {
  decorations: DecorationSet = Decoration.none;
  private tree: ReturnType<typeof syntaxTree> | undefined;
  private doc: EditorState['doc'] | undefined;
  private visibleRanges: readonly SourceRange[] = [];
  private syntax: PreviewSyntax[] = [];
  private active: boolean[] = [];

  update(state: EditorState, visibleRanges: readonly SourceRange[]): void {
    const tree = syntaxTree(state);
    const changed =
      this.tree !== tree ||
      this.doc !== state.doc ||
      this.visibleRanges.length !== visibleRanges.length ||
      visibleRanges.some(
        (range, i) =>
          range.from !== this.visibleRanges[i].from ||
          range.to !== this.visibleRanges[i].to
      );
    if (changed) {
      this.tree = tree;
      this.doc = state.doc;
      this.visibleRanges = visibleRanges;
      this.syntax = previewSyntax(state, visibleRanges);
    }
    const active = this.syntax.map(syntax =>
      isSyntaxActive(syntax, state.selection)
    );
    if (!changed && active.every((value, i) => value === this.active[i]))
      return;
    this.active = active;
    this.decorations = Decoration.set(
      this.syntax.flatMap((syntax, i) => {
        const decorations = syntax.delimiters.map(range =>
          (active[i] ? showDelimiter : hideDelimiter).range(
            range.from,
            range.to
          )
        );
        if (syntax.content.from < syntax.content.to)
          decorations.push(
            Decoration.mark({ class: syntax.className }).range(
              syntax.content.from,
              syntax.content.to
            )
          );
        if (syntax.lineClassName) {
          const last = state.doc.lineAt(syntax.content.to).number;
          for (let n = state.doc.lineAt(syntax.from).number; n <= last; n++)
            decorations.push(
              Decoration.line({ class: syntax.lineClassName }).range(
                state.doc.line(n).from
              )
            );
        }
        return decorations;
      }),
      true
    );
  }
}

class PreviewPlugin {
  decorations: DecorationSet;
  private readonly preview = new InlinePreview();
  private refreshFrame: number | undefined;

  constructor(view: EditorView) {
    this.preview.update(view.state, view.visibleRanges);
    this.decorations = this.preview.decorations;
  }

  update(update: ViewUpdate): void {
    // Keep the composing DOM stable, including background-parser updates.
    // The end observer schedules a presentation-only refresh after the event.
    if (
      update.view.compositionStarted ||
      (!update.docChanged && update.view.plugin(nativeDrag)?.active)
    ) {
      this.decorations = this.decorations.map(update.changes);
      return;
    }
    this.preview.update(update.state, update.view.visibleRanges);
    this.decorations = this.preview.decorations;
  }

  compositionEnded(_event: CompositionEvent, view: EditorView): void {
    cancelAnimationFrame(this.refreshFrame ?? 0);
    this.refreshFrame = requestAnimationFrame(() => {
      this.refreshFrame = undefined;
      view.dispatch({ effects: refreshPreview.of(null) });
    });
  }

  destroy(): void {
    cancelAnimationFrame(this.refreshFrame ?? 0);
  }
}

export const livePreview = ViewPlugin.fromClass(PreviewPlugin, {
  decorations: plugin => plugin.decorations,
  eventObservers: {
    compositionend(event, view) {
      this.compositionEnded(event, view);
    },
  },
});

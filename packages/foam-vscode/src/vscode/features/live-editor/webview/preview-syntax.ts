import { syntaxTree } from '@codemirror/language';
import type { EditorSelection, EditorState } from '@codemirror/state';

export interface SourceRange {
  readonly from: number;
  readonly to: number;
}

export interface PreviewSyntax extends SourceRange {
  readonly content: SourceRange;
  readonly delimiters: readonly SourceRange[];
  readonly className: string;
}

// Use the node type exposed by the installed language API, without a second
// parser or a runtime dependency on Lezer internals.
type SyntaxNode = ReturnType<typeof syntaxTree>['topNode'];
type SyntaxHandler = (node: SyntaxNode) => PreviewSyntax | undefined;

const handlers: Readonly<Record<string, SyntaxHandler>> = {
  StrongEmphasis: node => {
    // Direct children only: a nested construct owns its own delimiters.
    const marks = node.getChildren('EmphasisMark');
    if (
      marks.length !== 2 ||
      marks[0].from !== node.from ||
      marks[1].to !== node.to ||
      marks.some(mark => mark.to - mark.from !== 2)
    )
      return undefined;
    return {
      from: node.from,
      to: node.to,
      content: { from: marks[0].to, to: marks[1].from },
      delimiters: marks.map(({ from, to }) => ({ from, to })),
      className: 'foam-preview-strong',
    };
  },
};

/** Collect complete supported constructs intersecting the visible ranges. */
export function previewSyntax(
  state: EditorState,
  visibleRanges: readonly SourceRange[]
): PreviewSyntax[] {
  const tree = syntaxTree(state);
  const result: PreviewSyntax[] = [];
  const seen = new Set<string>();
  for (const { from, to } of visibleRanges) {
    tree.iterate({
      from,
      to,
      enter: ref => {
        const handler = handlers[ref.name];
        if (!handler) return;
        const key = `${ref.from}:${ref.to}`;
        if (seen.has(key)) return;
        seen.add(key);
        const syntax = handler(ref.node);
        if (syntax) result.push(syntax);
      },
    });
  }
  return result;
}

/** Cursors include both edges; nonempty selections use strict intersection. */
export function isSyntaxActive(
  syntax: SourceRange,
  selection: EditorSelection
): boolean {
  return selection.ranges.some(range =>
    range.empty
      ? range.head >= syntax.from && range.head <= syntax.to
      : range.from < syntax.to && range.to > syntax.from
  );
}

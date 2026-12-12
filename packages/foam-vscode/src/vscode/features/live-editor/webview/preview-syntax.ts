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
  readonly lineClassName?: string;
}

// Use the node type exposed by the installed language API, without a second
// parser or a runtime dependency on Lezer internals.
type SyntaxNode = ReturnType<typeof syntaxTree>['topNode'];
type SyntaxHandler = (
  node: SyntaxNode,
  state: EditorState
) => PreviewSyntax | undefined;

function delimited(
  node: SyntaxNode,
  mark: string,
  className: string
): PreviewSyntax | undefined {
  const marks = node.getChildren(mark);
  if (
    marks.length !== 2 ||
    marks[0].from !== node.from ||
    marks[1].to !== node.to ||
    marks[0].to - marks[0].from !== marks[1].to - marks[1].from
  )
    return undefined;
  return {
    from: node.from,
    to: node.to,
    content: { from: marks[0].to, to: marks[1].from },
    delimiters: marks.map(({ from, to }) => ({ from, to })),
    className,
  };
}

function heading(
  node: SyntaxNode,
  state: EditorState
): PreviewSyntax | undefined {
  const marks = node.getChildren('HeaderMark');
  if (!marks.length) return undefined;
  const setext = node.name.startsWith('Setext');
  let from = setext ? node.from : marks[0].to;
  let to = setext
    ? state.doc.lineAt(marks[0].from).from - 1
    : marks[1]?.from ?? node.to;
  // Only trim the parser-owned heading's separator whitespace, never scan
  // the document for Markdown. Newlines, especially Setext's row, stay intact.
  while (
    from < to &&
    (state.sliceDoc(from, from + 1) === ' ' ||
      state.sliceDoc(from, from + 1) === '\t')
  )
    from++;
  while (
    to > from &&
    (state.sliceDoc(to - 1, to) === ' ' || state.sliceDoc(to - 1, to) === '\t')
  )
    to--;
  const delimiters = setext
    ? marks.map(({ from, to }) => ({ from, to }))
    : [
        { from: node.from, to: from },
        ...(marks[1] ? [{ from: to, to: node.to }] : []),
      ];
  return {
    from: node.from,
    to: node.to,
    content: { from, to },
    delimiters,
    className: 'foam-preview-heading-content',
    lineClassName: `foam-preview-heading foam-preview-h${node.name.slice(-1)}`,
  };
}

const handlers: Record<string, SyntaxHandler> = {
  StrongEmphasis: node =>
    delimited(node, 'EmphasisMark', 'foam-preview-strong'),
  Emphasis: node => delimited(node, 'EmphasisMark', 'foam-preview-emphasis'),
  Strikethrough: node =>
    delimited(node, 'StrikethroughMark', 'foam-preview-strike'),
  Highlight: node => delimited(node, 'HighlightMark', 'foam-preview-highlight'),
  InlineCode: node => delimited(node, 'CodeMark', 'foam-preview-code'),
};
for (let level = 1; level <= 6; level++)
  handlers[`ATXHeading${level}`] = heading;
handlers.SetextHeading1 = handlers.SetextHeading2 = heading;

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
        const syntax = handler(ref.node, state);
        if (syntax) result.push(syntax);
        if (ref.name === 'InlineCode') return false;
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

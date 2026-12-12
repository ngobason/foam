import { markdown } from '@codemirror/lang-markdown';
import { Strikethrough, type MarkdownConfig } from '@lezer/markdown';

const highlightDelimiter = { resolve: 'Highlight', mark: 'HighlightMark' };
const highlight: MarkdownConfig = {
  defineNodes: ['Highlight', 'HighlightMark'],
  parseInline: [
    {
      name: 'Highlight',
      after: 'Emphasis',
      parse(cx, next, pos) {
        // Only exact == runs. Escape and inline-code parsers consume their
        // contents first; Lezer resolves the paired delimiters and nesting.
        if (
          next !== 61 ||
          cx.char(pos + 1) !== 61 ||
          cx.char(pos - 1) === 61 ||
          cx.char(pos + 2) === 61
        )
          return -1;
        return cx.addDelimiter(
          highlightDelimiter,
          pos,
          pos + 2,
          cx.slice(pos + 2, pos + 3).trim().length > 0,
          cx.slice(pos - 1, pos).trim().length > 0
        );
      },
    },
  ],
};

// Retain the existing CommonMark base, keymap and code behavior. Do not enable
// all GFM syntax simply to obtain strikethrough.
export const liveMarkdown = markdown({
  extensions: [Strikethrough, highlight],
});

import { describe, expect, it } from 'vitest';
import { EditorSelection, EditorState } from '@codemirror/state';
import { syntaxTree } from '@codemirror/language';
import { liveMarkdown } from './markdown';
import { InlinePreview } from './preview';
import { isSyntaxActive, previewSyntax } from './preview-syntax';

const stateFor = (doc: string, pos = doc.length) =>
  EditorState.create({
    doc,
    selection: { anchor: pos },
    extensions: [liveMarkdown],
  });
const syntaxFor = (state: EditorState) =>
  previewSyntax(state, [{ from: 0, to: state.doc.length }]);
const decorations = (state: EditorState) => {
  const preview = new InlinePreview();
  preview.update(state, [{ from: 0, to: state.doc.length }]);
  const result: { from: number; to: number; className?: string }[] = [];
  for (let c = preview.decorations.iter(); c.value; c.next())
    result.push({ from: c.from, to: c.to, className: c.value.spec.class });
  return result;
};

describe('Phase 04.2 syntax and decorations', () => {
  it('does not hide enclosing source when a Setext marker follows a block prefix', () => {
    const state = stateFor('> Title\n> ---\nend');
    expect(
      decorations(state)
        .filter(d => !d.className)
        .map(d => state.sliceDoc(d.from, d.to))
    ).toEqual(['---']);
  });
  it.each(['***both***', '___both___', '**_both_**', '__*both*__'])(
    'combines strong and emphasis for %s',
    source => {
      const state = stateFor(source);
      const syntax = syntaxFor(state);
      expect(syntax.map(s => s.className).sort()).toEqual([
        'foam-preview-emphasis',
        'foam-preview-strong',
      ]);
      expect(
        syntax.every(s =>
          isSyntaxActive(s, EditorSelection.single(source.indexOf('both') + 1))
        )
      ).toBe(true);
    }
  );
  it.each([
    ['**bold**', 'strong'],
    ['__bold__', 'strong'],
    ['*italic*', 'emphasis'],
    ['_italic_', 'emphasis'],
    ['~~strike~~', 'strike'],
    ['==marked==', 'highlight'],
    ['`literal`', 'code'],
    ['`` `literal` ``', 'code'],
  ])('uses parser ranges for %s', (source, kind) => {
    const state = stateFor('before ' + source + ' after');
    const syntax = syntaxFor(state);
    expect(syntax).toHaveLength(1);
    expect(syntax[0].className).toBe('foam-preview-' + kind);
    expect(syntax[0].delimiters).toHaveLength(2);
    expect(decorations(state).filter(d => !d.className)).toHaveLength(2);
    for (const pos of [syntax[0].from, syntax[0].content.from, syntax[0].to]) {
      const active = state.update({ selection: { anchor: pos } }).state;
      expect(
        decorations(active).filter(
          d => d.className === 'foam-preview-delimiter'
        )
      ).toHaveLength(2);
      expect(isSyntaxActive(syntax[0], EditorSelection.single(pos))).toBe(true);
    }
    expect(
      isSyntaxActive(syntax[0], EditorSelection.single(0, syntax[0].from))
    ).toBe(false);
    expect(
      isSyntaxActive(
        syntax[0],
        EditorSelection.single(syntax[0].to + 1, syntax[0].to - 1)
      )
    ).toBe(true);
    expect(state.doc.toString()).toBe('before ' + source + ' after');
  });

  it.each([1, 2, 3, 4, 5, 6])(
    'renders ATX level %i and its optional closing marker',
    level => {
      const state = stateFor('#'.repeat(level) + ' Title ###  \nend');
      const [heading] = syntaxFor(state);
      expect(heading.lineClassName).toBe(
        `foam-preview-heading foam-preview-h${level}`
      );
      expect(state.sliceDoc(heading.content.from, heading.content.to)).toBe(
        'Title'
      );
      expect(heading.delimiters.map(r => state.sliceDoc(r.from, r.to))).toEqual(
        ['#'.repeat(level) + ' ', ' ###  ']
      );
      expect(
        decorations(state).some(
          d =>
            d.from === 0 && d.to === 0 && d.className === heading.lineClassName
        )
      ).toBe(true);
    }
  );

  it.each([
    ['===', 1],
    ['---', 2],
  ] as const)(
    'renders Setext %s without hiding its source newline',
    (mark, level) => {
      const state = stateFor('multi\nline\n' + mark + '\nend');
      const [heading] = syntaxFor(state);
      expect(heading.lineClassName).toContain('h' + level);
      expect(state.sliceDoc(heading.content.from, heading.content.to)).toBe(
        'multi\nline'
      );
      expect(
        decorations(state)
          .filter(d => !d.className)
          .map(d => state.sliceDoc(d.from, d.to))
      ).toEqual([mark]);
      expect(decorations(state).filter(d => d.from === d.to)).toHaveLength(2);
      expect(
        isSyntaxActive(
          heading,
          EditorSelection.single(heading.delimiters[0].from)
        )
      ).toBe(true);
    }
  );

  it.each(['#', '##   ', '# ###'])(
    'keeps empty valid headings safe: %s',
    doc => {
      expect(() => decorations(stateFor(doc + '\nend'))).not.toThrow();
    }
  );

  it('retains nested and adjacent syntax, including combined strong/emphasis', () => {
    const state = stateFor(
      '***both*** ==**bold** *italic*== ~~`code`~~ *one*_two_'
    );
    expect(syntaxFor(state).map(s => s.className)).toEqual([
      'foam-preview-emphasis',
      'foam-preview-strong',
      'foam-preview-highlight',
      'foam-preview-strong',
      'foam-preview-emphasis',
      'foam-preview-strike',
      'foam-preview-code',
      'foam-preview-emphasis',
      'foam-preview-emphasis',
    ]);
    expect(
      syntaxFor(state)
        .map(s => isSyntaxActive(s, EditorSelection.single(4)))
        .slice(0, 2)
    ).toEqual([true, true]);
  });

  it.each([
    '\\*literal\\*',
    '\\_literal\\_',
    '\\=\\=literal==',
    '==unfinished',
    '== spaced ==',
    '===bad===',
    '~~open',
    '`open',
    '####### text',
    '#nospace',
    'word_with_underscores',
  ])('keeps malformed or escaped syntax literal: %s', source => {
    expect(syntaxFor(stateFor(source))).toEqual([]);
  });

  it('keeps every inline formatter literal inside code spans', () => {
    const state = stateFor('`**bold** *em* _em_ ~~s~~ ==h==`');
    expect(syntaxFor(state).map(s => s.className)).toEqual([
      'foam-preview-code',
    ]);
    expect(syntaxTree(state).toString()).not.toContain('Highlight(');
  });

  it('reparses delimiter changes and heading levels incrementally', () => {
    let state = stateFor('==highlight==\n\n# title\nend');
    state = state.update({ changes: { from: 0, to: 1 } }).state;
    expect(syntaxFor(state).map(s => s.className)).toEqual([
      'foam-preview-heading-content',
    ]);
    state = state.update({
      changes: { from: state.doc.toString().indexOf('#'), insert: '##' },
    }).state;
    expect(syntaxFor(state)[0].lineClassName).toContain('h3');
    state = state.update({ changes: { from: 0, insert: '=' } }).state;
    expect(syntaxFor(state)[0].className).toBe('foam-preview-highlight');
    expect(state.doc.toString()).toBe('==highlight==\n\n### title\nend');
  });
});

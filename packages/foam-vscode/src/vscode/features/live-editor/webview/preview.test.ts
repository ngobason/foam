import { describe, expect, it } from 'vitest';
import { EditorSelection, EditorState } from '@codemirror/state';
import { ensureSyntaxTree, syntaxTreeAvailable } from '@codemirror/language';
import { markdown } from '@codemirror/lang-markdown';
import { InlinePreview } from './preview';
import { isSyntaxActive, previewSyntax } from './preview-syntax';

const stateFor = (
  doc: string,
  selection = EditorSelection.single(doc.length)
) =>
  EditorState.create({
    doc,
    selection,
    extensions: [markdown(), EditorState.allowMultipleSelections.of(true)],
  });
const all = (state: EditorState) => [{ from: 0, to: state.doc.length }];
const ranges = (preview: InlinePreview) => {
  const result: { from: number; to: number; className?: string }[] = [];
  const cursor = preview.decorations.iter();
  for (; cursor.value; cursor.next()) {
    result.push({
      from: cursor.from,
      to: cursor.to,
      className: cursor.value.spec.class,
    });
  }
  return result;
};
const hidden = (preview: InlinePreview) =>
  ranges(preview).filter(range => !range.className);

describe('Markdown preview syntax', () => {
  it('uses parser-owned strong content and delimiter ranges', () => {
    const state = stateFor('a **bold** __also__ z');
    expect(previewSyntax(state, all(state))).toEqual([
      {
        from: 2,
        to: 10,
        content: { from: 4, to: 8 },
        delimiters: [
          { from: 2, to: 4 },
          { from: 8, to: 10 },
        ],
        className: 'foam-preview-strong',
      },
      {
        from: 11,
        to: 19,
        content: { from: 13, to: 17 },
        delimiters: [
          { from: 11, to: 13 },
          { from: 17, to: 19 },
        ],
        className: 'foam-preview-strong',
      },
    ]);
  });

  it.each([
    '',
    '**',
    '**open',
    '\\**escaped**',
    '`**code**`',
    '```\n**code**\n```',
  ])(
    'does not detect strong inside escaped, incomplete or code source: %j',
    doc => {
      const state = stateFor(doc);
      expect(
        previewSyntax(state, all(state)).filter(
          s => s.className === 'foam-preview-strong'
        )
      ).toEqual([]);
    }
  );

  it('retains the parser interpretation of adjacent delimiter runs', () => {
    const state = stateFor('**one****two**');
    expect(previewSyntax(state, all(state)).map(s => s.content)).toEqual([
      { from: 2, to: 12 },
    ]);
  });

  it('handles nested strong and emphasis without treating child markers as parent markers', () => {
    const state = stateFor('**a **b** c** ***both*** **last**');
    const syntax = previewSyntax(state, all(state)).filter(
      s => s.className === 'foam-preview-strong'
    );
    expect(
      syntax.map(s => state.sliceDoc(s.content.from, s.content.to))
    ).toEqual(['a **b** c', 'b', 'both', 'last']);
    expect(
      syntax.map(s => isSyntaxActive(s, EditorSelection.single(6)))
    ).toEqual([true, true, false, false]);
  });

  it('finds a multiline parent from either visible fragment exactly once', () => {
    const state = stateFor('before\n**multi\nline**\nafter');
    const syntax = previewSyntax(state, [
      { from: 10, to: 13 },
      { from: 15, to: 17 },
    ]);
    expect(syntax).toHaveLength(1);
    expect(state.sliceDoc(syntax[0].content.from, syntax[0].content.to)).toBe(
      'multi\nline'
    );
    expect(previewSyntax(state, [{ from: 0, to: 5 }])).toEqual([]);
  });

  it.each([
    [1, 1, false],
    [2, 2, true],
    [3, 3, true],
    [5, 5, true],
    [9, 9, true],
    [10, 10, true],
    [11, 11, false],
    [0, 2, false],
    [10, 12, false],
    [1, 3, true],
    [9, 12, true],
    [12, 0, true],
    [4, 6, true],
  ])(
    'checks cursor/selection %i to %i against both construct edges',
    (anchor, head, active) => {
      expect(
        isSyntaxActive(
          { from: 2, to: 10 },
          EditorSelection.single(anchor, head)
        )
      ).toBe(active);
    }
  );

  it('reveals every construct touched by any selection range', () => {
    const state = stateFor(
      '**one** **two** **three**',
      EditorSelection.create([
        EditorSelection.cursor(3),
        EditorSelection.range(18, 20),
      ])
    );
    expect(
      previewSyntax(state, all(state)).map(s =>
        isSyntaxActive(s, state.selection)
      )
    ).toEqual([true, false, true]);
  });
});

describe('inline decorations', () => {
  it('marks revealed delimiters separately from bold content', () => {
    const state = stateFor('a **bold** z', EditorSelection.single(3));
    const preview = new InlinePreview();
    preview.update(state, all(state));
    expect(
      ranges(preview).filter(r => r.className === 'foam-preview-delimiter')
    ).toEqual([
      { from: 2, to: 4, className: 'foam-preview-delimiter' },
      { from: 8, to: 10, className: 'foam-preview-delimiter' },
    ]);
  });
  it('hides inactive delimiters, reveals on entry, and reuses decorations within one activity state', () => {
    let state = stateFor('a **bold** z');
    const preview = new InlinePreview();
    preview.update(state, all(state));
    expect(ranges(preview)).toEqual([
      { from: 2, to: 4, className: undefined },
      { from: 4, to: 8, className: 'foam-preview-strong' },
      { from: 8, to: 10, className: undefined },
    ]);
    state = state.update({ selection: { anchor: 2 } }).state;
    preview.update(state, all(state));
    expect(hidden(preview)).toEqual([]);
    const active = preview.decorations;
    state = state.update({ selection: { anchor: 7 } }).state;
    preview.update(state, all(state));
    expect(preview.decorations).toBe(active);
    state = state.update({ selection: { anchor: 11 } }).state;
    preview.update(state, all(state));
    expect(hidden(preview)).toHaveLength(2);
    expect(state.doc.toString()).toBe('a **bold** z');
  });

  it('reveals selected delimiters and restores hiding after selection exits', () => {
    let state = stateFor('a **bold** z', EditorSelection.single(1, 3));
    const preview = new InlinePreview();
    preview.update(state, all(state));
    expect(hidden(preview)).toEqual([]);
    state = state.update({ selection: { anchor: 0, head: 2 } }).state;
    preview.update(state, all(state));
    expect(hidden(preview)).toHaveLength(2);
  });

  it('recomputes syntax after delimiter edits without altering source', () => {
    let state = stateFor('a **bold** z', EditorSelection.single(3));
    const preview = new InlinePreview();
    preview.update(state, all(state));
    state = state.update({ changes: { from: 2, to: 3 } }).state;
    preview.update(state, all(state));
    expect(ranges(preview)).toEqual([
      { from: 2, to: 3, className: 'foam-preview-delimiter' },
      { from: 3, to: 7, className: 'foam-preview-emphasis' },
      { from: 7, to: 8, className: 'foam-preview-delimiter' },
    ]);
    expect(state.doc.toString()).toBe('a *bold** z');
    state = state.update({ changes: { from: 2, insert: '*' } }).state;
    preview.update(state, all(state));
    expect(
      ranges(preview).some(r => r.className === 'foam-preview-strong')
    ).toBe(true);
    expect(state.doc.toString()).toBe('a **bold** z');
  });

  it('updates on viewport changes and leaves offscreen syntax alone', () => {
    const state = stateFor('**one**\n\n**two**\nend');
    const preview = new InlinePreview();
    preview.update(state, [{ from: 0, to: 7 }]);
    expect(hidden(preview).map(r => r.from)).toEqual([0, 5]);
    preview.update(state, [{ from: 9, to: 16 }]);
    expect(hidden(preview).map(r => r.from)).toEqual([9, 14]);
  });

  it('accepts a partial tree and refreshes when background parsing supplies more syntax', () => {
    const doc = 'plain paragraph\n\n'.repeat(5000) + '**late**\nend';
    let state = stateFor(doc);
    expect(syntaxTreeAvailable(state)).toBe(false);
    const visible = [{ from: doc.indexOf('**late**'), to: doc.length }];
    const preview = new InlinePreview();
    preview.update(state, visible);
    expect(ranges(preview)).toEqual([]);
    expect(ensureSyntaxTree(state, doc.length, 1000)).not.toBeNull();
    // ensureSyntaxTree advances the parser context; a transaction publishes
    // that tree to state, as the language's background worker does in a view.
    state = state.update({}).state;
    preview.update(state, visible);
    expect(hidden(preview)).toHaveLength(2);
  });
});

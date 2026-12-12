import {
  applyChanges,
  difference,
  isBoundary,
  normalize,
  positionAt,
} from './text';

describe('Live Preview text coordinates', () => {
  it('maps CRLF snapshots to LF line and UTF-16 character positions', () => {
    const text = normalize('---\r\ntitle: 😀\r\n---\r\n\tViệt  \r\n');
    expect(positionAt(text, text.indexOf('😀') + 2)).toEqual({
      line: 1,
      character: 9,
    });
    expect(positionAt(text, text.indexOf('Việt'))).toEqual({
      line: 3,
      character: 1,
    });
    expect(positionAt(text, text.length)).toEqual({ line: 4, character: 0 });
    expect(isBoundary(text, text.indexOf('😀') + 1)).toBe(false);
    expect(() => positionAt(text, -1)).toThrow();
  });
  it('preserves frontmatter, Unicode, whitespace and trailing newlines outside incremental spans', () => {
    const before = '---\ntitle: 😀\n---\n\tViệt **bold**  \n\n';
    const after = before.replace('bold', 'italic');
    const changes = difference(before, after);
    expect(changes).toEqual([
      {
        from: before.indexOf('bold'),
        to: before.indexOf('bold') + 4,
        expected: 'bold',
        insert: 'italic',
      },
    ]);
    expect(applyChanges(before, changes)).toBe(after);
    expect(difference(before, before)).toEqual([]);
  });
  it('does not split surrogate pairs when composing changes', () => {
    for (const [before, after] of [
      ['😀', '😁'],
      ['a😀b', 'a😀😀b'],
      ['a😁z', 'az'],
    ]) {
      const changes = difference(before, after);
      expect(
        changes.every(
          c => isBoundary(before, c.from) && isBoundary(before, c.to)
        )
      ).toBe(true);
      expect(applyChanges(before, changes)).toBe(after);
    }
  });
  it('accepts disjoint and adjacent edits against a single base', () => {
    expect(
      applyChanges('abcd', [
        { from: 0, to: 1, expected: 'a', insert: 'A' },
        { from: 1, to: 2, expected: 'b', insert: 'B' },
        { from: 3, to: 4, expected: 'd', insert: 'D' },
      ])
    ).toBe('ABcD');
  });
  it('rejects stale spans, overlapping ranges and invalid UTF-16 boundaries', () => {
    expect(() =>
      applyChanges('abc', [{ from: 0, to: 1, expected: 'z', insert: '' }])
    ).toThrow();
    expect(() =>
      applyChanges('abc', [
        { from: 0, to: 2, expected: 'ab', insert: '' },
        { from: 1, to: 3, expected: 'bc', insert: '' },
      ])
    ).toThrow();
    expect(() =>
      applyChanges('😀', [{ from: 1, to: 2, expected: '\uDE00', insert: '' }])
    ).toThrow();
  });
});

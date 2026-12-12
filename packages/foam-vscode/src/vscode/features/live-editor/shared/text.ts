import type { Change } from './protocol';

export const normalize = (text: string): string => text.replace(/\r\n/g, '\n');

// Wire offsets and VS Code characters both count UTF-16 code units.
export function positionAt(
  text: string,
  offset: number
): { line: number; character: number } {
  if (!isBoundary(text, offset)) throw new Error('Invalid UTF-16 offset');
  const before = text.slice(0, offset);
  const start = before.lastIndexOf('\n') + 1;
  return { line: before.split('\n').length - 1, character: offset - start };
}

export function isBoundary(text: string, offset: number): boolean {
  return (
    Number.isSafeInteger(offset) &&
    offset >= 0 &&
    offset <= text.length &&
    !(
      offset > 0 &&
      offset < text.length &&
      /[\uD800-\uDBFF]/.test(text[offset - 1]) &&
      /[\uDC00-\uDFFF]/.test(text[offset])
    )
  );
}

export function applyChanges(text: string, changes: readonly Change[]): string {
  let end = -1;
  for (const change of changes) {
    if (
      !isBoundary(text, change.from) ||
      !isBoundary(text, change.to) ||
      change.from > change.to ||
      change.from < end ||
      text.slice(change.from, change.to) !== change.expected ||
      change.insert.includes('\r\n')
    ) {
      throw new Error('Conflicting or invalid edit ranges');
    }
    end = change.to;
  }
  for (const change of [...changes].reverse()) {
    text = text.slice(0, change.from) + change.insert + text.slice(change.to);
  }
  return text;
}

// A bounded replacement of the changed span, also used to compose queued typing.
export function difference(before: string, after: string): Change[] {
  if (before === after) return [];
  let from = 0;
  while (
    from < before.length &&
    from < after.length &&
    before[from] === after[from]
  )
    from++;
  while (!isBoundary(before, from) || !isBoundary(after, from)) from--;
  let to = before.length;
  let end = after.length;
  while (to > from && end > from && before[to - 1] === after[end - 1]) {
    to--;
    end--;
  }
  while (!isBoundary(before, to) || !isBoundary(after, end)) {
    to++;
    end++;
  }
  return [
    {
      from,
      to,
      expected: before.slice(from, to),
      insert: after.slice(from, end),
    },
  ];
}

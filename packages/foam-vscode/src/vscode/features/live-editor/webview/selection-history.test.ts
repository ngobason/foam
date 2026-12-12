import { EditorSelection } from '@codemirror/state';
import { NativeHistorySelections } from './selection-history';

describe('selections associated with native history', () => {
  const change = { from: 2, to: 5, expected: 'old', insert: 'newer' };
  const inverse = { from: 2, to: 7, expected: 'newer', insert: 'old' };
  const before = EditorSelection.single(5, 2);
  const after = EditorSelection.single(7);

  it('restores the historical selection only for the observed native Undo/Redo transition', () => {
    const history = new NativeHistorySelections();
    history.record(change, { before, after });
    expect(history.changed([inverse], 'undo')).toBe(before);
    expect(history.changed([change], 'redo')).toBe(after);
  });

  it('drops both directions after an intervening change or a mismatched history transition', () => {
    const history = new NativeHistorySelections();
    history.record(change, { before, after });
    expect(history.changed([inverse], 'undo')).toBe(before);
    expect(history.changed([change])).toBeUndefined();
    expect(history.changed([change], 'redo')).toBeUndefined();
    history.record(change, { before, after });
    expect(
      history.changed([{ ...inverse, insert: 'other' }], 'undo')
    ).toBeUndefined();
    expect(history.changed([inverse], 'undo')).toBeUndefined();
  });
});

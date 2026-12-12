import type { EditorSelection } from '@codemirror/state';
import type { Change, HistoryDirection } from '../shared/protocol';

export type EditSelection = {
  before: EditorSelection;
  after: EditorSelection;
};

type Entry = EditSelection & { change: Change };
const MAX_ENTRIES = 100;
const MAX_CHANGE_LENGTH = 64 * 1024;

// These selections follow observed VS Code history. They never submit edits.
export class NativeHistorySelections {
  private undo: Entry[] = [];
  private redo: Entry[] = [];

  record(change: Change, selection: EditSelection): void {
    this.redo = [];
    if (change.expected.length + change.insert.length > MAX_CHANGE_LENGTH) {
      this.undo = [];
      return;
    }
    this.undo.push({ change, ...selection });
    if (this.undo.length > MAX_ENTRIES) this.undo.shift();
  }

  changed(
    changes: Change[],
    direction?: HistoryDirection
  ): EditorSelection | undefined {
    const source = direction === 'undo' ? this.undo : this.redo;
    const entry = source.at(-1);
    const [change] = changes;
    if (!direction || !entry || changes.length !== 1 || !change) {
      this.clear();
      return;
    }
    const { from, expected, insert } = entry.change;
    const removed = direction === 'undo' ? insert : expected;
    const added = direction === 'undo' ? expected : insert;
    if (
      change.from !== from ||
      change.to !== from + removed.length ||
      change.expected !== removed ||
      change.insert !== added
    ) {
      this.clear();
      return;
    }
    source.pop();
    (direction === 'undo' ? this.redo : this.undo).push(entry);
    return direction === 'undo' ? entry.before : entry.after;
  }

  clear(): void {
    this.undo = [];
    this.redo = [];
  }
}

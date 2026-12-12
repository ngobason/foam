import { Projection } from './projection';
import { difference } from './text';
import type { Recovery } from './projection';
import type { HostMessage, Request, Snapshot } from './protocol';

describe('Live Preview optimistic projection', () => {
  const base: Snapshot = {
    uri: 'test:/a.md',
    generation: 'g',
    version: 1,
    text: 'abc',
    eol: 'CRLF',
    dirty: false,
  };
  const event = (text: string, own: boolean, version = 2): HostMessage => ({
    protocol: 1,
    kind: 'event',
    sessionId: 's',
    method: 'document.changed',
    params: {
      fromVersion: version - 1,
      snapshot: { ...base, version, text },
      changes: difference(base.text, text),
      origin: own ? { sessionId: 's', requestId: '1' } : undefined,
    },
  });
  const ack = (id = '1'): HostMessage => ({
    protocol: 1,
    kind: 'response',
    sessionId: 's',
    requestId: id,
    method: 'document.edit',
    ok: true,
    result: { generation: 'g', baseVersion: 1, version: 2, applied: true },
  });
  function setup() {
    const sent: Request[] = [];
    let recovery: Recovery | undefined;
    const projection = new Projection(
      r => sent.push(r),
      r => {
        recovery = r;
      }
    );
    projection.initialize(base, 's');
    return { projection, sent, recovery: () => recovery };
  }
  it('checkpoints every keystroke and submits a rapid burst at the time cap', () => {
    vi.useFakeTimers();
    try {
      const s = setup();
      s.projection.local('abcw', 'insert');
      vi.advanceTimersByTime(70);
      s.projection.local('abcwo', 'insert');
      vi.advanceTimersByTime(70);
      s.projection.local('abcword', 'insert');
      expect(s.recovery()?.text).toBe('abcword');
      vi.advanceTimersByTime(59);
      expect(s.sent).toEqual([]);
      vi.advanceTimersByTime(1);
      expect(s.sent).toHaveLength(1);
      expect(s.sent[0]).toMatchObject({
        params: { changes: difference('abc', 'abcword') },
      });
    } finally {
      vi.useRealTimers();
    }
  });
  it('flushes on idle and separates deletion, cursor motion and paste before Save', () => {
    vi.useFakeTimers();
    try {
      const s = setup();
      s.projection.local('abcd', 'insert');
      vi.advanceTimersByTime(120);
      s.projection.receive(event('abcd', true));
      s.projection.receive(ack());
      s.projection.local('abc', 'delete.backward');
      s.projection.finishTyping();
      expect(s.sent[1]).toMatchObject({
        method: 'document.edit',
        params: {
          baseVersion: 2,
          changes: difference('abcd', 'abc'),
        },
      });
      const next = event('abc', true, 3);
      if (next.kind !== 'event' || next.method !== 'document.changed')
        throw new Error('Expected change');
      s.projection.receive({
        ...next,
        params: { ...next.params, origin: { sessionId: 's', requestId: '2' } },
      });
      s.projection.receive({
        protocol: 1,
        kind: 'response',
        sessionId: 's',
        requestId: '2',
        method: 'document.edit',
        ok: true,
        result: { generation: 'g', baseVersion: 2, version: 3, applied: true },
      });
      s.projection.local('abc pasted');
      expect(s.sent[2]).toMatchObject({
        method: 'document.edit',
        params: {
          baseVersion: 3,
          changes: difference('abc', 'abc pasted'),
        },
      });
      s.projection.save();
      expect(s.sent).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });
  it('flushes a typing burst before immediate Undo and preserves it on a concurrent host edit', () => {
    vi.useFakeTimers();
    try {
      const s = setup();
      s.projection.local('typed', 'insert');
      expect(s.sent).toEqual([]);
      s.projection.history('undo');
      expect(s.sent[0]).toMatchObject({ method: 'document.edit' });
      s.projection.receive(event('typed', true));
      s.projection.receive(ack());
      expect(s.sent[1]).toMatchObject({
        method: 'document.undo',
        params: { afterVersion: 2 },
      });

      const racing = setup();
      racing.projection.local('local', 'insert');
      racing.projection.receive(event('native', false));
      vi.advanceTimersByTime(200);
      expect(racing.sent).toEqual([]);
      expect(racing.recovery()).toMatchObject({
        text: 'local',
        conflicted: true,
      });
    } finally {
      vi.useRealTimers();
    }
  });
  it.each(['event-first', 'response-first'])(
    'retires an own echo once and preserves queued typing (%s)',
    order => {
      const s = setup();
      s.projection.local('aBc');
      s.projection.local('aBC');
      expect(s.sent).toHaveLength(1);
      const messages =
        order === 'event-first'
          ? [event('aBc', true), ack()]
          : [ack(), event('aBc', true)];
      for (const message of messages)
        expect(s.projection.receive(message)).toEqual([]);
      expect(s.projection.text).toBe('aBC');
      expect(s.sent).toHaveLength(2);
      expect(s.sent[1]).toMatchObject({
        params: {
          baseVersion: 2,
          changes: [{ from: 2, to: 3, expected: 'c', insert: 'C' }],
        },
      });
      s.projection.receive(ack());
      s.projection.receive(event('aBc', true));
      expect(s.sent).toHaveLength(2);
    }
  );
  it('updates an idle projection from native changes without an outbound echo', () => {
    const s = setup();
    expect(s.projection.receive(event('native', false))).toEqual(
      difference('abc', 'native')
    );
    expect(s.projection.text).toBe('native');
    expect(s.sent).toHaveLength(0);
  });
  it('retains pending input and its base on conflicts, failures and reload', () => {
    const s = setup();
    s.projection.local('my text');
    s.projection.receive(event('native', false));
    expect(s.projection.text).toBe('my text');
    expect(s.projection.conflict).toContain('paused');
    expect(s.recovery()).toEqual({
      base,
      text: 'my text',
      savedText: base.text,
      conflicted: true,
    });
    const restored = setup();
    restored.projection.initialize(
      { ...base, text: 'native', version: 2 },
      'new',
      s.recovery()
    );
    expect(restored.projection.text).toBe('my text');
    expect(restored.projection.conflict).toContain('disconnected');
    expect(restored.sent).toHaveLength(0);
  });
  it('keeps rejected edits and defers save until typing is acknowledged', () => {
    const s = setup();
    s.projection.local('aBc');
    s.projection.save();
    expect(s.sent).toHaveLength(1);
    s.projection.receive(event('aBc', true));
    s.projection.receive(ack());
    expect(s.sent[1]).toMatchObject({
      method: 'document.save',
      params: { afterVersion: 2 },
    });
    const failed = setup();
    failed.projection.local('retained');
    failed.projection.receive({
      protocol: 1,
      kind: 'response',
      sessionId: 's',
      requestId: '1',
      method: 'document.edit',
      ok: false,
      error: { code: 'applyFailed', message: 'Failed' },
    });
    expect(failed.projection.text).toBe('retained');
    expect(failed.projection.conflict).toContain('Failed');
  });
  it('preserves unresolved input when transport stops responding', () => {
    const s = setup();
    s.projection.local('unresolved');
    s.projection.disconnect('The host did not acknowledge the request.');
    s.projection.receive(event('aBc', false));
    expect(s.projection.text).toBe('unresolved');
    expect(s.projection.conflict).toContain('acknowledge');
    expect(s.recovery()?.text).toBe('unresolved');
  });
  it('accepts a native change after its own event while the acknowledgement is delayed', () => {
    const s = setup();
    s.projection.local('aBc');
    s.projection.receive(event('aBc', true));
    expect(s.projection.receive(event('native', false, 3))).toEqual(
      difference('aBc', 'native')
    );
    s.projection.receive(ack());
    expect(s.projection.conflict).toBe('');
    expect(s.projection.waitingForHost).toBe(false);
    expect(s.projection.text).toBe('native');
  });
  it('recovers typing after a submitted edit was accepted before reload', () => {
    const s = setup();
    s.projection.local('aBc');
    s.projection.local('aBC');
    const restored = setup();
    restored.projection.initialize(
      { ...base, version: 2, text: 'aBc' },
      'new',
      s.recovery()
    );
    expect(restored.projection.conflict).toBe('');
    expect(restored.projection.text).toBe('aBC');
    expect(restored.sent[0]).toMatchObject({
      params: { baseVersion: 2, changes: difference('aBc', 'aBC') },
    });
  });
  it('recovers a pending deletion back to the original text after the insertion landed', () => {
    const s = setup();
    s.projection.local('abcd');
    s.projection.local('abc');
    const restored = setup();
    restored.projection.initialize(
      { ...base, version: 2, text: 'abcd' },
      'new',
      s.recovery()
    );
    expect(restored.projection.text).toBe('abc');
    expect(restored.sent[0]).toMatchObject({
      method: 'document.edit',
      params: {
        baseVersion: 2,
        changes: difference('abcd', 'abc'),
      },
    });
  });
  it('flushes pending input before history and keeps repeated history requests ordered', () => {
    const s = setup();
    s.projection.local('aBc');
    s.projection.history('undo');
    s.projection.history('redo');
    expect(s.sent).toHaveLength(1);
    s.projection.receive(ack());
    s.projection.receive(event('aBc', true));
    expect(s.sent[1]).toMatchObject({
      method: 'document.undo',
      params: { afterVersion: 2 },
    });
    s.projection.receive({
      protocol: 1,
      kind: 'response',
      sessionId: 's',
      requestId: '2',
      method: 'document.undo',
      ok: true,
      result: { ...base, version: 3 },
    });
    expect(s.projection.text).toBe('abc');
    expect(s.sent[2]).toMatchObject({
      method: 'document.redo',
      params: { afterVersion: 3 },
    });
  });
  it('keeps the original recovery base across repeated conflicted reloads', () => {
    const first = setup();
    first.projection.local('my text');
    first.projection.receive(event('native', false));
    const snapshot = { ...base, version: 2, text: 'native' };
    const second = setup();
    second.projection.initialize(snapshot, 'second', first.recovery());
    const third = setup();
    third.projection.initialize(snapshot, 'third', second.recovery());
    expect(third.sent).toEqual([]);
    expect(third.projection.text).toBe('my text');
    expect(third.projection.conflict).toContain('paused');
    expect(third.recovery()?.base).toEqual(base);
  });
  it('submits typing that arrives during save and preserves pending text when a save hook conflicts', () => {
    const s = setup();
    s.projection.save();
    s.projection.local('later typing');
    s.projection.receive({
      protocol: 1,
      kind: 'response',
      sessionId: 's',
      requestId: '1',
      method: 'document.save',
      ok: true,
      result: { saved: true, version: 1, dirty: false },
    });
    expect(s.projection.text).toBe('later typing');
    expect(s.sent[1]).toMatchObject({
      method: 'document.edit',
      params: { baseVersion: 1 },
    });
    const hook = setup();
    hook.projection.save();
    hook.projection.local('later typing');
    hook.projection.receive(event('abc\n[link]: link.md', false));
    expect(hook.projection.conflict).toContain('paused');
    expect(hook.recovery()?.text).toBe('later typing');
    expect(hook.sent).toHaveLength(1);
  });
  it('retains acknowledged dirty text if the host reopens a different snapshot', () => {
    const s = setup();
    const dirty = {
      ...base,
      version: 2,
      text: 'accepted but unsaved',
      dirty: true,
    };
    s.projection.initialize(base, 'restarted', {
      base: dirty,
      text: dirty.text,
    });
    expect(s.projection.text).toBe(dirty.text);
    expect(s.projection.conflict).toContain('paused');
    expect(s.sent).toEqual([]);
    expect(s.recovery()?.base).toEqual(dirty);
  });
  it('persists clean metadata after an external or automatic save', () => {
    const s = setup();
    s.projection.initialize({ ...base, dirty: true }, 's');
    s.projection.receive({
      protocol: 1,
      kind: 'event',
      sessionId: 's',
      method: 'document.status',
      params: { version: 1, dirty: false },
    });
    expect(s.recovery()?.base.dirty).toBe(false);
  });
  it('resumes when a delayed host backup restores exactly the retained recovery text', () => {
    const s = setup();
    const dirty = {
      ...base,
      version: 5,
      text: 'accepted but unsaved',
      dirty: true,
    };
    s.projection.initialize(base, 's', { base: dirty, text: dirty.text });
    s.projection.receive(event(dirty.text, false));
    expect(s.projection.text).toBe(dirty.text);
    expect(s.projection.snapshot?.text).toBe(dirty.text);
    expect(s.projection.conflict).toBe('');
    expect(s.sent).toEqual([]);
  });
  it('recovers unsaved text after a host restart only when the last saved source still matches', () => {
    const s = setup();
    const dirty = {
      ...base,
      version: 5,
      text: 'accepted but unsaved',
      dirty: true,
    };
    s.projection.initialize({ ...base, generation: 'restarted' }, 's', {
      base: dirty,
      text: dirty.text,
      savedText: base.text,
    });
    expect(s.projection.text).toBe(dirty.text);
    expect(s.projection.conflict).toBe('');
    expect(s.sent[0]).toMatchObject({
      method: 'document.edit',
      params: {
        generation: 'restarted',
        changes: difference(base.text, dirty.text),
      },
    });
    const changed = setup();
    changed.projection.initialize(
      { ...base, generation: 'restarted', text: 'external change' },
      's',
      {
        base: dirty,
        text: dirty.text,
        savedText: base.text,
      }
    );
    expect(changed.sent).toEqual([]);
    expect(changed.projection.conflict).toContain('paused');
    expect(changed.projection.text).toBe(dirty.text);
  });
  it('does not infer saved text from a content event before VS Code updates its dirty flag', () => {
    const s = setup();
    s.projection.local('aBc');
    s.projection.receive(event('aBc', true));
    s.projection.receive(ack());
    const beforeDirtyStatus = s.recovery();
    s.projection.receive({
      protocol: 1,
      kind: 'event',
      sessionId: 's',
      method: 'document.status',
      params: { version: 2, dirty: true },
    });
    expect(s.recovery()?.savedText).toBe(base.text);
    const restored = setup();
    restored.projection.initialize(
      { ...base, generation: 'restarted' },
      'new',
      beforeDirtyStatus
    );
    expect(restored.projection.text).toBe('aBc');
    expect(restored.projection.conflict).toBe('');
    expect(restored.sent[0]).toMatchObject({ method: 'document.edit' });
  });
  it('retains a conflict after restart even when the last saved source still matches', () => {
    const s = setup();
    s.projection.initialize(
      { ...base, version: 2, text: 'dirty base', dirty: true },
      's',
      {
        base,
        text: base.text,
        savedText: base.text,
      }
    );
    s.projection.local('local draft');
    s.projection.receive(event('native draft', false, 3));
    const reopened = setup();
    reopened.projection.initialize(
      { ...base, generation: 'new' },
      'new',
      s.recovery()
    );
    expect(reopened.projection.text).toBe('local draft');
    expect(reopened.projection.conflict).toContain('paused');
    expect(reopened.sent).toEqual([]);
  });
  it('allows a fresh save after a stale save request on an otherwise synchronized panel', () => {
    const s = setup();
    s.projection.save();
    s.projection.receive(event('native', false));
    s.projection.receive({
      protocol: 1,
      kind: 'response',
      sessionId: 's',
      requestId: '1',
      method: 'document.save',
      ok: false,
      error: { code: 'staleVersion', message: 'Changed' },
    });
    expect(s.projection.conflict).toBe('');
    s.projection.save();
    expect(s.sent[1]).toMatchObject({
      method: 'document.save',
      params: { afterVersion: 2 },
    });
  });
  it('does not retire an edit using an acknowledgement for a different revision', () => {
    const s = setup();
    s.projection.local('aBc');
    s.projection.receive(event('aBc', true));
    s.projection.receive(event('native', false, 3));
    const response = ack();
    if (response.kind !== 'response' || !response.ok)
      throw new Error('Expected edit response');
    s.projection.receive({
      ...response,
      result: { generation: 'g', baseVersion: 1, version: 3, applied: true },
    });
    expect(s.projection.waitingForHost).toBe(true);
    s.projection.receive(response);
    expect(s.projection.waitingForHost).toBe(false);
  });
  it('checkpoints IME preedit without sending it and flushes the committed text before Save', () => {
    const s = setup();
    s.projection.setComposing(true);
    s.projection.local('Tie');
    s.projection.local('Tiế');
    s.projection.save();
    expect(s.recovery()?.text).toBe('Tiế');
    expect(s.sent).toEqual([]);
    s.projection.local('Tiếng Việt');
    s.projection.setComposing(false);
    expect(s.sent).toHaveLength(1);
    expect(s.sent[0]).toMatchObject({
      method: 'document.edit',
      params: {
        changes: difference(base.text, 'Tiếng Việt'),
      },
    });
    s.projection.receive(event('Tiếng Việt', true));
    s.projection.receive(ack());
    expect(s.sent[1]).toMatchObject({
      method: 'document.save',
      params: { afterVersion: 2 },
    });
  });
});

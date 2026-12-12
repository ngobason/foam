import { isHello, isHostMessage, isRequest, MAX_TEXT } from './protocol';

describe('Live Preview protocol validation', () => {
  const request = {
    protocol: 1,
    kind: 'request',
    sessionId: 's',
    requestId: 'r',
    method: 'document.edit',
    params: {
      generation: 'g',
      baseVersion: 1,
      changes: [{ from: 0, to: 1, expected: 'a', insert: 'b' }],
    },
  };
  it('accepts the supported handshake and request subset', () => {
    expect(isHello({ kind: 'hello', instanceId: 'i', supported: [1] })).toBe(
      true
    );
    expect(isRequest(request)).toBe(true);
    for (const method of ['document.save', 'document.undo', 'document.redo'])
      expect(
        isRequest({
          ...request,
          method,
          params: { generation: 'g', afterVersion: 1 },
        })
      ).toBe(true);
  });
  it('rejects malformed, oversized, unversioned and unsupported requests', () => {
    for (const value of [
      null,
      [],
      {},
      { ...request, protocol: 2 },
      { ...request, method: 'document.undo' },
      { ...request, method: 'document.unknown' },
      { ...request, requestId: '' },
      { ...request, params: { ...request.params, baseVersion: NaN } },
      {
        ...request,
        params: {
          ...request.params,
          changes: [
            { from: 0, to: 0, expected: '', insert: 'x'.repeat(MAX_TEXT + 1) },
          ],
        },
      },
      {
        ...request,
        params: {
          ...request.params,
          changes: Array(10001).fill(request.params.changes[0]),
        },
      },
    ])
      expect(isRequest(value)).toBe(false);
  });
  it('validates responses and nested events before the browser uses them', () => {
    const response = {
      protocol: 1,
      kind: 'response',
      sessionId: 's',
      requestId: 'r',
      method: 'document.edit',
      ok: true,
      result: { generation: 'g', baseVersion: 1, version: 2, applied: true },
    };
    expect(isHostMessage(response)).toBe(true);
    expect(isHostMessage({ ...response, result: { version: 2 } })).toBe(false);
    expect(
      isHostMessage({
        ...response,
        ok: false,
        error: { code: 'staleVersion', message: 'Changed' },
      })
    ).toBe(true);
    expect(
      isHostMessage({
        protocol: 1,
        kind: 'event',
        sessionId: 's',
        method: 'document.changed',
        params: null,
      })
    ).toBe(false);
  });
  it('accepts native history reasons and rejects unknown values', () => {
    const event = {
      protocol: 1,
      kind: 'event',
      sessionId: 's',
      method: 'document.changed',
      params: {
        fromVersion: 1,
        snapshot: {
          uri: 'test:/a.md',
          generation: 'g',
          version: 2,
          text: 'a',
          eol: 'LF',
          dirty: true,
        },
        changes: [],
      },
    };
    expect(
      isHostMessage({ ...event, params: { ...event.params, history: 'undo' } })
    ).toBe(true);
    expect(
      isHostMessage({ ...event, params: { ...event.params, history: 'redo' } })
    ).toBe(true);
    expect(
      isHostMessage({ ...event, params: { ...event.params, history: 'edit' } })
    ).toBe(false);
  });
  it('rejects unknown fields instead of retaining arbitrary objects in deduplication', () => {
    const cycle: Record<string, unknown> = {};
    cycle.self = cycle;
    expect(isRequest({ ...request, extra: cycle })).toBe(false);
    expect(
      isRequest({ ...request, params: { ...request.params, extra: cycle } })
    ).toBe(false);
  });
});

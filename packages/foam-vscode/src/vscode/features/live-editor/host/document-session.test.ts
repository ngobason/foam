import { DocumentSession } from './document-session';
import { applyChanges } from '../shared/text';
import type { HostMessage, Request, Snapshot } from '../shared/protocol';

describe('Live Preview document session', () => {
  function setup(afterApply?: () => void | Promise<void>) {
    let document: Snapshot = {
      uri: 'test:/note.md',
      generation: 'g',
      version: 1,
      text: 'abc',
      eol: 'LF',
      dirty: false,
    };
    let applies = 0;
    let saves = 0;
    const history: string[] = [];
    let n = 0;
    const session = new DocumentSession(
      {
        snapshot: () => document,
        apply: async changes => {
          applies++;
          document = {
            ...document,
            text: applyChanges(document.text, changes),
            version: document.version + 1,
            dirty: true,
          };
          session.changed();
          await afterApply?.();
          return true;
        },
        save: async () => {
          saves++;
          document = { ...document, dirty: false };
          session.changed();
          return true;
        },
        history: async direction => {
          history.push(direction);
        },
      },
      () => String(++n)
    );
    const messages: HostMessage[] = [];
    const panel = session.connect(m => messages.push(m));
    const hello = async () =>
      panel.receive({ kind: 'hello', instanceId: 'i', supported: [1] });
    const request = (id = 'r', version = 1): Request => ({
      protocol: 1,
      kind: 'request',
      sessionId: '2',
      requestId: id,
      method: 'document.edit',
      params: {
        generation: 'g',
        baseVersion: version,
        changes: [{ from: 1, to: 2, expected: 'b', insert: 'B' }],
      },
    });
    return {
      session,
      panel,
      hello,
      messages,
      request,
      current: () => document,
      applies: () => applies,
      saves: () => saves,
      history,
      native: (text: string) => {
        document = { ...document, version: document.version + 1, text };
        session.changed();
      },
    };
  }
  it('initializes without writing and attributes incremental changes to one request', async () => {
    const s = setup();
    await s.hello();
    expect(s.applies()).toBe(0);
    await s.panel.receive(s.request());
    expect(s.current().text).toBe('aBc');
    expect(s.messages[1]).toMatchObject({
      kind: 'event',
      method: 'document.changed',
      params: {
        fromVersion: 1,
        origin: { sessionId: '2', requestId: 'r' },
        changes: [{ from: 1, to: 2, expected: 'b', insert: 'B' }],
      },
    });
    expect(s.messages[2]).toMatchObject({
      ok: true,
      result: { version: 2, applied: true },
    });
  });
  it('deduplicates concurrent retries and rejects reused IDs with altered payloads', async () => {
    const s = setup();
    await s.hello();
    await Promise.all([
      s.panel.receive(s.request()),
      s.panel.receive(s.request()),
    ]);
    expect(s.applies()).toBe(1);
    await s.panel.receive({
      ...s.request(),
      params: { generation: 'g', baseVersion: 2, changes: [] },
    });
    expect(s.messages.at(-1)).toMatchObject({
      ok: false,
      error: { code: 'invalidRequest' },
    });
  });
  it('rejects stale versions and expected spans without changing source', async () => {
    const s = setup();
    await s.hello();
    s.native('xyz');
    await s.panel.receive(s.request());
    expect(s.messages.at(-1)).toMatchObject({
      ok: false,
      error: { code: 'staleVersion' },
    });
    await s.panel.receive(s.request('next', 2));
    expect(s.messages.at(-1)).toMatchObject({
      ok: false,
      error: { code: 'conflict' },
    });
    expect(s.applies()).toBe(0);
    expect(s.current().text).toBe('xyz');
  });
  it('fans native changes out and serializes competing panels', async () => {
    const s = setup();
    await s.hello();
    const other: HostMessage[] = [];
    const panel = s.session.connect(m => other.push(m));
    await panel.receive({ kind: 'hello', instanceId: 'j', supported: [1] });
    await Promise.all([
      s.panel.receive(s.request()),
      panel.receive({ ...s.request('other'), sessionId: '4' }),
    ]);
    expect(s.applies()).toBe(1);
    expect(other.at(-1)).toMatchObject({
      ok: false,
      error: { code: 'staleVersion' },
    });
    s.native('native');
    expect(s.messages.at(-1)).toMatchObject({
      kind: 'event',
      params: { snapshot: { text: 'native' }, origin: undefined },
    });
  });
  it('saves only after the declared revision and invalidates disposed or reloaded connections', async () => {
    const s = setup();
    await s.hello();
    await s.panel.receive({
      ...s.request('save'),
      method: 'document.save',
      params: { generation: 'g', afterVersion: 1 },
    });
    expect(s.saves()).toBe(1);
    await s.hello();
    await s.panel.receive(s.request());
    expect(s.messages.at(-1)).toMatchObject({
      ok: false,
      error: { code: 'staleSession' },
    });
    s.panel.dispose();
    s.native('closed');
    const count = s.messages.length;
    await s.panel.receive(s.request());
    expect(s.messages).toHaveLength(count);
    expect(s.applies()).toBe(0);
  });
  it('correlates errors for unsupported methods without applying anything', async () => {
    const s = setup();
    await s.hello();
    await s.panel.receive({
      ...s.request('unsupported'),
      method: 'document.unknown',
    });
    expect(s.messages.at(-1)).toMatchObject({
      kind: 'response',
      requestId: 'unsupported',
      method: 'document.unknown',
      ok: false,
      error: { code: 'unsupportedMethod' },
    });
    expect(s.applies()).toBe(0);
  });
  it('does not replay a cached response into a new session after reload', async () => {
    const s = setup();
    await s.hello();
    const first = s.panel.receive(s.request());
    const retry = s.panel.receive(s.request());
    await s.hello();
    await Promise.all([first, retry]);
    const welcomeIndex = s.messages.map(m => m.kind).lastIndexOf('welcome');
    expect(s.messages.slice(welcomeIndex + 1)).toEqual([]);
  });
  it('acknowledges an observed edit even when a native edit follows before apply resolves', async () => {
    const s = setup(() => s.native('aBc native'));
    await s.hello();
    await s.panel.receive(s.request());
    expect(s.messages.at(-1)).toMatchObject({
      ok: true,
      result: { version: 2, applied: true },
    });
    expect(s.current().text).toBe('aBc native');
  });
  it('deduplicates history and checks its version before touching the document', async () => {
    const s = setup();
    await s.hello();
    const request = {
      ...s.request('undo'),
      method: 'document.undo',
      params: { generation: 'g', afterVersion: 1 },
    };
    await Promise.all([s.panel.receive(request), s.panel.receive(request)]);
    expect(s.history).toEqual(['undo']);
    s.native('later');
    await s.panel.receive({
      ...request,
      requestId: 'redo',
      method: 'document.redo',
    });
    expect(s.messages.at(-1)).toMatchObject({
      ok: false,
      error: { code: 'staleVersion' },
    });
    expect(s.history).toEqual(['undo']);
  });
  it('retires queued mutations when the document session is disposed', async () => {
    const s = setup();
    await s.hello();
    const pending = s.panel.receive(s.request());
    s.session.dispose();
    await pending;
    expect(s.applies()).toBe(0);
  });
  it('waits for an already running edit before sending the reload snapshot', async () => {
    let release!: () => void;
    let entered!: () => void;
    const blocked = new Promise<void>(resolve => {
      release = resolve;
    });
    const started = new Promise<void>(resolve => {
      entered = resolve;
    });
    const s = setup(async () => {
      entered();
      await blocked;
    });
    await s.hello();
    const editing = s.panel.receive(s.request());
    await started;
    let welcomed = false;
    const reloading = s.hello().then(() => {
      welcomed = true;
    });
    await Promise.resolve();
    expect(welcomed).toBe(false);
    release();
    await Promise.all([editing, reloading]);
    expect(s.messages.at(-1)).toMatchObject({
      kind: 'welcome',
      snapshot: { text: 'aBc', version: 2 },
    });
  });
  it('finishes an edit already handed to VS Code on panel close and drops queued work', async () => {
    let release!: () => void;
    let entered!: () => void;
    const blocked = new Promise<void>(resolve => {
      release = resolve;
    });
    const started = new Promise<void>(resolve => {
      entered = resolve;
    });
    const s = setup(async () => {
      entered();
      await blocked;
    });
    await s.hello();
    const running = s.panel.receive(s.request());
    await started;
    const queued = s.panel.receive({
      ...s.request('save'),
      method: 'document.save',
      params: { generation: 'g', afterVersion: 2 },
    });
    s.panel.dispose();
    const count = s.messages.length;
    release();
    await Promise.all([running, queued]);
    expect(s.current().text).toBe('aBc');
    expect(s.saves()).toBe(0);
    expect(s.messages).toHaveLength(count);
  });
});

export const MAX_TEXT = 4 * 1024 * 1024;
export type Change = {
  from: number;
  to: number;
  expected: string;
  insert: string;
};
export type HistoryDirection = 'undo' | 'redo';
export type Snapshot = {
  uri: string;
  generation: string;
  version: number;
  text: string;
  eol: 'LF' | 'CRLF';
  dirty: boolean;
};
export type RpcError = {
  code:
    | 'invalidRequest'
    | 'unsupportedProtocol'
    | 'unsupportedMethod'
    | 'staleSession'
    | 'staleVersion'
    | 'conflict'
    | 'applyFailed'
    | 'unavailable';
  message: string;
};
export type Request = {
  protocol: 1;
  kind: 'request';
  sessionId: string;
  requestId: string;
} & (
  | {
      method: 'document.edit';
      params: { generation: string; baseVersion: number; changes: Change[] };
    }
  | { method: 'document.snapshot'; params: { generation: string } }
  | {
      method: 'document.save' | 'document.undo' | 'document.redo';
      params: { generation: string; afterVersion: number };
    }
);
export type Hello = { kind: 'hello'; instanceId: string; supported: number[] };
export type Result =
  | Snapshot
  | {
      generation: string;
      baseVersion: number;
      version: number;
      applied: boolean;
    }
  | { saved: boolean; version: number; dirty: boolean };
export type Response = {
  protocol: 1;
  kind: 'response';
  sessionId: string;
  requestId: string;
  method: string;
} & ({ ok: true; result: Result } | { ok: false; error: RpcError });
export type HostMessage =
  | { kind: 'handshakeError'; error: RpcError }
  | {
      protocol: 1;
      kind: 'welcome';
      instanceId: string;
      sessionId: string;
      snapshot: Snapshot;
    }
  | Response
  | {
      protocol: 1;
      kind: 'event';
      sessionId: string;
      method: 'document.changed';
      params: {
        snapshot: Snapshot;
        fromVersion: number;
        changes: Change[];
        origin?: { sessionId: string; requestId: string };
        history?: HistoryDirection;
      };
    }
  | {
      protocol: 1;
      kind: 'event';
      sessionId: string;
      method: 'document.status';
      params: { version: number; dirty: boolean };
    };

const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const id = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= 256;
const version = (v: unknown): v is number =>
  Number.isSafeInteger(v) && (v as number) >= 0;
const text = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= MAX_TEXT;
const keys = (v: Record<string, unknown>, allowed: string[]): boolean =>
  Object.keys(v).every(key => allowed.includes(key));
function changes(v: unknown): v is Change[] {
  return (
    Array.isArray(v) &&
    v.length <= 10000 &&
    v.every(
      c =>
        object(c) &&
        keys(c, ['from', 'to', 'expected', 'insert']) &&
        version(c.from) &&
        version(c.to) &&
        text(c.expected) &&
        text(c.insert)
    ) &&
    v.reduce((size, c) => size + c.expected.length + c.insert.length, 0) <=
      MAX_TEXT
  );
}
export function isHello(v: unknown): v is Hello {
  return (
    object(v) &&
    v.kind === 'hello' &&
    id(v.instanceId) &&
    Array.isArray(v.supported) &&
    v.supported.length <= 16 &&
    v.supported.every(version)
  );
}
export function hasRequestIdentity(v: unknown): v is {
  protocol: number;
  kind: 'request';
  sessionId: string;
  requestId: string;
  method: string;
} {
  return (
    object(v) &&
    version(v.protocol) &&
    v.kind === 'request' &&
    id(v.sessionId) &&
    id(v.requestId) &&
    id(v.method)
  );
}
export function isRequest(v: unknown): v is Request {
  if (
    !object(v) ||
    !keys(v, [
      'protocol',
      'kind',
      'sessionId',
      'requestId',
      'method',
      'params',
    ]) ||
    v.protocol !== 1 ||
    v.kind !== 'request' ||
    !id(v.sessionId) ||
    !id(v.requestId) ||
    !object(v.params) ||
    !id(v.params.generation)
  )
    return false;
  if (v.method === 'document.snapshot') return keys(v.params, ['generation']);
  if (
    v.method === 'document.save' ||
    v.method === 'document.undo' ||
    v.method === 'document.redo'
  )
    return (
      keys(v.params, ['generation', 'afterVersion']) &&
      version(v.params.afterVersion)
    );
  return (
    v.method === 'document.edit' &&
    keys(v.params, ['generation', 'baseVersion', 'changes']) &&
    version(v.params.baseVersion) &&
    changes(v.params.changes)
  );
}
export function isSnapshot(v: unknown): v is Snapshot {
  return (
    object(v) &&
    text(v.uri) &&
    id(v.generation) &&
    version(v.version) &&
    text(v.text) &&
    !v.text.includes('\r\n') &&
    (v.eol === 'LF' || v.eol === 'CRLF') &&
    typeof v.dirty === 'boolean'
  );
}
function isError(v: unknown): v is RpcError {
  return (
    object(v) &&
    [
      'invalidRequest',
      'unsupportedProtocol',
      'unsupportedMethod',
      'staleSession',
      'staleVersion',
      'conflict',
      'applyFailed',
      'unavailable',
    ].includes(String(v.code)) &&
    text(v.message)
  );
}
export function isHostMessage(v: unknown): v is HostMessage {
  if (!object(v)) return false;
  if (v.kind === 'handshakeError') return isError(v.error);
  if (v.protocol !== 1 || !id(v.sessionId)) return false;
  if (v.kind === 'welcome') return id(v.instanceId) && isSnapshot(v.snapshot);
  if (v.kind === 'event') {
    if (!object(v.params)) return false;
    if (v.method === 'document.status')
      return version(v.params.version) && typeof v.params.dirty === 'boolean';
    return (
      v.method === 'document.changed' &&
      isSnapshot(v.params.snapshot) &&
      version(v.params.fromVersion) &&
      changes(v.params.changes) &&
      (v.params.history === undefined ||
        v.params.history === 'undo' ||
        v.params.history === 'redo') &&
      (v.params.origin === undefined ||
        (object(v.params.origin) &&
          id(v.params.origin.sessionId) &&
          id(v.params.origin.requestId)))
    );
  }
  if (v.kind !== 'response' || !id(v.requestId) || !id(v.method)) return false;
  if (v.ok === false) return isError(v.error);
  if (v.ok !== true || !object(v.result)) return false;
  if (
    v.method === 'document.snapshot' ||
    v.method === 'document.undo' ||
    v.method === 'document.redo'
  )
    return isSnapshot(v.result);
  if (v.method === 'document.save')
    return (
      typeof v.result.saved === 'boolean' &&
      version(v.result.version) &&
      typeof v.result.dirty === 'boolean'
    );
  return (
    v.method === 'document.edit' &&
    id(v.result.generation) &&
    version(v.result.baseVersion) &&
    version(v.result.version) &&
    typeof v.result.applied === 'boolean'
  );
}

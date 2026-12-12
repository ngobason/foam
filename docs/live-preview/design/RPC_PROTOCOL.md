# Live Preview RPC protocol

Design for protocol version 1. Keep a discriminated union per direction with runtime checks before dispatch. Phase 2 implemented initialization and editing; Phase 03.1 adds document history. Unsupported methods return a typed error.

## Implemented through Phase 03.1

`shared/protocol.ts` is the executable contract: hello/welcome, snapshot/edit/save/undo/redo requests, correlated responses, changed and status events. Other methods remain design intent. Welcome carries protocol 1, instance/session IDs and a snapshot; capabilities are implicit in this fixed subset. An unsupported identifiable request receives a correlated typed error.

`document.undo` and `document.redo` take `{ generation, afterVersion }`, run in the document queue after prior input, and return an authoritative `Snapshot`. Events normally deliver the change first. The response snapshot also covers a missing event. The host checks that the bound document is active, open and at the declared version before dispatching the workbench command. Phase 03.2 removes the explicit group refocus to keep the caret in CodeMirror. Keyboard handlers stop propagation so one gesture cannot invoke both RPC history and workbench history. Workbench menu/palette history uses VS Code's custom text editor support directly.

For conservative recovery, `document.changed.params` contains `{ snapshot, fromVersion, changes, origin? }`. The full snapshot supplies generation, version, text, EOL and dirty metadata alongside the delta; idle projections can recover an event gap without guessing. Save metadata is delivered through `document.status` rather than a separate `document.saved` event. The snapshot URI is a string identifying the panel-bound document; no incoming request can select another URI. Structured URI descriptors are deferred until semantic/navigation operations need them.

Phase 03.4 adds optional `history: 'undo' | 'redo'` to the change event, sourced from VS Code's `TextDocumentChangeEvent.reason`. These events cannot acknowledge an in-flight panel edit. The metadata supports selection restoration when a panel recognizes its own previous edit. The result snapshot still covers missing change events, with ordinary selection mapping if history metadata is unavailable.

Text fields and snapshots are limited to 4 Mi UTF-16 units, change arrays to 10,000 entries and aggregate expected/insert text to 4 Mi units. Request IDs and other identifiers are limited to 256 characters. Each panel retains at most 10,000 request outcomes; reaching the limit rejects new requests instead of evicting mutation results. Unknown request fields are rejected. The Webview pauses with retained input when a request and its associated change have not completed within 15 seconds. These are foundation limits, not measured performance budgets.

## Planned extended contract

```ts
type Offset = number; // UTF-16 code units in an LF-normalized snapshot
type Span = { from: Offset; to: Offset }; // half-open
type Change = Span & { expected: string; insert: string };
type UriDto = {
  scheme: string; authority: string; path: string;
  query: string; fragment: string;
};
type Snapshot = {
  uri: UriDto; generation: string; version: number;
  text: string; eol: 'LF' | 'CRLF'; dirty: boolean;
};
type At = { generation: string; version: number; offset: Offset };
type Edit = {
  generation: string; baseVersion: number; changes: Change[];
};
type Hello = { kind: 'hello'; instanceId: string; supported: number[] };
type Envelope = { protocol: 1; sessionId: string };
type Request<M extends string, P> = Envelope & {
  kind: 'request'; requestId: string; method: M; params: P;
};
type Response<M extends string, R> = Envelope & {
  kind: 'response'; requestId: string; method: M;
} & ({ ok: true; result: R } | { ok: false; error: RpcError });
type RpcError = {
  code: 'unsupportedProtocol' | 'invalidRequest' | 'unsupportedMethod'
      | 'staleSession' | 'staleVersion' | 'conflict' | 'forbidden'
      | 'notFound' | 'tooLarge' | 'unsupportedMedia' | 'applyFailed'
      | 'cancelled' | 'unavailable' | 'internal';
  message: string;
  currentVersion?: number;
};
```

The host binds a session ID to the actual panel, the document URI, and a host-issued generation that changes when the underlying document is reopened or replaced. Hello carries a Webview instance ID. The host responds with a welcome containing the negotiated version, instance ID, session ID, snapshot, and supported capabilities. A version mismatch before session creation returns a handshake error. Ignore results from a superseded session. A panel can request a fresh snapshot after an event gap. Requests use unique IDs within a session. Duplicate mutations replay the recorded result only for the same method and payload. Keep mutation results for the session's retry lifetime. If the original outcome can no longer be determined, require reconciliation rather than replaying the mutation. Bound message sizes, arrays, string lengths, and concurrent lookups. Reject unsupported methods and malformed shapes before using their data.

## Panel to host requests

Ranges, expected substrings, and positions refer to the declared canonical version. Semantic lookups use that version. With local edits pending, defer requests requiring unpublished text or remap the request to an acknowledged snapshot where meaning is unchanged. URI-bearing results are structured descriptors. When a result grants an action, bind its short-lived reference to the session and authorized resource.

| Method | Parameters | Success result |
| --- | --- | --- |
| `document.snapshot` | `{ generation }` | `Snapshot` |
| `document.edit` | `Edit` with sorted, non-overlapping changes against one base | `{ generation, baseVersion, version, applied }`. `applied` distinguishes a document change from a no-op. |
| `document.save` | `{ generation, afterVersion }`, after all local typing has reached the host | `{ saved, version, dirty }` observed after VS Code completes the save. Save-time edits still arrive as events. |
| `document.undo`, `document.redo` | `{ generation, afterVersion }`, after prior typing is acknowledged | Implemented: authoritative `Snapshot`, plus normal document events. Active-document and version checks precede VS Code history dispatch. |
| `foam.complete` | `At & { trigger: 'explicit' \| 'typing' }` | `{ version, items: [{ label, kind, detail?, edit: Change }] }` with kind note/heading/block/tag. |
| `foam.hover` | `At` | `{ version, span, title, markdown?, target? } \| null`. Preview text remains untrusted content. |
| `foam.navigate` | `At & { action: 'open' \| 'createPlaceholder' }` | `{ outcome: 'opened' \| 'created' \| 'cancelled', target? }`. Host resolves target from the versioned source and revalidates before applying a source edit. |
| `foam.transclude` | `At` pointing to an embed | `{ version, target: UriDto, fragment?, markdown }`. Limit returned content and enforce cycle/depth limits. |
| `resource.resolve` | `At & { purpose: 'image' \| 'attachment' }` | `{ version, target: UriDto, webviewUrl?, mime? }` after scope and scheme validation. |
| `media.import` | `{ generation, baseVersion, insertion: Span & { expected: string }, mediaId, name, declaredMime, bytesBase64 }` | `{ mediaId, target, state: 'inserted' \| 'stored', version }`. An import that stored a file but failed insertion reports a recoverable stored state. Retrying the insertion reuses the recorded attachment. |

Select clipboard and transport byte limits before enabling media. Validate declared MIME against file signatures and allowlisted formats, bound encoded and decoded sizes, derive a safe filename, and use collision-safe creation. `mediaId` identifies a single import within the document session. Never accept arbitrary output paths. Save-driven export and external navigation have their own transport and idempotency scope.

## Host to panel events

- `document.changed` carries `{ generation, fromVersion, version, changes, eol, dirty, origin }`. `origin` is a correlated panel edit, undo, redo, or other host change. Correlate a panel origin only when the host can establish it. Send a snapshot if a delta cannot be mapped reliably. Text changes and snapshots are authoritative even if their response arrives later.
- `document.saved` carries `{ generation, version, dirty }` for the observed saved revision. `document.status` covers dirty metadata changes with no text delta. Save-time text edits arrive as `document.changed`. Version comparisons are scoped to a generation.
- `editor.reveal` carries `{ generation, version, span }` after host navigation requests a cursor reveal in a live panel. Compute the span from current target text and wait for its version before applying it.
- `session.invalidated` gives a reason such as document close or rename. Disconnect handlers when the panel is disposed. On reinitialization restore view state and retain a recovery copy of any unacknowledged edits. Reconcile against the new snapshot before replay.

## External channel

Candidate external navigation request `{ protocol, requestId, workspaceId, noteId, fragment? }` goes through an authenticated deployment transport. Verify the principal and workspace before resolving the note. Return a correlation ID and outcome without disclosing other workspace paths or file existence. Prefer opaque or workspace-relative note IDs. Validate origin for any window messaging and scope redirects to approved IDE endpoints. A versioned save event can carry workspace ID, note ID, revision identifier, and an idempotency key after a successful save. Choose transport, authentication, delivery/retry policy, and whether content is included during the deployment spike. See [external boundary ADR](../decisions/ADR-004-external-boundary.md).

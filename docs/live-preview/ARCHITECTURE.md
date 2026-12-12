# Architecture baseline

One VS Code `TextDocument` owns the note text and one Foam instance owns workspace semantics. Each panel maintains a CodeMirror 6 editing projection. Markdown on disk remains the sole persisted note document.

```mermaid
flowchart LR
  Native[Native Markdown editor] <--> Doc[VS Code TextDocument]
  View[CodeMirror 6 Webview] <-->|Versioned editor RPC| Host[Live Editor host]
  Host <-->|WorkspaceEdit and change events| Doc
  Disk[Workspace files] --> Ingest[Existing Foam ingestion]
  Doc -->|Open buffer snapshot| Ingest
  Ingest --> Core[Shared Foam workspace]
  Core --> Graph[Graph and Connections]
  Core --> Tags[Tag index and explorer]
  Host -->|Completion, links, note operations| Core
```

## Extension and module boundaries

Register `foam.livePreviewEditor` in the existing feature registry under `packages/foam-vscode/src/vscode/features/live-editor/`. Contribute an opt-in `*.md` selector with priority `option` and preserve the native editor. Pass the existing `Promise<Foam>` into the provider and await it for Foam operations. The provider owns panel subscriptions, CancellationToken handling, and document sessions. Document state follows the underlying text document lifecycle. Panel disposal releases only that panel's resources.

| Location | Responsibility |
| --- | --- |
| `index.ts` | Feature registration and context-owned disposables |
| `shared/` | Typed protocol, DTOs, runtime validation, LF UTF-16 coordinate conversion |
| `host/` | CustomTextEditorProvider, document queue, RPC dispatch, Foam integration, media, security, external routing |
| `webview/` | CodeMirror state, Markdown language extensions, cursor-aware decorations, widgets, interactions, and styles |

Keep `shared/` platform independent. Webview dependencies may use the DOM. They must exclude `vscode`, Node filesystem modules, and host services. Use one feature directory. Keep new protocol and UI code strict. In Phase 2, inspect the host's transitive legacy imports and test candidate TypeScript configurations before choosing how to enforce host strictness. esbuild transpilation alone provides no type check.

## Text, semantics, and rendering

The host accepts incremental edits into the authoritative document. Panels track an authoritative version and optimistic local changes. The host fans out versioned changes, including native edits, Undo/Redo, and save-time changes. VS Code owns save, dirty state, recovery, and history. See [document synchronization](design/DOCUMENT_SYNC.md) and the [history ownership decision](decisions/ADR-005-native-text-history.md).

Foam's Markdown parser supplies resource meaning, link and tag semantics, sections, blocks, and tasks. CodeMirror/Lezer supplies syntax ranges for editor presentation. Decorations and widgets render from the current Markdown and selection. A widget action that changes content emits an ordinary source edit. Shared fixtures exercise wikilinks, aliases, headings, tags, code, math, tasks, tables, and embeds in both parsers.

The [Phase 04.1 decoration engine](design/DECORATION_ENGINE.md) caches visible syntax independently of cursor activity and demonstrates strong emphasis with marks and delimiter replacements. Future block decorations that change vertical layout require a direct state provider; the inline viewport plugin cannot supply them.

Buffer-aware Markdown reads feed the existing indexing path so all downstream Foam views use the same resource. General DataStore IO remains filesystem-backed. See [live indexing](design/LIVE_INDEXING.md).

## Resource access and packaging

The host resolves URI-based completions, links, fragments, transclusion, and attachments. Use explicit source URI and version for editor operations. Serve approved assets through scoped `localResourceRoots` and `asWebviewUri`. Validate paths and messages, sanitize rendered output, and use a restrictive nonce-based CSP. Scope imports to allowed workspace roots and honor Workspace Trust.

Retain Yarn Classic, Lerna, and esbuild. Build the CodeMirror Webview separately from both extension hosts. Target `packages/foam-vscode/out/webviews/live-preview/` and keep Graph assets in `static/dataviz/`. Ensure dev, watch, release, and packaging builds include the UI after applicable clean steps. Bundle runtime dependencies locally and inspect the VSIX asset list.

## Partner integration

The internal Webview channel connects only the panel and extension host. A parent window's message to the IDE iframe requires an explicit bridge. Evaluate a workbench bridge, URI handler, and authenticated backend transport against the actual server. The deployment must authenticate the IDE session and enforce filesystem isolation. External inputs carry authorized workspace-relative note IDs rather than arbitrary paths or commands. Keep the optional save-driven external synchronization hook separate from typing and editor RPC. See [decision record](decisions/ADR-004-external-boundary.md).

## API references

- [VS Code custom editors](https://code.visualstudio.com/api/extension-guides/custom-editors) and [Webview security and lifecycle](https://code.visualstudio.com/api/extension-guides/webview#security)
- [VS Code browser extension hosts](https://code.visualstudio.com/api/extension-guides/web-extensions) and [CodeMirror decorations](https://codemirror.net/examples/decoration/)
- [OpenVSCode Server authentication](https://github.com/gitpod-io/openvscode-server#securing-access-to-your-ide) and [code-server reverse proxy documentation](https://coder.com/docs/code-server/guide/)

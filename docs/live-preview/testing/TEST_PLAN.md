# Test plan

Use [repository test conventions](../../dev/testing-conventions.md). Trace evidence to [product acceptance](../SPEC.md). Record command, commit, tool versions, fixture, outcome, and known limitations. Baseline runs and implementation evidence are separate entries.

| Level | Scenarios | Evidence |
| --- | --- | --- |
| Unit | DTO schema/version checks, malformed and oversized messages, LF/CRLF and UTF-16 ranges, stale and duplicate batches, pending edit composition and conflicts, media filename/signature validation, indexing generation and deletion guards | Deterministic `*.test.ts` assertions. Keep the protocol tests free of VS Code. LP-03–07. |
| Parser fixtures | Shared Markdown with wikilink aliases, fragments, headings, tags, frontmatter, code, math, tasks, tables, and embeds. Exercise malformed markup, nested ranges, and render-only selection changes. | Assert Foam semantic targets and CodeMirror syntax/decorations against the same input. LP-02–06. |
| Extension integration | Real TextDocument + WorkspaceEdit, simultaneous native/Webview changes, cache/read precedence, save-time link edits, Graph and Connections updates, rename/delete and discard, Trust and URI scheme handling | `*.spec.ts`, real VS Code for lifecycle and filesystem behavior and `@unit-ready` for appropriate adapter tests. LP-03–08. |
| UI | Open With and native reopen, cursor/IME/multiselection behavior, split panels, hover/completion and Ctrl/Cmd-click, widgets, task changes, clipboard/drop, undo routing, save commands, Auto-save, and reload/hot exit | `*.ui.ts` with Playwright in a real window. Check visible output and observed source. LP-01–07. |
| Regression and packaging | Existing Core and extension suites, native Markdown preview, Graph and Connections, note creation, both host builds and clean profile VSIX installation | Commands and pass/fail counts, VSIX inventory and smoke test. Verify engine minimum and pinned host. LP-08–09. |
| Security | Forged/malformed RPC, cross-session requests, unsafe Markdown/diagram content, URI schemes and local resource roots, untrusted workspace writes, oversized or misdeclared media, traversal and symlink cases, cross-workspace navigation | Assert rejection and preservation of valid content. Inspect CSP and packaged assets. LP-06–10. |
| Performance | Typing throughput, queue age, parse time, tag full-scan time, Graph payload and refresh work, editor-to-view latency. Compare several workspace sizes with Graph open and closed. | Record environment, fixture size, method, and raw measurements before setting budgets. LP-04–06. |
| Deployment | Installed extension on selected server host, auth and session isolation, iframe framing/origin/cookies, WebSockets, note routing, reconnect and duplicate saved-revision events | End-to-end tests with two isolated workspaces and a clean install. LP-09–10. |

Use upstream behavior as the control when a fixture triggers VS Code normalization or Foam-generated wikilink changes. Check exact file bytes where the host supports the chosen encoding and EOL convention. Capture runtime gaps rather than substituting mock tests for workbench behavior.

# Progress

| Work | Designed | Implemented | Verified |
| --- | --- | --- | --- |
| Phase 01.1 audit | Repository investigation | Audit report delivered and retained as [upstream evidence](UPSTREAM_ANALYSIS.md) | Static source paths, package definitions, and event flows verified at the audited commit. Architect accepted the audit. |
| Phase 01.2 foundation | Architecture, product scope, RPC, sync, indexing, and roadmap recorded | Project documentation and agent guidance | Frozen install, six-workspace build, extension compilation, and default VS Code unit command passed. Core and supplementary marked VS Code specs have documented baseline failures. See [validation record](testing/BASELINE_VALIDATION.md). |
| Phase 02.1 editor foundation | Accepted Phase 2 architecture and initialization/edit subset | Opt-in custom editor, CodeMirror Markdown surface, versioned incremental document edits, native notifications, save, conservative recovery, browser bundle and packaging | Accepted by the contributor based on the Phase 2 implementation report. Historical results below. |
| Phase 03.1 document synchronization | Existing RPC and TextDocument authority retained | VS Code history routing, ordered operations, acknowledgement and recovery fixes, lifecycle retirement | 15 additional unit cases, 4 targeted real-host cases and 2 UI cases pass on Windows. Ready for architect acceptance within the limitations below. |
| Phase 03.2 synchronization hardening | Phase 03.1 provisionally accepted | IME submission guard, exact acknowledgement matching, persistent conflict state, retryable Save and caret focus | 41 focused units, 4 real-host cases and 3 UI cases pass. Formal acceptance awaits manual IME and immediate-close review. |
| Phase 03.3 UAT fixes | Bounded batching with VS Code history and themed selection | Typing and deletion bursts, selection contrast, reload recovery fix | User reported passing Phase 03.2 manual UAT. Phase 03.3 passed 45 focused units, 4 real-host cases and 4 UI cases. |
| Phases 4–8 | Sequenced exit criteria in the [roadmap](ROADMAP.md) | Pending | Pending |

Phase 1 documentation and baseline evidence remain complete. Phase 2 is accepted. Phase 03.1 is implemented and verified on the tested Windows host; architect acceptance remains a review decision. Phase 4 has not started. The Phase 2 report below is retained as historical evidence, including its then-current follow-up list.

## Phase 02.1 implementation — 2026-12-10

`foam.livePreviewEditor` is registered through the existing feature registry, using its shared Foam initialization promise. The opt-in `*.md` contribution has priority `option`. Native Markdown remains available. CodeMirror uses Markdown parsing/highlighting, line numbers, selection, cursor, wrapping, scrolling, VS Code editor colors and font variables. Assets are local, with nonce-restricted scripts and no network access in the Webview. Inline styles are permitted for CodeMirror's generated styles.

`TextDocument` owns text, dirty state and persistence. A session lives until that document closes; disposing a panel releases its connection and listeners. The host serializes panel requests, validates generations, versions, expected text and UTF-16 ranges, and applies incremental `WorkspaceEdit` replacements. Native document changes notify every panel. Duplicate request IDs replay the recorded result only for identical payloads. The Webview has one submitted edit, composes later input into the changed span, handles either event/response ordering, and annotates incoming changes to prevent echoes. Ctrl+S waits for accepted input before requesting `TextDocument.save()`.

Conflicting input is retained in the editing surface and Webview state with its base snapshot. A visible message pauses submission and instructs the user to copy recovery text before reopening. Missing acknowledgement/change pairs time out after 15 seconds. There is no CodeMirror undo history and no custom Undo/Redo command routing.

Important implementation files are under `packages/foam-vscode/src/vscode/features/live-editor/{host,shared,webview}/`, with registration in `index.ts`. The extension manifest, feature registry, esbuild pipeline, watch command, release flow, packaging exclusions and Yarn lockfile also changed. No unrelated application source was changed.

### Validation results

Environment: Windows, Node 24.21.0, Yarn 1.22.22, TypeScript 5.9.3, Vitest 3.2.7; real-window tests used the installed VS Code 1.150.0 (`c1c08d4bc39acf595a956a93846b9cd257d466af`). Node 22 and the repository's pinned VS Code test version were not exercised.

| Check | Result |
| --- | --- |
| Dependency install | CodeMirror dependencies and lockfile saved. Registry access required sandbox escalation. Existing Nx/native lifecycle installs stalled; final cached add used `--offline --ignore-scripts`. No dependency lifecycle source was changed. |
| Root `yarn.cmd build` | Passed for all six workspaces, including Core portability, Node host, Browser Extension Host, Graph and Live Preview. Fresh run used `NX_DAEMON=false`, `NX_SKIP_NX_CACHE=true`; 13.99 s. |
| Extension `watch` | Windows nodemon startup rebuilt Graph, both hosts and CodeMirror and reached its waiting state. TypeScript/CSS paths are watched; an actual file-change restart was not exercised. |
| `yarn.cmd workspace foam-vscode compile` | Passed, including new runtime code, unit tests, integration spec and UI test. |
| `yarn.cmd workspace foam-vscode check:live-editor` | Passed with `strict: true` for the host, shared runtime/unit tests and separately the browser Webview. No diagnostic filtering or legacy-source changes. The UI test uses the repository compiler because its existing harness has strict errors. |
| Default extension `test:unit` | 422 passed, 2 skipped across 32 files; 21 new cases. Git's `usr/bin` was added to PATH for the existing reset script. The baseline Windows marked-spec discovery limitation remains. |
| Real Extension Host, new `provider.spec.ts` | 2 passed: generation survives closing the last panel, and real CRLF/Unicode incremental edits preserve exact saved file bytes and reject stale requests. Used an isolated workspace/profile and the existing Vitest VS Code pool. |
| Core `test:unit` | 1,577 passed, 24 failed, 1 skipped. Same `generate-link-references.test.ts` failures as Phase 1; no Core code changed. |
| Development UI smoke | Passed: opt-in open, source/clean-state display, Unicode editing, save and native change received in an existing split panel. |
| Final installed-artifact UI smoke | Passed in 10.90 s: additionally saved and reopened the note. The harness launched `.agent/installed-extensions/foam.foam-vscode-0.51.0` as its development extension, so it exercised VSIX-installed files rather than checkout bundles. This is not a separate ordinary-profile GUI launch. |
| Clean output → `package` | Passed. Packaging's `vscode:prepublish` strictly checks and rebuilds both hosts, CodeMirror and Graph after `clean`. Final VSIX: 23 files, 1.29 MB. |
| Archive and isolated installation | Both host bundles, `out/webviews/live-preview/editor.{js,css}`, and all three `static/dataviz` files present. Scratch caches/screenshots absent. CLI installation succeeded and listed `foam.foam-vscode@0.51.0`. |
| Lint | Blocked before analysis: Windows Application Control rejected `@oxlint/binding-win32-x64-msvc/oxlint.win32-x64-msvc.node`, including an escalated extension-only retry. This is an environment blocker, not a clean lint result. |
| Formatting and patch whitespace | New feature files formatted with repository Prettier; `git diff --check` passed. |

Final artifact: `packages/foam-vscode/foam-vscode-0.51.0.vsix`, SHA-256 `1E546C2A41FDAB919B9DDFF8731D0A260E129F2E75F99192C974490F40E0A1A2`. Local transcripts and isolated profiles are in ignored `.agent/phase2-*` and `.agent/installed-*`. The installed-artifact screenshot is under `packages/foam-vscode/out/ui-test-results/live-editor/`. These are generated evidence, not source. No commit, push, PR, publish or release was performed; pre-existing `AGENTS.md` edits and Phase 1 documents were preserved.

The sandboxed GUI launch failed before activation because of Windows AppContainer ACL access; the approved unsandboxed run succeeded. Early tests caught request numbering, adjacent-range validation, recovery-message retention, unsupported-method correlation and document-session lifetime errors; their regression expectations were retained. One intermediate extension run also showed an unrelated preview-test failure that did not recur in subsequent complete runs. The complete upstream E2E/marked-spec suites were not rerun; their Phase 1 findings remain separate.

### Windows launch and manual checks

From PowerShell in `D:\DACN\foam`, use Node 22 via `nvm use` if installed, then:

```powershell
yarn.cmd
yarn.cmd build
code.cmd --new-window --extensionDevelopmentPath="D:\DACN\foam\packages\foam-vscode" --user-data-dir="D:\DACN\foam\.agent\manual-user" --extensions-dir="D:\DACN\foam\.agent\manual-extensions" "D:\path\to\your\foam-workspace"
```

For VSIX testing instead of development mode:

```powershell
yarn.cmd workspace foam-vscode package
code.cmd --user-data-dir="D:\DACN\foam\.agent\manual-user" --extensions-dir="D:\DACN\foam\.agent\manual-extensions" --install-extension="D:\DACN\foam\packages\foam-vscode\foam-vscode-0.51.0.vsix" --force
code.cmd --new-window --user-data-dir="D:\DACN\foam\.agent\manual-user" --extensions-dir="D:\DACN\foam\.agent\manual-extensions" "D:\path\to\your\foam-workspace"
```

1. Open an existing `.md` file. Run **View: Reopen Editor With... → Foam Live Preview**. Verify selection, scrolling and Markdown highlighting.
2. With a disposable fixture containing YAML, Vietnamese text, emoji, trailing spaces and CRLF, record `Get-FileHash`, open and close without editing, then compare the hash. Initialization/CRLF preservation were automated; the full close-and-hash GUI sequence remains a manual check.
3. Type into CodeMirror, press Ctrl+S, reopen with **Text Editor**, then reopen with **Foam Live Preview**. Confirm the exact text persists. This save/reopen path was automated.
4. Split the editor, reopen one group with **Text Editor**, and edit it. Confirm the existing CodeMirror panel changes. This path was automated.
5. Run the new UI test with `yarn.cmd workspace foam-vscode test:ui src/vscode/features/live-editor/live-editor.ui.ts` on a machine able to download/launch the pinned host. The local evidence used an ignored configuration selecting installed VS Code 1.150.0 instead.

### Phase 3 limits and follow-up

- No advanced rebase: a native edit while input is in flight pauses submission, even when a more advanced reconciler could prove the edits disjoint. Copy retained text before closing a conflicted panel. Webview `setState` supports reload recovery; crash durability of input that never reached VS Code and recovery after permanently closing a panel are not guaranteed.
- Undo/Redo routing, history grouping, Auto-save races, save-time Foam wikilink hooks, hot exit, rename/delete, IME, caret restoration and concurrent typing in multiple real panels remain unverified. Do not infer them from the basic split-panel smoke.
- `WorkspaceEdit` has no caller-supplied version precondition. Version/range checks and post-apply text comparison reject observed conflicts; native-edit races during the apply await need Phase 3 stress coverage.
- Wire snapshots/fields are bounded at 4 Mi UTF-16 units, change arrays at 10,000 entries and aggregate expected/insert text at 4 Mi units. Sessions retain at most 10,000 request outcomes rather than evicting and risking duplicate mutation. Reopen after saving/copying if the session limit is reached. Memory/latency and large documents have not been benchmarked.
- Changed events currently include a full authoritative snapshot alongside an incremental delta. Pending typing uses a minimal contiguous changed span. The URI is a bound document string, and save metadata uses `document.status`; these implemented subset choices are recorded in the protocol design. Optimize only after synchronization behavior is established.
- Foam semantics, dirty-buffer indexing, rich rendering, media and external integration remain out of scope. The shared Foam promise is only awaited for initialization in this phase.

## Phase 03.1 implementation — 2026-12-10

The existing editor and document queue remain in place. Undo/Redo requests wait for pending input and use VS Code history after active-document and version checks. Keyboard commands stop propagation to prevent a second workbench invocation. Palette/menu history continues through VS Code's custom text editor support. Save requests share the ordered operation queue; Auto-save and Foam's existing save hooks remain unchanged.

An own change records its accepted version independently of later native changes, so delayed acknowledgements no longer cause false conflicts. Duplicate responses cannot enter a reloaded session. Reload waits for running operations, and disposal retires queued requests and prevents late panel initialization. The adapter rechecks the base version and expected ranges at the I/O boundary.

Recovery retains submitted input, subsequent typing, acknowledged unsaved text, the original conflict base and the last known saved source. Repeated reloads cannot silently turn a conflict into a replacement edit. After a host restart, recovery resubmits only against an unchanged saved source; changed disk content stays paused with retained text. Dirty flags can lag content events, so saved-source tracking uses save/status outcomes. Recovery uses ordinary incremental edits, with no CRDT, OT, independent CodeMirror history or new Foam instance.

### Validation

Environment remains Windows, Node 24.21.0, Yarn 1.22.22, TypeScript 5.9.3 and VS Code 1.150.0. Node 22 and the pinned test host were not exercised. Local logs and isolated launch configurations are in ignored `.agent/phase3-*`; screenshots remain in extension build output.

- Default extension `test:unit`: **437 passed, 2 skipped**, including 15 additional synchronization cases. Tests reproduced acknowledgement ordering, repeated-reload overwrite, dirty-state recovery and save-metadata bugs before fixes. The Windows marked-spec discovery limitation remains unchanged.
- `check:live-editor`: both strict host/shared and browser checks passed. Extension `compile` passed, including host and UI tests.
- Extension `build`: Node host, browser host and CodeMirror bundles passed. Root builds, full monorepo/Core/marked-spec suites and VSIX packaging were not rerun. The recorded upstream failures remain the comparison baseline, not newly resolved failures.
- Targeted real-host `provider.spec.ts`: **4 passed**. Covers early disposal, generation lifetime, exact CRLF/Unicode disk bytes, stale requests, real two-panel contention, duplicate delivery and native edits. VS Code and its extension host exited 0; PowerShell's redirected wrapper reported 1 with unrelated host stderr warnings. The initial sandbox launch reproduced the known AppContainer ACL failure; isolated unsandboxed launches ran the tests.
- Targeted development UI: **2 passed** in 25.69 s. Covers keyboard and palette Undo/Redo, history across two Live Preview panels and a native editor, explicit save, exact CRLF bytes with Foam reference generation, Auto-save, Webview reload and unsaved text recovery across window reload. This is checkout-bundle evidence; the Phase 2 installed-artifact test was not repeated.
- Repository formatting and `git diff --check` passed. Lint was not rerun because the recorded Windows Application Control blocker remains; no new clean lint claim is made.

The real-window test caught double Undo from shortcut propagation and verified its correction. The reload test showed a new host initially opening saved text rather than restoring the dirty source in the observed interval. Retained state plus the matching saved-source precondition now restores that text through a normal document edit. This verifies text recovery, not preservation of the previous process's undo stack or a claim that VS Code backup alone restored it.

### Limits and remaining manual checks

- Concurrent unaccepted edits still pause, including disjoint edits and save hooks that race with later typing. Copy retained text before closing a conflicted panel. There is no automatic conflict merge. Missing acknowledgements still pause after 15 seconds; reload can reconcile a known submitted snapshot.
- Undo steps follow submitted batches. Historical caret/selection restoration and cross-batch typing coalescing are not implemented; current selections map through incoming edits. Recovery after a host restart creates a new edit and cannot reconstruct the old process's history.
- Window reload and Webview reload were exercised; process crashes, permanent panel closure, shutdown/hot-exit variants, rename/delete, IME composition and rapid focus switching remain manual checks. Unsubmitted text depends on Webview state durability. A native/workbench save or Undo can precede input still in transit; later input remains dirty or retained on conflict, rather than being included retroactively.
- Recheck Ctrl+Y, caret placement, IME and focus changes on a disposable note; close/reopen and OS restart with unsaved input; verify native edits made while the host is down produce a paused recovery panel. macOS/Linux, the pinned VS Code version, Node 22 and server hosts remain unverified. The existing size/request limits and unmeasured large-document costs remain.

**Acceptance status:** Phase 03.1 is ready for architect acceptance for the tested Windows scope. Broader lifecycle/platform coverage and historical selection behavior are explicitly unclaimed. No Phase 4 rendering, commits, pushes, PRs or VSIX rebuild occurred. Existing contributor changes and the Phase 2 report were preserved.

## Phase 03.2 review — 2026-12-10

- A conflicted draft could be resubmitted on host restart if the old saved source still matched. Persist the conflict explicitly and require manual recovery when the new host has different text. A dropped acknowledgement alone remains recoverable on reload.
- An acknowledgement could retire a batch against a later native revision. Match the submitted base and generation and the exact observed revision. A failed Save or history request shows a retryable notice when the panel is synchronized. Stale requests with divergent local input keep the conflict and draft.
- Intermediate IME text was submitted as ordinary edits. Checkpoint it locally, defer incoming messages during composition, and flush after CodeMirror has processed composition end. Removed the explicit focus change from history routing after the window test showed it moved focus out of CodeMirror.
- Closed documents cannot initialize new panels. A targeted test confirms that closing a panel drops queued work and sends no reply for work already handed to VS Code. Native rename and delete needed no custom file handling.

On Windows with installed VS Code 1.150.0, **41 focused unit tests, 4 real-host tests and 3 UI tests passed**. Strict host/shared and Webview typechecks, extension compilation, and Node/browser/Webview builds passed. The UI exercised clean open/close with exact CRLF source bytes, synthetic composition with Vietnamese text, rename and save to the new path, dirty close with explicit discard, clean delete, keyboard and palette history with CodeMirror focus, Auto-save, Foam save hooks and reload. The synthetic test covers event wiring and commit timing. It does not exercise the Windows IME. PowerShell may report a nonzero wrapper status when redirecting host stderr. The targeted host suite and Electron exited successfully. Existing upstream baseline suites and VSIX packaging were outside this run.

Manual acceptance checks on a disposable CRLF Markdown note:

1. Enable Windows Vietnamese Telex. Type `Tieengs Vieetj` and confirm the committed text is `Tiếng Việt`. Use a language bar or IME that shows preedit if available. In a split native editor, check that preedit stays local, committing converges both views, and cancelling a candidate leaves no host edit. Undo and redo the committed text, then type at the resulting caret and save.
2. With Auto-save off, type rapidly and immediately close or reload. When VS Code shows a dirty prompt, choose Cancel, then Save and reopen to verify the saved text. Also try a Webview reload during composition or immediately after a paste and compare the retained text against the native buffer. A permanently closed panel can lose input that has not reached VS Code. This is the highest remaining risk because the host may still consider the document clean. A crash can also drop Webview state.
3. Rename a dirty note in Explorer, then verify its accepted text is available at the new path and the old path is not recreated. On a throwaway copy, test dirty delete and external rename/delete, including the native prompt or Save As path. The automated cases cover a clean rename and clean delete.
4. Repeat rapid Undo/Redo while switching groups and verify the intended document alone changes. Historical selection restoration is not implemented. Focus retention and text history passed. Other platforms and the pinned test host remain unverified.

**Acceptance:** Automated checks support Phase 3 on the tested Windows scope. Keep formal acceptance conditional on the IME and immediate-close manual checks and explicit acceptance of the pre-host close/crash limit.

## Phase 03.3 UAT fixes — 2026-12-12

The user reported that manual UAT on Phase 03.2 passed for Vietnamese input, native and custom editor synchronization, Auto-save, immediate closure, reload, rename and delete. This is user-reported evidence from before the batching change.

- Group ordinary insertions and same-direction deletion after 120 ms idle, capped at 200 ms per burst. Save, Undo/Redo, cursor and selection movement, focus loss and input-kind changes release the burst. Paste and completed IME input submit promptly subject to any earlier in-flight edit. Each burst still uses VS Code's WorkspaceEdit history. Stable WorkspaceEdit metadata has no undo-stop options for this provider.
- Use VS Code editor selection backgrounds and foregrounds for focused and unfocused selections. The rules override CodeMirror's focused lavender default, and selected syntax tokens use the selection foreground.
- Fixed a reproduced reload bug where an accepted insertion could survive even though the pending deletion returned the local text to its original value. Recovery now compares visible text with both the original base and the submitted text.

Windows validation on installed VS Code 1.150.0 and Node 24.21.0 passed **45 focused unit tests, 4 real-host tests and 4 UI tests**. Strict Live Preview host/shared and Webview checks, extension compilation, Node/browser/Webview bundles, formatting and patch whitespace passed. The UI verified one-step Undo/Redo of a rapid word, cursor and grouped-deletion boundaries, selected text and background contrast of at least 4.5:1 in focused and unfocused Default Dark Modern and Default Light Modern, plus the existing save, reload and lifecycle cases. The grouping and contrast case was rerun with its stronger assertions after the full targeted UI run. The real-host runner logged a passing suite and Electron exit 0 despite PowerShell's stderr redirect exit status. No unrelated suite or VSIX packaging was run.

**Manual retest:** With a disposable note, type a rapid short word, pause, type again, and try Undo and Redo. Repeat with cursor movement, Backspace, paste and Vietnamese Telex. In a split view, verify committed text in the native editor and the saved bytes after Auto-save. Repeat immediate close by keyboard and tab button, and reload immediately after typing. Select plain and highlighted Markdown in Dark Modern and Light Modern, then move focus to the Explorer.

**Recommendation:** Accept Phase 3 for the tested Windows scope once the short post-change manual retest passes. Longer typing can span several VS Code undo steps. A native workbench action can race buffered input, and permanent close or crash before host acceptance can still lose local text. The cap bounds the added foreground batching delay before the existing host queue. These limits and the lack of historical caret restoration remain part of acceptance.

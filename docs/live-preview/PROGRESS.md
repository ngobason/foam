# Progress

| Work | Designed | Implemented | Verified |
| --- | --- | --- | --- |
| Phase 01.1 audit | Repository investigation | Audit report delivered and retained as [upstream evidence](UPSTREAM_ANALYSIS.md) | Static source paths, package definitions, and event flows verified at the audited commit. Architect accepted the audit. |
| Phase 01.2 foundation | Architecture, product scope, RPC, sync, indexing, and roadmap recorded | Project documentation and agent guidance | Frozen install, six-workspace build, extension compilation, and default VS Code unit command passed. Core and supplementary marked VS Code specs have documented baseline failures. See [validation record](testing/BASELINE_VALIDATION.md). |
| Phase 02.1 editor foundation | Accepted Phase 2 architecture and initialization/edit subset | Opt-in custom editor, CodeMirror Markdown surface, versioned incremental document edits, native notifications, save, conservative recovery, browser bundle and packaging | Accepted by the contributor based on the Phase 2 implementation report. Historical results below. |
| Phase 03.1 document synchronization | Existing RPC and TextDocument authority retained | VS Code history routing, ordered operations, acknowledgement and recovery fixes, lifecycle retirement | 15 additional unit cases, 4 targeted real-host cases and 2 UI cases pass on Windows. Ready for architect acceptance within the limitations below. |
| Phase 03.2 synchronization hardening | Phase 03.1 provisionally accepted | IME submission guard, exact acknowledgement matching, persistent conflict state, retryable Save and caret focus | 41 focused units, 4 real-host cases and 3 UI cases pass. Formal acceptance awaits manual IME and immediate-close review. |
| Phase 03.3 UAT fixes | Bounded batching with VS Code history and themed selection | Typing and deletion bursts, selection contrast, reload recovery fix | User reported passing Phase 03.2 manual UAT. Phase 03.3 passed 45 focused units, 4 real-host cases and 4 UI cases. |
| Phase 03.4 history and interaction | VS Code text history retained | Prompt input transport, verified selection restoration, edge drag and themed selection | Real-window timing and Phase 3 acceptance limits below. |
| Phase 03.5–03.7 selection, history research and final validation | ADR-005 retained; semantic grouping deferred with user approval | Selection rendering fix, mouse regressions, isolated research and packaging exclusions | 48 focused units, 5 real-host cases; UI 8/9 in full run and remaining case passed on unchanged retry. Selection UAT 9/9. |
| Phase 03.8 functional acceptance | Final Windows acceptance review | No production changes required by acceptance | Final manual UAT 8/8 user-reported; architect approves functional acceptance within recorded limits. Git closure pending. |
| Phases 4–8 | Sequenced exit criteria in the [roadmap](ROADMAP.md) | Pending | Pending |

Phase 1 documentation and baseline evidence are complete. Phase 2 is accepted. Phase 3 is functionally accepted for the tested Windows scope, subject to the documented limitations and approved ADR-005 trade-off. Local commit and remote checkpoint verification remain pending. The reports below preserve each phase's results and follow-up list.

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

## Phase 03.4 history and editor interaction — 2026-12-12

The user's Phase 03.3 retest found unsatisfactory grouping, sluggish drag, a selection cutoff outside the text area, and visible synchronization lag. Immediate close and reload passed in that retest. Backspace, paste, and Vietnamese IME retests were deferred.

- The reviewed local checkpoint on `feat/live-preview` is `78c043533c7388852c9bdbc8e2eb8729accdf988`. It preserves the accumulated Phase 1 through Phase 03.3 work.
- The 120 ms idle and 200 ms cap coupled synchronization to undo boundaries. In the real host, two adjacent CodeMirror insertions formed one CodeMirror Undo. Sending its inverse as a WorkspaceEdit added a third native history element. Native Undo then restored both letters, and the next native Undo removed one letter. VS Code remains the sole text history owner. [History decision and alternatives](decisions/ADR-005-native-text-history.md)
- The projection now submits immediately when idle. One in-flight edit still waits for both the observed change and its exact acknowledgement, with later input coalesced under backpressure. Native edits, competing panels, and save hooks still use the authoritative change stream. Later input can supersede a queued Undo/Redo. Conflicting in-flight history retains the draft.
- Focused drag previously created selection marks in the highlighted text DOM and ran the synchronization update listener. Stock CodeMirror already extended a drag into empty space inside the iframe. At the outer edge, the pointer could leave the iframe before reaching CodeMirror's 6 px autoscroll zone. The focused selection now uses the browser foreground with CodeMirror's themed background. A 12 px margin outside the scroller lets the built-in handler receive drags over the scroller edge. Inactive selections retain themed foreground and background. The instrumented drag produced zero document-edit requests.
- On a matching, positively identified native Undo/Redo event, the focused preview can restore its recorded caret or selection from a recent own edit. Foreign changes and unrecognized transitions invalidate the records, so other cases use incremental position mapping.

### Synchronization measurements

Windows VS Code 1.150.0, Node 24.21.0 for the runner, and a checkout development build. In each build, a Playwright split window showed a native and a Live Preview editor on the same short Markdown file. The probe sent 12 single-character inputs in each direction, waiting for Auto-save and exact disk text after each one. Auto-save was set to 500 ms. Temporary bundle instrumentation used `performance.timeOrigin + performance.now()` at renderer input, CodeMirror update, message edges, WorkspaceEdit call/return, and host document change and save. Mutation observers marked visible text in each editor DOM. These measurements time DOM updates and host events. They sample the idle edit path on this machine.

| Stage (ms, median) | Phase 03.3 checkpoint | Phase 03.4 |
| --- | ---: | ---: |
| Live Preview input to its local DOM | 1.3 | 1.5 |
| CodeMirror change to outbound edit post | 127.7 | 0.1 |
| Edit post to host receipt | 0.9 | 0.4 |
| WorkspaceEdit call to authoritative change event | 4.4 | 3.7 |
| WorkspaceEdit call to promise resolution | 10.0 | 7.4 |
| Live Preview input to authoritative change event | 135.7 | 7.0 |
| Authoritative change event to native editor DOM | 14.7 | 5.5 |
| **Live Preview input to native editor DOM** | **149.3** | **13.1** |
| Native input to its local DOM | 11.6 | 12.6 |
| Native input to authoritative change event | 0.7 | 1.2 |
| Native change fan-out to Webview receipt | 14.9 | 14.5 |
| **Native input to Live Preview DOM** | **16.9** | **17.2** |
| Auto-save after a Live Preview authoritative change | 525.7 | 532.0 |
| Auto-save after a native authoritative change | 531.1 | 526.8 |

End-to-end ranges were 137.7–166.4 ms before and 7.9–33.5 ms after for Live Preview to native. Native to Live Preview ranged 13.5–27.5 ms before and 11.1–39.7 ms after. WorkspaceEdit may resolve after the change event, and the native renderer can update before the Webview receives the echo. Medians across stages should be read independently.

### Validation and remaining limits

The strict Live Preview host and browser checks, extension compilation, all three extension bundles, Prettier and patch whitespace checks, **48 focused units**, **5 targeted real-host cases**, and **6 real-window UI cases** passed. The final UI run used the uninstrumented checkout bundles. It covered the Edit menu, keyboard and native history, splits, both themes, drag and edge scroll, synthetic composition, clipboard actions, Foam reference generation, Auto-save, immediate close, reload, and exact saved CRLF source. The offline dependency install encountered a Windows Yarn cache permission error. Existing workspace dependencies were sufficient for the builds and checks.

The drag trace observed continuous scroll increments with a held pointer beyond the scroller. Chromium occasionally scheduled those increments about one second apart in the automated window. The test allows for that timer throttling. Perceived drag smoothness remains a foreground manual check. An immediate close shortcut in an earlier run left a visible dirty tab without opening the prompt. The UI case checks the retained text if this happens and completes the close through the workbench.

VS Code Undo steps follow accepted WorkspaceEdits. Typing or deletion can span several steps, and gestures can share an edit under backpressure. Historical selections are bounded and panel-local. A workbench action can reach VS Code before an edit in transit. Conflicted drafts stay visible for recovery. A permanent close or crash before host acceptance can still lose input. Large notes and long sessions retain the existing full-snapshot event cost and 10,000-request session limit. The timing probe used a small note. The UI IME test simulated composition events, so the Windows Vietnamese IME still needs a manual pass.

### Manual retest

1. Launch the checkout's Extension Development Host and open a disposable Markdown note with Auto-save off. Open Foam Live Preview in one group and the Text Editor for the same note in a second group. Type a short word quickly, pause at least half a second, then type again. Compare Undo/Redo step by step with the keyboard, the Edit menu and the native pane. Move the caret, repeat Backspace and Delete, paste, cut, and replace a selection. Verify both views show the same source at each step and the originating focused preview restores the selection when undoing its own replacement.
2. With Windows Vietnamese Telex, compose `Tieengs Vieetj` to produce `Tiếng Việt`. Cancel a preedit once, then commit it. Watch the native pane during composition and after commit. Undo, redo, and type at the restored caret.
3. In Default Dark Modern and Default Light Modern, drag across plain and highlighted text, past the end of a short line, and into the blank area below the last line. On a note longer than the viewport hold the drag past the scroller bottom, then release. Confirm that the highlight follows the pointer, scrolling extends the selection, and the clean note stays clean.
4. Enable Auto-save with a 500 ms delay and save a note containing a wikilink whose reference Foam generates. Compare disk bytes with the shared source. With Auto-save off, repeat immediate close by shortcut and tab button, then immediate window reload after another edit. Check the dirty prompt or recovered text before editing further.

**Recommendation.** Keep full Phase 3 acceptance open until the manual retest passes and the architect explicitly accepts native WorkspaceEdit boundaries or selects a supported way to provide coarser grouping.

## Phase 03.5 selection rendering — 2026-12-12

Windows UAT reported missing single-line highlights, partially visible multiline selections, and sluggish drag. The earlier UI tests could find a correctly styled selection marker even when another layer covered it.

In the installed Windows VS Code 1.150.0 Webview, a real drag selected offsets 1–5 of `alphabet river` in both Dark Modern and Light Modern. The controlled reproduction supplied opaque theme values for `editor.lineHighlightBackground`, since the stock themes in the test profile exposed a transparent active line. CodeMirror's selection background rectangle existed at the expected location, with its layer at `z-index: -2` and the content at `auto`. `drawSelection()` made the native selection background transparent. The opaque active line above the drawn rectangle hid the fill. Both themes showed 0% change in the sampled selection strip. Making only the active-line background transparent revealed the selection in 100% of the sampled strip without changing the selected text or geometry.

The same mouse-generated selection stayed obscured after disabling the custom scroller and outer layout overrides and neutralizing the native foreground rule. A minimal CodeMirror configuration with line wrapping and `drawSelection()`, with the inactive foreground decoration and active-line extension removed, rendered the same selected range visibly. This isolates the failure to the active-line paint above the drawn selection.

The CSS now makes the active-line fill transparent while a drawn selection exists. A collapsed selection restores the themed line fill. CodeMirror continues to handle mouse selection and edge scrolling. The partial-word test now checks actual rendered pixels in addition to selected text. A temporary Webview RPC counter observed zero edit posts for the real drag matrix in both themes, and the test verifies unchanged file bytes, dirty state and authoritative change events.

The Webview build, strict Live Preview typechecks, extension compilation and 48 focused unit tests passed. The six existing UI cases passed with the stronger autoscroll assertion. Both new theme cases passed in the focused clean-bundle rerun. An earlier combined run left the initial Light-theme drag collapsed after screenshot capture. The test now restores Webview focus after capture and requires the exact range and painted pixels.

**Manual retest.** Open a short disposable note in Foam Live Preview. In Dark Modern and Light Modern, drag forward and backward across part of a word and then across multiple lines. Focus the Explorer and check that the selection remains visible. Drag beyond the right end of a line, below the last line, and past the bottom edge of a long note while holding the button. Confirm the highlight follows the pointer and the note stays clean. Repeat in the theme and active-line settings from the original UAT.

The controlled reproduction explains selection occlusion with an opaque active line. Foreground drag responsiveness on the user's machine still needs manual verification. Background Chromium timer throttling remains observable in automated edge-scroll tests. Phase 3 acceptance remains open under the Phase 03.4 history and manual UAT criteria.

## Phase 03.5b horizontal empty space — 2026-12-12

The architect accepted the active-line CSS correction. The user reports eight passing manual selection cases and one remaining failure involving horizontal empty space.

The reported selection-extension failure did not reproduce in the installed Windows VS Code 1.150.0 Webview. Real mouse input held the button from inside a short line, moved to 30 CSS pixels inside the scroller's right edge, then moved vertically down and up at that same horizontal position. With an anchor at offset 3 in `alphabet river`, the head advanced to 14, 28, and 39 at the ends of the first three lines. It returned to 28 and 14 on reversing direction. Moving through the final visual row of a wrapped line advanced it to offset 376. A backward drag from offset 377 produced heads 376, 39, 14, then 39 on reversing again. DOM ranges, selected text and the directly inspected CodeMirror state agreed at each stop.

The identical real-mouse sequence passed after reconfiguring the editor with only line wrapping and `drawSelection()`. The Live Preview content was 902.4 CSS pixels wide and the minimal editor's content was 922.4 pixels wide after gutter removal. Right-side hit testing reached `.cm-line` in both, with `pointer-events: auto`. The scroller and content covered the tested empty area. Both paths recorded zero document-edit RPCs.

On the initial horizontal movement within one line, the selection rectangle ends at the last text character even though the pointer is farther right. Its measured right edge matched the text-end caret within 3 CSS pixels. Continuing vertically selects the intervening text and line breaks. The minimal editor behaved identically. This observed paint boundary alone does not establish the cause of the user's remaining failure.

This phase adds a targeted UI regression and corrects its coordinate helper to use the caret's visual row for wrapped lines. The accepted production CSS and editor behavior require no change on this evidence. Local screenshots are retained in `.agent/phase-03.5b-evidence/`, including same-line and multiline states for both configurations.

Validation passed the instrumented Live Preview/minimal-editor comparison, then four targeted UI cases against the restored clean bundle in 36.01 s, covering horizontal drags, both themes and existing edge autoscroll. Extension compilation, formatting and patch checks passed. The implementation diff is `.agent/phase-03.5b-review.patch`. Production source was not changed in this phase.

**Manual reproduction.** Use a disposable note with these three lines and no blank lines between them.

```text
alphabet river
second bridge
third bank
```

Press within `alphabet` immediately after `alp`, hold the left button, and move horizontally to a point well beyond `river` while staying inside the viewport. The selected text should be `habet river`. Keep holding and move vertically at that same horizontal position to the second and third lines. The selection should include text through `bridge`, then through `bank`. Move back up to shrink it. Repeat from the last line upwards and with a long wrapped line inserted before it. If this differs locally, record the note text, theme, editor width, zoom/font settings, pointer path and selected text after releasing the button, along with whether the missing extension concerns selected characters or the empty-area fill.

## Phase 03.6 history architecture feasibility — 2026-12-12

The contributor now reports **all nine selection UAT cases passing**, including the behavior compared against minimal CodeMirror in Phase 03.5b. Undo/Redo grouping remains the unresolved UX requirement. The checkpoint and existing production/selection WIP are preserved.

The [history feasibility report](design/HISTORY_FEASIBILITY.md) evaluates native undo-stop coordination, command-only native grouping, CodeMirror ownership, CustomDocument edit events and the current fallback. It records a proposed decision without changing ADR-005. Official API contracts, relevant upstream history implementation and current repository code were inspected; the upstream Foam audit, failed transport batching and inverse-WorkspaceEdit experiment were not repeated.

An independent test extension under `live-editor/test/history-spike/` ran in a real Windows VS Code **1.150.0** extension host with actual CodeMirror input and the Edit menu. It has no production registration or imports. The completed behavioral run is `packages/foam-vscode/out/history-spike/run-n7o0b0/`, with `results.json`, `trace.json` and `observations.json` retained locally.

- With a visible native `TextEditor`, immediate per-character edits grouped `word` into one keyboard and Edit-menu Undo/Redo. Empty/clean and exact `word`/dirty states matched. A 650 ms pause created a new boundary. Three Backspaces undid together, restoring caret 4; undoing replacement restored selection 0–4. Native Undo and custom Redo shared the same history.
- An empty `TextEditor.edit` with both stops did **not** create a boundary: one Undo removed both surrounding edits. Replacing the native editor with a custom-only view left zero native editors visible, and its cached editor rejected calls as closed. The supported native edit-stop route therefore does not cover custom-only editing.
- A three-command Undo removed `cat` without inverse text edits, but a single workbench Undo after redo left `ca`. Logical command grouping does not change menu/native stack boundaries.
- A document-scoped CodeMirror/CustomDocument experiment restored the settled word and caret through its edit callbacks. Before the immutable group event was published, the custom model held `word` while its tab stayed clean and early workbench Undo did nothing. Opening the same URI natively showed empty/clean disk text beside `word`/dirty custom text. This falsifies that prototype's immediate dirty/history behavior and required native interoperability.
- Nine native edit applications resolved in 4.95–15.95 ms (median 5.86 ms), measured inside the host from input handling through apply resolution. This is a small-fixture API measurement, not production end-to-end latency. No typing timer or inverse WorkspaceEdit route was used for native grouping. Exact text assertions found no duplication; the custom-document dirty mismatch is a recorded failure, not accepted behavior.

The normal sandbox launch reproduced the recorded AppContainer ACL failure; an approved launch outside the sandbox passed without changing installation permissions. Node **24.21.0**, Yarn **1.22.22** and CodeMirror commands **6.11.2** were used. Node 22 was unavailable because `nvm` was absent. `yarn.cmd` installation hit the existing Yarn-cache permission blocker; existing dependencies supported a successful required root build. The strict Live Preview host and Webview checks passed after correcting the experimental provider's TypeScript contextual type. Extension compilation, isolated bundle builds, new-file formatting, local documentation links and patch whitespace checks passed. Hash checks confirmed that all 18 other pre-existing WIP files were unchanged and the previous Progress content was retained exactly before the appended entry. No unrelated test suite or VSIX packaging was run.

Custom Save As, backup/revert/recovery, true IME, multi-panel contention and browser/server execution were intentionally not implemented in the falsified prototype. Paste/cut, CRLF/Unicode, Foam-generated edits and future indexing are assessed with repository/API evidence and remain explicit cases in the proposed migration regression plan; previous production evidence is not counted as a new spike pass.

**Architecture review gate:** Retaining ADR-005 is the proposed safe option under current TextDocument authority and native interoperability constraints. It leaves semantic grouping unresolved and does not close Phase 3. Changing those constraints requires explicit architect/user approval. No production migration, Phase 4 work, commit, push or VSIX was performed.

## Phase 03.7 final validation and closure review — 2026-12-12

**Architecture approved; final phase acceptance pending.** The architect and user explicitly approved retaining CustomTextEditorProvider, CodeMirror 6, authoritative VS Code TextDocument, native text history and immediate incremental synchronization. Only grouping granularity is an accepted limitation. Incorrect Undo/Redo content, data loss, synchronization failures and stale edits remain unacceptable. Semantic grouping is deferred to Phase 8 or a future stable public API review. No further history experiment or redesign was performed.

### Final production regression results

Windows VS Code 1.150.0 (commit c1c08d4bc39acf595a956a93846b9cd257d466af), Node 24.21.0, Yarn 1.22.22 and Vitest 3.2.7. Node 22/minimum supported host were not exercised. Tests used the production checkout bundles, not the research provider. Disposable real-host launches used the previously approved outside-sandbox route because of the recorded AppContainer ACL problem.

- **48/48 focused units passed** in 3.25 s: protocol validation, UTF-16/line coordinates, synchronization queue/projection, pending edits/recovery and history selection records.
- **5/5 targeted real-host provider cases passed** in 1.93 s, host exit 0: disposal/generation, history ownership, exact CRLF/Unicode bytes, stale and duplicate delivery, native edits and competing panels with retained conflicting input. Unrelated VS Code account/agent warnings did not fail the suite.
- **UI full run: 8 passed, 1 failed**, 82.04 s. The Light Modern mouse-selection test expected `lpha` after its initial drag but observed a collapsed selection at selection.ui.ts:145. **Unchanged isolated retry: 1 passed**, 8.80 s test time (10.27 s runner); eight unrelated cases were skipped. Thus all nine distinct cases passed across these runs, but the combined run was not clean. This is retained as an intermittent focus/drag test limitation, not concealed by weakening an expectation or changing accepted selection code.
- UI coverage: exact source on open/close, native/custom and split interoperability, keyboard/palette/Edit-menu history content, rapid/paused typing, selection restoration for replacement/paste/cut, Unicode/CRLF, synthetic composition, save and Auto-save with Foam reference generation, pending text/reload recovery, rename/delete and dirty close; real mouse drags, forward/reverse horizontal empty space, wraps, edge scroll and painted focused/unfocused selection in both themes. **Manual selection UAT remains user-reported 9/9 passed**, distinct from automated results.
- Strict Live Preview host/shared and Webview typechecks, extension compilation and all three extension bundles passed. No unrelated monorepo suite, dependency installation or VSIX build was run in this phase. Lint was not rerun against the recorded Windows Application Control blocker.

No production editor regression was confirmed and no editor fix was applied. The existing selection and synchronization implementation remains intact. The intermittent Light-theme initial drag merits harness follow-up if it recurs; the retry alone does not establish its cause.

### Packaging correction and evidence retention

The actual VSCE `ls --no-dependencies` inventory reproduced inclusion of `out/history-spike/extension.cjs`, the experimental Webview and disposable profile/evidence files before the fix. Added `.vscodeignore` exclusions for `out/history-spike/**` and `out/vscode/features/live-editor/test/**`. The repeated inventory excluded both trees, UI evidence, local scratch and VSIX files. Production Node/browser/Webview bundles contained no history-spike identifiers. No archive was created. Before/after inventories are retained in ignored `.agent/phase37-package-before.txt` and `phase37-package-after.txt`.

Research source, README, manifest and build/launch scripts remain under `live-editor/test/history-spike/` for reproducibility; its measured results remain in HISTORY_FEASIBILITY and the Phase 03.6 entry. Generated bundles, profiles, screenshots and logs remain ignored local evidence and are excluded from proposed commits/package inputs. No caches or existing evidence were deleted.

### Performance, supported limits and deferred work

The Phase 03.4 split-window measurement remains the synchronization evidence; it was not rerun as a new benchmark. Median Live Preview input-to-authoritative-change improved from 135.7 to **7.0 ms**, and input-to-native DOM from 149.3 to **13.1 ms**; native input-to-preview DOM was **17.2 ms**. The fixture was a small note with 12 inputs per direction; ranges and stage timing appear in the retained Phase 03.4 report. This is not a large-note/remote-host performance guarantee. Phase 03.6 native edit-stop timings measured an isolated API prototype, not production latency.

History follows accepted WorkspaceEdits. Supported historical selection restoration is bounded, originating-panel-only and requires exact contiguous matching history events; foreign edits, recovery or missing events fall back to selection mapping. Conflicting pending input pauses rather than automatically merging. Workbench actions can precede input in transit. Permanently closing/crashing before host acceptance can lose local input; Webview state is not crash durability, and recovered text does not reconstruct old-process undo history. Save-time dirty metadata can lag content events. Chromium background timer throttling remains observable in edge scrolling.

Real OS IME on the final bundle, crash/OS restart/hot-exit variants, host-down external-edit recovery, long sessions/large notes, Node 22/minimum VS Code, macOS/Linux and browser/server hosts remain unverified in this closing run. Earlier reported manual IME/lifecycle passes remain historical evidence. Future formatting, smart-list actions and auto-pair insertion/deletion need deliberate source-operation boundaries and supported selection restoration; view-only decorations must make no source/history changes. Source-editing decoration actions need their own exact Undo/Redo regression. These requirements do not authorize Phase 4 or semantic grouping work now.

### Git readiness and proposed boundaries

Branch `feat/live-preview` still points at **78c043533c7388852c9bdbc8e2eb8729accdf988**, the existing “WIP: checkpoint Live Preview through Phase 03.3”. It was inspected and not rewritten. Remaining changes are Phase 03.4 immediate transport/history metadata and matched selections; Phase 03.5/03.5b selection rendering/mouse regressions; Phase 03.6 isolated research/report; and Phase 03.7 approval/evidence and packaging exclusions. Tracked/untracked candidates contain only the relevant docs, feature source/tests/config and `.vscodeignore`; dependencies and lockfiles are unchanged. No secrets, cache/profile trees, screenshots, logs, generated bundles or VSIX files belong in these commits.

Proposed local commit boundaries (do not stage whole directories blindly):

1. **Restore prompt synchronization and native history selection matching** — host/session, shared protocol/projection and tests, selection-history module/tests, corresponding editor.ts hunks, tsconfig, ADR-005 and synchronization/RPC/architecture documentation. Include relevant history UI hunks.
2. **Preserve mouse selection and visible highlights** — selection/layout editor.ts/CSS hunks, selection.ui.ts and remaining selection/edge-scroll UI assertions. Shared editor/UI files require partial staging so each commit compiles and tests coherently.
3. **Record isolated history feasibility research** — history-spike source/scripts/README and HISTORY_FEASIBILITY. Pair packaging exclusions with this boundary so experimental output is never a release input.
4. **Record approved history trade-off and final Phase 3 validation** — closing Progress, SPEC/ROADMAP/test-plan updates and approval annotations. Split historical Progress hunks alongside the corresponding earlier commits where practical; preserve all existing evidence.

All boundaries need their focused checks after staging; no commits or index changes were made here. Remaining modified/untracked files must be explicitly included before any future commit; the checkpoint alone does not contain Phase 03.4–03.7.

### Closing manual checklist and recommendation

1. On a disposable note in the final checkout, use real Vietnamese Telex: cancel preedit, commit text, then Undo/Redo while a native split observes exact committed content. Synthetic events do not replace this check.
2. With Auto-save off, type and immediately close/reload; verify accepted or recoverable text before discarding. Create one conflicting native/custom edit, confirm the draft pauses and remains copyable across reload, and copy it before permanently closing the panel. Do not repeat the already accepted nine selection UAT cases without a new selection change.

**Recommendation:** Phase 3 is ready for final architect/user review for the tested Windows scope with approved grouping granularity and the recovery/platform/test-instability limits above. It is **not formally accepted or closed** by this report. Closure requires that review and disposition of the short manual checklist. No commit, push, VSIX or Phase 4 work occurred.

## Phase 03.8 functional acceptance and closure — 2026-12-12

The user reported all eight final manual acceptance cases passed on the final build: Vietnamese IME, Undo/Redo content correctness under the approved grouping limitation, Backspace/Delete/Paste/Cut, split-editor synchronization, Auto-save, immediate close, window reload and conflict recovery. These are user-reported results, not new automated measurements or independently observed test traces. Selection UAT previously passed 9/9, including horizontal empty-space dragging.

**Functional acceptance: approved for the tested Windows scope.** The architect accepts the reported final UAT and the Phase 03.7 regression evidence. Retain ADR-005, authoritative TextDocument, native VS Code text history and immediate incremental synchronization. Semantic undo grouping remains deferred to Phase 8 or a suitable stable public VS Code API review. No new production changes or tests are claimed for this acceptance entry.

The Phase 03.7 UI result remains 8/9 on the combined run, with the remaining Light-theme case passing on an unchanged targeted retry; this is not a clean combined pass. Permanent close or crash before host acceptance can still lose local input. Historical selection restoration is bounded, and large/remote workloads, other platforms, minimum supported host and crash/hot-exit variants remain qualified or unverified. This acceptance is not a production release or a guarantee of crash durability.

Phase 3 is functionally complete. Repository closure is pending staged-diff review, local commits and push verification on `feat/live-preview`. Preserve checkpoint `78c04353`; no new commit, push, VSIX or Phase 4 implementation is claimed by this entry.

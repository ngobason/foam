# Progress

## Current status — Phase 04.1 accepted, 2026-12-13

**Phase 04.1 functional acceptance is complete for the tested Windows scope.** The user reports final physical production UAT **5/5 PASS**: final-line selection without trailing newline, with trailing newline, reversal, outside release/clipboard integrity, and neutral revealed delimiters. All other requested production UAT was reported passing in Phase 04.1f. These are user-reported physical results; no new test run or independent video inspection was performed for this closure.

The architect approves the AST decoration architecture, Native Drag with drawSelection retained, per-editor lifecycle, decoration stabilization, scoped gutter pointer transparency, neutral theme-aware delimiters, TextDocument authority and ADR-005. Earlier research/implementation gates below are historical and are superseded by this acceptance; their experimental evidence remains intact.

Actual automated evidence remains: focused units78/78; Phase04.1f combined UI19/20 (one Light Modern empty-selection failure); final EOF/reference/native-drag4/4; cleanup/horizontal3/3; delimiter themes4/4; bounded Light repetitions3/3. The unexplained Light failure is an **architect-accepted tracked validation risk, not a current closure blocker**. Retain diagnostics and the correct assertions; revisit during Phase04.4 regression testing or earlier on reproduction. Neither a clean historical combined run nor a confirmed cause is claimed. No reproduced data loss was found.

CDP-versus-physical input differences, untested platforms/Web/remote/minimum-host scope, Oxlint's environment blocker and ADR-005 deferrals remain. Phase04.2 is the **next planned implementation task**, not started. Git checkpoint preparation is local only; nothing is staged, committed or pushed by this closure.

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
| Phase 04.1 functional acceptance | Approved AST decoration and native-drag architecture | Strong-emphasis slice, gesture stabilization, final-line hit testing, neutral delimiters and regressions | User final physical UAT5/5; architect accepts tested Windows scope. Light Modern intermittency retained as an accepted validation risk for04.4. |
| Phase 04.2 and remaining Phases 4–8 | Sequenced exit criteria in the [roadmap](ROADMAP.md) | Phase04.2 next planned; remaining work not started | Pending |

Phase 1 documentation and baseline evidence are complete. Phase 2 is accepted. Phase 3 and Phase04.1 are functionally accepted for the tested Windows scope, subject to the documented limitations and approved ADR-005 trade-off. Phase04.1 local commits remain pending contributor execution. Earlier Git-status statements below retain their original historical scope. The reports below preserve each phase's results and follow-up list.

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

## Phase 04.1 AST decoration foundation — 2026-12-12

**Implemented; architect review and new manual acceptance pending.** The contributor supplied accepted/pushed Phase 3 checkpoint `213c6c46`. Before changes, local `feat/live-preview` HEAD was exactly `213c6c46084813869a1cd2a90142bfa01b8ec22b`, with a clean tree and no ahead/behind indication against its remote-tracking branch. No upstream audit or new remote verification was performed. Historical Phase 3 entries above are retained.

### Implementation and rationale

The Webview reuses its configured Markdown tree. A node-name handler map in `preview-syntax.ts` produces source/content/direct-delimiter ranges for `StrongEmphasis`; a shared intersection policy evaluates all selection ranges. `preview.ts` caches visible constructs independently of activity and supplies built-in bold marks and empty delimiter replacements. Tree/document/viewport changes refresh analysis; cursor moves within the same activity state reuse decorations. Composition maps existing decorations and schedules an effect-only refresh after ending. `editor.ts` installs the plugin, and CSS supplies bold styling. No host, protocol, synchronization or text-history implementation changed.

The [engine design](design/DECORATION_ENGINE.md) explains registration, inclusive cursor edges, strict selection intersection, nesting, partial parsing and the direct state-provider requirement for future block decorations. No block rendering is implemented. Both `**` and `__` strong delimiters follow the installed parser. Inactive source remains editable through ordinary CodeMirror navigation/hit testing; no atomic ranges or custom mouse handlers were added. Presentation code neither rewrites source nor calls RPC. Existing selection CSS remains intact.

### Actual validation

Windows VS Code **1.150.0**, commit `c1c08d4bc39acf595a956a93846b9cd257d466af`; Node **24.21.0**, Yarn **1.22.22**, Vitest **3.2.7**. Installed CodeMirror state **6.7.6**, view **6.44.2**, language **6.13.1**, lang-markdown **6.5.3**; Lezer markdown **1.8.3**, common **1.5.7**. APIs and Markdown trees were inspected locally. Node 22 was unavailable (`nvm` absent).

- **77/77 focused unit tests passed**, six files, **2.66 s**: the existing 48 synchronization/protocol/text/history cases plus 29 new decoration cases. Initial new-unit run was 76/77: the partial-tree test incorrectly expected `ensureSyntaxTree` to publish directly into immutable state. The corrected test advances the parser context then publishes via a transaction, matching the language extension. The expectation still requires both delimiters to be hidden after publication.
- **4/4 new real-host UI cases passed together**, **25.23 s**. Actual arrows enter and leave both delimiter boundaries without trapping, rendered bold accepts mouse clicks, backward dragging selects the expected source and retains selection paint in Dark/Light Modern, and Select All reveals nested/multiline syntax. Each unchanged 112-byte CRLF/Unicode fixture retained exact bytes, a clean tab and **zero `document.edit` or history RPCs**. The separate **85,021-byte** note jumped to its tail and back, found newly visible decorations and retained exact source/bytes with **zero edit RPCs**. This is a correctness fixture, not a performance benchmark.
- The delimiter-edit UI case sent one edit for Backspace, removed the strong decoration for incomplete source, and restored exact content with keyboard and workbench Undo/Redo under ADR-005. Navigation between history operations did not insert another edit/history step. Synthetic composition inside strong content sent no preedit RPC, then one committed edit; Undo/Redo and saved CRLF/Unicode text matched exactly. No real OS IME result is claimed.
- **Existing nine-case UI regression run: 6 passed / 3 failed**, **78.78 s**. The first source check compared rendered DOM text with raw `**bold**`; changed only its reader to inspect CodeMirror source through the shared test helper, retaining the exact expectation. That case then **passed** in **12.47 s** runner time, including keyboard/palette/Edit-menu history, split panels and native edits. The other failures were the Dark-theme initial drag collapsing at `selection.ui.ts:145` and the lifecycle frame closing while its dirty-close prompt check waited. Both **passed unchanged** in a two-case retry, **16.96 s** runner time. Thus all nine distinct regressions passed across these runs; there was no clean combined nine-case run. No selection or lifecycle production fix was inferred from retries.
- Strict Live Preview host/shared and Webview typechecks, extension compilation, required root build, dedicated Webview builds and changed-source Prettier checks passed. The root build used installed dependencies after `yarn.cmd` hit the existing cache-directory EPERM. PowerShell rejected the `yarn.ps1` shim; commands used `yarn.cmd`. Oxlint reproduced the Windows **Application Control native-binding blocker**; lint did not run. No dependencies or security controls were modified.
- Normal sandboxed UI launch reproduced the existing AppContainer installation ACL failure before tests reached the editor. Approved outside-sandbox launches ran the same tests against the production bundle with disposable profiles; no ACL changes or browser sandbox switches were used. Screenshots remain ignored under `packages/foam-vscode/out/ui-test-results/`. The test-only API observer is injected before API acquisition; production bundles contain no probe or test-mode code.

Focused reproduction from `packages/foam-vscode`: `node ../../node_modules/vitest/vitest.mjs run src/vscode/features/live-editor/webview/preview.test.ts src/vscode/features/live-editor/shared src/vscode/features/live-editor/webview/selection-history.test.ts src/vscode/features/live-editor/host/document-session.test.ts --reporter=dot`. UI: `node ../../node_modules/vitest/vitest.mjs run --config ../../.agent/phase3-ui.config.mts src/vscode/features/live-editor/preview.ui.ts`; the existing installed-host override avoids a download. Normal project UI execution remains `yarn.cmd workspace foam-vscode test:ui src/vscode/features/live-editor/preview.ui.ts`.

### Manual acceptance checklist and limits

Use a disposable note containing `before **bold** after`, `**one** **two**`, `**a **b** c**`, multiline strong text, escaped markers and unfinished `**open`.

- [ ] In the final build, arrow into/out of both boundaries, click rendered bold and drag forward/backward across delimiters and nested constructs. Confirm visible source and readable selected text in both themes.
- [ ] Use real Vietnamese Telex inside bold: cancel preedit, then commit text. Confirm stable composition, exact native-split content, and keyboard/menu Undo/Redo without duplication. Synthetic tests do not replace this check.
- [ ] Delete/retype opening and closing delimiters, undo/redo, save and reopen. Confirm the intended Markdown, CRLF and Unicode remain exact; native history grouping granularity remains the approved limitation.
- [ ] Navigate and select without typing, including across a wrapped multiline construct. Confirm the tab stays clean and the saved source is unchanged.

Only strong-emphasis presentation is implemented. Other syntax still follows the existing raw editor/highlighter. Layout shifts when delimiters appear can change wrapping and pointer geometry; automated small-fixture drags do not exhaust every hit-testing path. Real OS IME with decorations, long-session/large-note throughput, remote/browser hosts, other platforms and the minimum supported host remain unverified. The existing conflict/recovery and history-selection bounds from Phase 3 remain; no new durability guarantee is made. Block widgets require the direct provider described in the design. Shared Foam/CodeMirror semantic fixture coverage for later constructs remains future work.

**Review handoff:** `.agent/phase-04.1-review.patch` contains the focused source/test/documentation diff, including new files, without index changes. Review the engine and complete the checklist before accepting this slice or authorizing Phase 04.2. No commit, push, PR, dependency change, unrelated monorepo suite or VSIX packaging was performed.

## Phase 04.1b interaction verification — 2026-12-12

The architect explicitly approved the Phase 04.1 decoration architecture. The user reports **10/11 manual UAT cases passed**, including actual Vietnamese IME, cursor reveal, nesting, delimiter editing, Undo/Redo and source integrity. These are user-reported acceptance results, separate from automated observations. The remaining concern was leftward dragging; stronger Dark-theme bold was also requested for evaluation. Earlier pending manual IME statements remain historical, not the current UAT status.

### Findings and changes

No production editor, selection, synchronization, history or styling changes were justified. Added `interaction.ui.ts` and an optional isolated generated-bundle comparison script under `test/`. Normal tests use the clean production bundle; the comparison script is never imported by production and the Webview was rebuilt afterwards to remove it. Existing Phase 04.1 work is preserved. ADR-005 remains unchanged.

Real mouse input started on the third short line. With the production editor at x=352.8 CSS pixels, left text padding at x=374.8 moved selection anchor/head to **43/21**; the gutter at x=354.8 moved it to **43/0**. Moving into Explorer at x=272.8 and vertically within the sidebar left the head at **0**. Returning to padding on line two resumed selection at **21**. The drawn selection had two or three rectangles as appropriate. Actual Ctrl+C and `navigator.clipboard.readText()` returned `second bridge\nthird ba`, matching source offsets after return. A separate outside mouse release followed by pointer movement left selection unchanged; a subsequent distinct click collapsed it. No stuck drag was observed.

The same offsets, clipboard and return/release behavior were observed in a fresh window with **only the preview extension removed** from the original configuration, and in minimal CodeMirror with Markdown, wrapping, drawn selection and standard key bindings. The minimal control has no gutter; its x=354.8 location is left padding. This establishes a reproducible Webview-boundary limitation on the tested Windows host, rather than a decoration-specific failure or missing selection paint. It does not establish universal behavior on other hosts. No global mouse handlers or infrastructure redesign were added.

Revealing delimiters changed the wrapped fixture from **117.6 to 137.2 CSS pixels** high; disabled/minimal remained at 137.2. A real mouse drag through wrapped text retained nonempty selection and exact clipboard/source agreement in all three final controls. Wrapping and hit geometry can change when syntax appears; these measured paths passed, not every possible drag geometry. Each variant retained exact source and recorded **zero outbound `document.edit` RPCs** and zero authoritative document-change events. Boundary traces, coordinates, clipboard observations and screenshots are retained locally in `.agent/phase41b-final-controls.log` and ignored `out/ui-test-results/interaction/`.

For Dark Modern, the actual installed editor configuration resolved CSS `monospace`, **14px**. Screenshots of the same strong text at **700 and 750 were byte-identical PNGs**. This compares raster output rather than merely computed weight; the underlying platform font face name was not separately resolved. **Keep 700**: no useful visual improvement was demonstrated. Normal text, fonts, selection foreground and Light-theme styling are unchanged. Other configured fonts may rasterize intermediate weights differently.

### Regression stability and validation

Against the restored production bundle, the affected cases were each repeated three times. **Dark selection passed 3/3**. **Dirty-close passed 1/3 and failed 2/3** at the existing fallback's access to a closed/detached Webview frame (`live-editor.ui.ts:191`). Run durations were **18.96, 18.61 and 19.24 s**. An additional diagnostic run passed without entering that fallback. This does not prove a timing/focus root cause, and the lifecycle failure remains unresolved. No correct expectation was weakened and no production lifecycle fix was inferred. Logs: `.agent/phase41b-repeat-{1,2,3}.log` and `phase41b-close-diagnostic.log`.

Early comparison experiments also exposed fixture problems: an immediate repeated click selected a word, and carrying browser selection between reconfigurations invalidated the minimal control. An initial wrapped-drag control observed empty selection. Final controls use fresh windows, wait for viewport measurement, reassert focus and separate distinct gestures by 600 ms; exact clipboard/nonempty-selection expectations remain. These setup changes do not establish the cause of the existing dirty-close or initial Dark-theme failures. Early logs are retained rather than counted as passes.

- **77/77 focused units passed**, six files, **2.69 s**.
- **4/4 final isolated comparison cases passed**, **35.25 s**, covering live/disabled/minimal real mouse, wrapping, actual clipboard, source/RPC checks and raster comparison.
- Strict host/shared and Webview checks, extension compilation and necessary Webview builds passed. Production source and CSS remain the Phase 04.1 implementation. The final clean-bundle UI result is recorded below.
- Environment remains Windows VS Code 1.150.0, Node 24.21.0, Yarn 1.22.22 and Vitest 3.2.7. UI launches used approved outside-sandbox execution due to the recorded AppContainer ACL problem; no ACL/security/dependency changes were made. The prior Windows Oxlint Application Control limitation remains; lint was not rerun. Node 22 and other platforms remain untested.

The design now explicitly documents `cmTile.root.view` and the optional comparison's `state.config.base` as maintenance dependencies. Public `EditorView.findFromDOM` is available, but the runner's constructor is in Node and the real constructor is private to the Webview bundle. A supported same-realm reader would require additional browser injection or a production export; retaining the small test-only reader is appropriate here. Revisit it when upgrading CodeMirror.

### Manual retest and recommendation

On `first **bold** river`, `second bridge`, `third bank`, begin dragging in the third line, move left into padding/gutter and up, then cross into Explorer. Expect extension inside the editor, a stationary head in Explorer, and resumed extension on return. Repeat releasing in Explorer and returning without holding the button; selection must stay still and the next distinct click must work. Copy the selection to check actual text. Repeat with a long wrapped bold line and both themes. No repeat of accepted Vietnamese IME UAT is required absent a new production change.

The final restored-production-bundle UI run was **5 passed / 1 failed**, **43.31 s** (`.agent/phase41b-clean-final.log`). All four Phase 04.1 decoration cases and the font comparison passed. The new interaction case passed its boundary/clipboard and outside-release checks, then observed an empty selection during the added wrapped drag. The preceding fresh-window control run passed that same nonempty-selection expectation in all three configurations. This is an unresolved interaction/test instability, not a clean final pass; no expectation was weakened or failure classified as harmless on the basis of a retry. The new interaction test deliberately retains this assertion.

Architecture and the other ten UAT cases are already approved. The measured sidebar behavior supports accepting that behavior as a tested-host limitation if the user confirms it explains the remaining UAT concern. **Hold unconditional Phase 04.1 closure pending disposition of the dirty-close and wrapped-drag failures.** No production regression was isolated well enough to justify changing selection or lifecycle code. No commit, push, PR, VSIX or Phase 04.2 work was performed. The incremental review diff is `.agent/phase-04.1b-review.patch`.

## Phase 04.1c continuous selection investigation and delimiter visibility — 2026-12-12

**Incomplete: continuous cross-boundary selection remains required and failing.** The architect withdrew the earlier boundary-acceptance proposal. The Phase 04.1b observation is historical evidence only; matching minimal CodeMirror does not establish impossibility. Architecture approval and user-reported 10/11 UAT, including actual Vietnamese IME, remain recorded separately.

### Event delivery and bounded stopping point

Inspected the installed CM 6.44.2 `MouseSelection` implementation: selection starts on mousedown, then relies on Webview-document mousemove/mouseup listeners. Its existing hit testing uses pointer coordinates and its selection style. An unavailable mouse event cannot be repaired by horizontal coordinate clamping. Reviewed the requested MDN capture API and VS Code issue 140101; the latter concerns crossing in the opposite direction and is not proof of this case.

Real mouse input in native VS Code continuously selected while remaining in Explorer. Moving up and down beside lines 3, 2, 1, 3 produced native status **Ln 3/21 selected → Ln 2/35 → Ln 1/56 → Ln 3/21**. Native clipboard reading was denied in the first exploratory run; the subsequent comparison uses status-position assertions rather than claiming a clipboard measurement.

In isolated Webview experiments, tested raw events, capture on `.cm-content`, capture on `.cm-editor`, and capture scheduled after mousedown. All captured variants reported `gotpointercapture` and `hasPointerCapture(1) = true` during the outside movement. Nevertheless, pointermove and compatibility mousemove stopped at the iframe edge: the last delivered coordinates were x=10/y=73 in frame CSS pixels; none arrived at the outside x=-80 positions. Outside vertical movement left anchor/head at **56/35** through all four stops, where the second stop requires head **21**. No outside mouseup/pointerup was delivered to the Webview. A separate capture-release run found both elements' capture state **false after outside release**, despite the missing release event. Source stayed exact.

The confirmed immediate cause is missing event delivery to CodeMirror's document while the pointer remains outside. The underlying Chromium/Webview/event-routing cause is not isolated; the Playwright-driven experiment is not an exhaustive claim about every input device, browser or host. Native editor success is retained as a counterexample to broad impossibility. **No production pointer-capture integration, event bridge, workbench DOM injection, OS hook, security workaround or selection-system replacement was added.** The task's bounded stopping condition applies: standard capture did not establish the necessary event stream, so broader architectural work stopped. Capture cancellation/focus/disposal, right-boundary, drag/drop and double-click acceptance for a new capture integration cannot be claimed when no such integration is shipped.

`pointer-capture.ui.ts` defaults to the required continuous-selection assertion, which intentionally remains **red (35 observed, 21 required)**. `FOAM_CAPTURE_EXPERIMENT=1` selects measurement controls; their pass result asserts measurements/source, not fulfillment of continuous-selection UX. Logs are retained in `.agent/phase41c-capture-{experiment,bounded,release}.log` and `phase41c-production-regression.log`.

### Delimiter fix and before/after evidence

Lezer tags `EmphasisMark` as `processingInstruction`, derived from `meta`; the installed default highlighter assigns meta **#404740** regardless of VS Code theme. This explains the dark revealed markers. Added reusable active delimiter marks and scoped CSS for the mark and any nested highlighter spans, using `--vscode-textLink-foreground` with editor-link/foreground fallbacks. Unrelated syntax highlighting and strong content weight **700** are unchanged. Existing focused/unfocused selection foreground rules retain precedence.

Measured delimiter colors before → after: Dark Modern **rgb(64,71,64) → rgb(77,170,252)**; Light Modern **→ rgb(0,95,184)**; High Contrast Dark **→ rgb(33,166,255)**; High Contrast Light **→ rgb(15,74,133)**. Each final color differs from both editor background and main content. Four theme cases passed, including selected-source screenshots. Direct visual inspection confirmed clearer Dark markers and readable selected text. Local before/after/selected screenshots are preserved in `.agent/phase41c-delimiter-{before,after}-images/`; results are in `phase41c-delimiter-{before,after,final}.log`. An initial after-run checked selection painting synchronously and failed 3/4; polling the next drawn-selection frame retained the same expectation and passed 4/4.

### Regression disposition and actual checks

- **78/78 focused units passed**, six files, **4.75 s**. The new delimiter-range test first failed because active delimiter marks were absent; the fix then passed all 30 decoration cases. Existing expectations remain intact.
- **4/4 final delimiter UI cases passed**, **29.42 s**, following **4/4 before-change captures**, **28.57 s**. Theme/source checks used the production bundle.
- Bounded native/raw/three-capture measurement run: **5/5**, **38.85 s**; outside-release measurement: **1 passed / 4 skipped**, **13.12 s**. These measurements demonstrate the unsuccessful standard approach, not a successful fix.
- Final clean production regression: **7 passed / 1 failed**, **72.96 s**. Passed all four Phase 04.1 decoration cases, the existing boundary/wrapped-drag case, weight comparison and native continuous selection. The sole failure is the new required Webview continuous-selection assertion. Existing opening/navigation cases recorded **zero edit RPCs**, exact CRLF/Unicode bytes and clean tabs. The 85,021-byte viewport/source case also passed. The earlier wrapped-drag failure was included and passed here; this alone does not prove its root cause or eliminate instability.
- Dirty-close investigation was bounded to **two instrumented real-host runs**, both passing (**9.61 s**, **11.45 s** runner time). An isolated generated-host-bundle logger observed real `TextDocument` open/change/save/close events, text, dirty flags and versions. In both fixtures, save at v4 contained exact CRLF/Unicode text, v5 accepted ` discard`, and explicit Don't Save restored saved content at v6 before close/reopen. No loss occurred in these traced runs. The old stale-frame failure did not reproduce under observation, so **whether that failure reflects observation or actual loss remains unresolved**. Logging can affect scheduling; two passes do not establish harmlessness. Temporary diagnostic UI statements were removed and the Node host bundle rebuilt to remove the logger. Evidence and reproduction script remain ignored at `.agent/phase41c-authority.jsonl` and `phase41c-host-probe.cjs`.
- Strict host/shared and Webview checks, extension compilation, Node-host and Webview builds passed. Source formatting and incremental patch checks are recorded at handoff. The Windows Oxlint Application Control blocker and unavailable Node 22 remain existing limitations; no dependency/security changes or unrelated monorepo suites were run. Installed Windows VS Code 1.150.0, Node 24.21.0, Yarn 1.22.22, Vitest 3.2.7; real-host launches used the approved outside-sandbox route for the recorded ACL issue.

### Manual retest and handoff

In Dark/Light/High Contrast, reveal `**bold**`, select through both markers, and confirm readable, differentiated source with unchanged bold content. For the unresolved requirement, start near the end of line four, hold the primary button, cross into Explorer and move vertically without re-entry; selection should follow but currently freezes. Compare with the native editor, which follows the movement. Do not accept that freeze as the required behavior. If dirty-close fails, preserve the note and authoritative text/lifecycle evidence before discarding; the traced passes are not a disposition of the earlier failure.

The incremental implementation diff is `.agent/phase-04.1c-review.patch`. Existing WIP and historical Progress content are preserved. **Do not accept or close Phase 04.1 on this report:** delimiter visibility is improved, but continuous selection remains unmet and dirty-close disposition remains open. No commit, push, PR, VSIX or Phase 04.2 work was performed.

## Phase 04.1d cross-boundary feasibility — 2026-12-12

**No supported portable solution demonstrated; continuous selection remains blocking pending an explicit architect/user decision.** The [feasibility report](design/CROSS_BOUNDARY_SELECTION.md) records runtime versions, the experimental matrix, trace excerpts, API review, engineering implications and a disposable physical-mouse procedure. Recommend proposing an explicitly accepted platform-dependent UX limitation, rather than continuing production work without a demonstrated event source. Neither deferral nor Phase 04.1 closure is approved by this report.

Added isolated native HTML controls under `live-editor/test/cross-boundary/`, never imported by production and covered by existing source/test-output packaging exclusions. **19 configurations measured:** five Webview, thirteen standalone browser, one same-site cross-origin iframe control. Plain text, textarea and contenteditable freeze outside the Webview and cross-site frame. Top page, same-origin iframe and same-host/different-port cross-origin iframe continue selecting. Native-default/canceled-mousedown controls with capture do not restore the missing event stream. Successful heads are **35 → 21 → 0 → 35**; failing heads stay **35**. Every configuration retains exact source and unchanged selection after outside release/return. The three prior CM capture variants were not repeated.

This narrows the failure beyond CodeMirror and excludes cross-origin status alone as a sufficient explanation. It does not isolate a Chromium process-routing cause or rule out CDP-specific behavior. All new input is Playwright/CDP; trusted DOM events do not prove physical equivalence. An alternate Electron input attempt failed its in-frame positive control and supplies no routing evidence. Physical confirmation remains outstanding; precise instructions and trace export are provided. Parent relaying is only conceptual for an owned host; no public stock VS Code API supplying outside pointer movement was found. No production selection/sync/history/style/dependency change was made.

Dirty-close was investigated separately. The unchanged test failed again in its fallback after the tab had disappeared (**43.40 s**); historical failures accessed a detached frame. Authoritative `TextDocument` traces from an unchanged-test pass (**10.69 s**) and corrected-test pass (**9.60 s**) independently preserve exact CRLF/Unicode source through v4 save, v5 accepted discard, v6 explicit revert, close and reopen. The harness now checks exact source/dirty state before close, requires Don't Save through the Workbench command, keeps exact saved-byte assertions, and checks the newly opened frame's exact source. The invalid shortcut fallback was removed; no integrity expectation was weakened. Historical failing-run delivery ordering remains unknown. No actual data loss was reproduced and the accepted pre-host delivery limitation is unchanged.

Final clean host, with temporary logger removed: **6/6 existing live-editor UI cases passed, 67.15 s**; **78/78 focused units passed, 3.42 s**. Strict host/shared/Webview checks and extension compilation passed. Root build passed all six workspaces (**37.62 s**) despite the existing Yarn-cache EPERM on install. Runtime: Windows VS Code **1.150.0**, Electron **43.8.13**, Chromium **150.0.7871.250**; standalone Edge **158.0.4370.61**; CM view **6.44.2**; runner Node **24.21.0**. Node 22 is unavailable; the prior Oxlint Application Control blocker remains unverified by a new lint run. GUI controls used approved outside-sandbox launches after the existing AppContainer ACL failure, without security changes.

Local evidence is indexed in the report. Incremental patch: `.agent/phase-04.1d-review.patch`. Earlier WIP and Progress entries are preserved. Physical HTML controls, matching browser/Electron revisions, other platforms, Web/remote and minimum supported host remain validation gaps. No commit, push, PR, VSIX or Phase 04.2 work was performed.

## Phase 04.1d physical mouse follow-up — 2026-12-12

**Deferral is not approved; the earlier recommendation is withdrawn.** The user reports **3/3 physical Webview HTML controls passed**: plain text, textarea and contenteditable continuously follow vertical movement in Explorer without re-entry, with cancellation/capture both off. These results are separate from the earlier CDP failures. No physical event trace was supplied, so outside JS movement/selectionchange delivery is still unknown. The [updated report](design/CROSS_BOUNDARY_SELECTION.md#physical-codemirror-follow-up) retains historical measurements and explains the changed assessment. The 19-control matrix was not repeated.

Inspected installed CM **6.44.2**: custom `MouseSelection` plus mousedown default cancellation is separate from `drawSelection`; the DOM observer already imports native endpoint changes into CM selection-only transactions. Added a disposable five-mode comparison: native contenteditable, minimal CM with drawing on/off, scoped native-drag delegation with drawing on/off. The prototype uses public `ViewPlugin`/DOM APIs, preserves normal multi-click/modifier/composition and selected-text drag/drop paths by scope, and adds no text/selection writer. Read-only samples compare native offsets mapped by `posAtDOM`, CM offsets/direction, selected source, events and source changes. Physical behavior of those excluded gesture paths is not yet validated.

In-frame raw controls passed all four CM modes, exact clipboard, keyboard and double-click. An expanded run completed those four plus unwrapped preview, then **failed wrapped preview**: the initial **105/105** DOM/CM caret collapsed through subsequent updates to **65/65** during the held gesture; the fixed-anchor assertion remains red. A raw wrapped control with the same text/geometry passed **105 → [75,25,90,12]**, matching DOM/state and exact Unicode clipboard. This narrows the compatibility concern to preview DOM/selection reconciliation, without proving a physical failure or a specific redraw cause. Earlier synchronous clipboard and stale pre-reveal-coordinate probe errors are documented; an unexplained early raw offset failure is retained as input/test uncertainty.

**No production-ready solution yet.** Physical cross-boundary CM synchronization and wrapped preview gesture preservation are the precise remaining blockers. Minimal physical instructions and local trace export are ready; a new physical comparison was requested. Stop before production integration or architectural workarounds. Theme painting, outside release/reversal, selected-text drag/drop, IME, VS Code-owned history and zero production edit RPCs for a proposed integration remain unverified; fixture-only zero document changes is not a transport acceptance result.

Root build passed all six workspaces (**12.10 s**) using installed dependencies after the existing Yarn-cache EPERM. Extension compilation, strict host/shared/Webview checks and a strict browser check of the new fixture passed. Production files, delimiter contrast fix and dirty-close correction are byte-preserved. Experimental output stays in the existing packaging-excluded test directory. Focused patch: `.agent/phase-04.1d-physical-review.patch`. No commit, push, VSIX, dependency change or Phase 04.2 work.
# Phase 04.1e native drag and decoration compatibility — 2026-12-12

Architect-reviewed physical recording confirms raw native drag works with drawing on/off, while ordinary CM freezes in both modes. Sampled DOM/CM offsets agree, source is exact and document changes are zero. Movement counters increase; no absence-of-JS-events claim is made. Drawing remains preferred. These supplied physical observations are distinct from automation; the prior matrix/raw controls were not repeated.

A test-only decoration-stability control passes the retained wrapped assertion: anchor105, heads75/25/90/12, exact DOM/state/Unicode clipboard and zero document changes. Release recomputation retains105/12; keyboard/double-click pass. This isolates decoration DOM updates as the trigger in that reproduced fixture, without identifying browser internals. Outside release without notification leaves the hold active at105/81; zero-button re-entry clears it and preserves105/81. Logs: `.agent/phase41e-{stable,release}.log`.

**Production gate not passed.** Reliable termination while remaining outside, immediate ordinary click reveal, remote-edit/IME/focus/cancel/disposal and broader interaction acceptance are not established. The bounded prototype is retained; production integration and architectural workarounds stop here. Report and decoration design record the lifecycle constraints and a focused physical wrapped-control procedure. Existing production, delimiter contrast and dirty-close work are preserved.

Root build11.29s, compilation, strict production checks and strict fixture check passed; install hit existing cache EPERM. Focused diff: `.agent/phase-04.1e-review.patch`. No commit, push, VSIX, dependencies or Phase04.2 changes.

## Phase 04.1f production native drag — 2026-12-13

Architect-reviewed 46-second physical wrapped-control evidence conditionally authorizes integration: native dragging with drawing retained expands/contracts across Explorer; DOM/CM agree; sampled125/81 held and125/0 released show exact source, zero changes and delivered outside pointerup/mouseup. Clipboard and precise click latency were not established by that recording. Earlier automated missing release remains a regression case.

Integrated a per-editor native-drag ViewPlugin and decoration-only stabilization. Eligible primary single-range text selection delegates browser defaults; special gestures/widgets retain CM handling. Release/cancel/focus/keyboard/composition and no-primary re-entry end stabilization; text updates cancel it immediately. End refresh preserves native anchor/head through public CM offsets; no timers, OS hooks, private VS Code APIs, transport/history ownership or CSS changes. See the report and renderer contract for the CM event-order dependency and future block-widget obligations.

Production wrapped regression failed before implementation and passed after. The final expanded case passed (16.64s): anchor105, expansion/contraction/reversal, hidden-marker source clipboard, exact release/re-entry DOM/CM endpoints, ordinary click, double/Shift click, keyboard, synthetic cancel/blur/IME transitions, external file reload while dragging, zero edit/history requests for selection-only operations, synthetic drag/drop with native Undo, and disposal. The previous disposable release assertion was strengthened too.

Combined UI: 19/20 passed,163.90s. Sole failure: existing Light Modern selection expected lpha but saw empty; unchanged diagnostic rerun passed and the cause remains unknown. Do not treat this as a clean regression result. Dirty-close, native history/reload, wrapping, source/CRLF/Unicode and four delimiter themes passed. Focused units78/78 (5.08s), strict checks, compilation, Webview rebuild, formatting and root baseline build9.79s passed. Install remains blocked by existing Yarn-cache EPERM; no clean lint result claimed.

Integration is available for review, but unconditional acceptance remains blocked by Light-selection disposition and final physical production UAT. Real OS IME, physical drag/drop, release latency and production continuous selection require the short checklist in CROSS_BOUNDARY_SELECTION.md. Existing WIP, delimiter contrast and dirty-close integrity checks are preserved. Added compiled UI packaging exclusion; research outputs remain excluded. Incremental patch: .agent/phase-04.1f-review.patch. No commit/push/VSIX/dependency update/Phase04.2.

## Phase 04.1g final boundary and neutral delimiters — 2026-12-13

The user reports production physical cross-boundary selection succeeds and all requested UAT passed except final-line dragging and the blue delimiter preference. The architect accepts the native-drag architecture subject to the remaining issues. No previous feasibility matrix/full physical UAT was repeated.

Reproduced a forward-final-line endpoint defect: after expansion to37, moving beside the final line in the gutter retained37 instead of contracting to26; DOM and CM agreed, so it was not painting-only. A gutter hit-testing control passed. Production now makes gutters pointer-transparent only during an eligible active native gesture; completion/text changes/disposal restore interaction. No new pointer handler or coordinate clamp is shipped. Native VS Code comparison established below-left selects the last-line start whereas below-right reaches EOF; wrong initial EOF/wrapped-coordinate probe references were corrected and rejected experiments retained locally.

Final focused reference/EOF/native-drag run4/4 passed (59.50s): wrapped/unwrapped final lines, trailing newline variants, exact final character/length, direction changes, source/clipboard/zero edit RPCs, outside/re-entry and existing lifecycle/remote-edit regression. Outside EOF CDP samples are diagnostic, not proof of physical continuous movement. The exact newly reported physical path remains to be confirmed in the short final retest.

Revealed delimiters now use editor foreground: Dark204/204/204, Light59/59/59, HC Dark255/255/255, HC Light41/41/41. Neutral requirement failed before CSS change and four theme cases passed afterward (25.38s), including selected screenshots, exact source and computed strong weight700. Before/after images and logs are linked in CROSS_BOUNDARY_SELECTION.md.

Light Modern3/3 bounded repetitions passed (9.04/8.70/8.95s). The earlier intermittent empty-selection failure remains unexplained and is not classified harmless. Focused units78/78 (3.10s), strict checks, compilation, Webview builds and baseline root build10.90s passed; install retains cache EPERM. No unrelated suites. Existing source/history/IME/sync and dirty-close behavior retained.

Recommendation: targeted physical confirmation of final-line behavior/color before Phase04.1 closure, plus explicit architect disposition of the intermittent Light validation risk. Incremental diff .agent/phase-04.1g-review.patch. All earlier WIP preserved. No commit/push/VSIX/dependencies/Phase04.2.
Final added gutter-restoration/selection-paint assertions plus existing horizontal reversal:3/3 passed,46.58s (three non-target cases skipped). Selected HC Light screenshot directly inspected and readable. Formatting/whitespace and incremental reverse-apply checks completed at handoff; rejected coordinate/surface experiments are absent from the final production code.

## Phase 04.2 headings and inline formatting — 2026-12-13

### Final functional acceptance and Git closure — 2026-12-13

**Functionally accepted for the tested Windows scope.** The architect reviewed the implementation diff, engine design and supplied manual UAT recording. The user completed ATX/Setext headings; inline/nested formatting; cursor reveal and delimiter editing; wrapped heading and cross-boundary selection; Dark/Light readability; clipboard and raw Markdown integrity; Vietnamese IME and synchronization; and correct Undo/Redo after editing bold, heading and highlight delimiters. These are supplied user/architect acceptance results, not fresh automated measurements. Strong becoming emphasis after deleting one closing asterisk is valid CommonMark and explicitly accepted.

Retain **116/116 focused units** and **7/7 final focused UI** as the recorded results. The earlier regression run remains **13/14**, followed by the raw-source reader correction and subsequent passing verification; separate runs are not one clean combined run. Earlier pending-review/UAT statements below describe implementation handoff and are superseded by this acceptance, without deleting their evidence.

All platform/minimum-host/Web/remote gaps, Node22 validation gaps, Oxlint restrictions, historical Light Modern instability and ADR-005 history deferrals remain. Phase04.4 review candidates are heading underline/typography, highlight color (potentially muted yellow), Setext underline-row presentation, inline-code appearance, and responsive layout/spacing. These are non-blocking review candidates, not mandatory approved changes. Phase04.3 is next planned and is not started here.

Closure inspects the complete approved implementation/test/documentation inventory and stages explicit paths only; generated assets, local logs, screenshots and caches remain excluded. No production implementation or dependency edits, repeated builds/tests, research, packaging, push or merge occur in this closure. Commit hashes and final local Git status are returned in the handoff rather than embedded in a commit that would change its own hash.

**Implemented; architect review and manual UAT pending.** Started at exact requested HEAD `b3df1b8b78bbe8e738dee2ba3d5ae98defff4b2d` on clean `feat/live-preview` (three local commits ahead of its remote-tracking branch). Phase04.1 is accepted for the tested Windows scope per the current architecture/selection documents and contributor instruction. Earlier historical gates above remain intact. No upstream audit or accepted architecture investigation was repeated.

### Implementation

- Added ATX H1–H6, Setext H1/H2, emphasis with asterisks/underscores, double-tilde strike, double-equals highlight and matching-backtick inline code; retained both strong delimiter variants and weight700. Nested/adjacent and combined strong/emphasis follow the installed parser. Inline-code contents remain literal. Neutral editor-foreground delimiters and the shared cursor/selection intersection policy are retained.
- The existing CommonMark `markdown()` base lacked strike/highlight. `webview/markdown.ts` adds the installed Lezer Strikethrough extension and a small token-level Highlight delimiter extension, not all GFM. No regex document scanning or parser duplication. Declared `@lezer/markdown` directly using the existing locked `^1.0.0` entry (installed1.8.3); no version resolution, lockfile or installed dependency changed.
- Extended the handler range model with an optional heading line class. Heading marks/line styles use a simple six-size hierarchy. Delimiter replacements never include line breaks; Setext keeps its underline's source row. The existing ViewPlugin retains all these decorations during native dragging and recomputes on completion/text change through the accepted lifecycle. No block widgets, StateField migration, new mouse handlers, source-authority changes or history redesign.
- Theme-aware strike/highlight/code styling uses existing VS Code variables. A visual check caught opaque inline fills obscuring selected text in HC Light despite the initial interaction assertions passing. Added a failing paint assertion, confirmed transparent native selection background, then restored selection paint only on code/highlight spans at the priority used by `drawSelection`; inactive nested/wrapping selection marks receive the inactive color. Four-theme focused/unfocused checks and screenshots passed afterwards.
- A negative range test caught Setext replacements swallowing an enclosing block prefix. The test failed (`> ---` hidden instead of `---`) before limiting replacement to the parser-owned HeaderMark; it now passes. This preserves enclosing source without adding a blockquote/list renderer.

### Actual validation

Windows VS Code **1.150.0**, Node **24.21.0**, Yarn **1.22.22**, Vitest **3.2.7**; installed Lezer markdown **1.8.3**, CM versions unchanged. Node22/minimum supported host, other platforms and Web/remote were not exercised. UI launches used the accepted outside-sandbox route for the recorded AppContainer ACL issue; no ACL or security setting changed.

- **116/116 focused units passed**, seven files, **2.93s**: retained protocol/projection/text/history/session tests plus all syntax families, delimiter variants, six heading levels, Setext/multiline/empty headings, nested/adjacent/escaped/incomplete syntax, code literal contents, activity boundaries and incremental changes. Existing strong fixture assertions remain scoped to strong where new valid emphasis/code rendering changes the full decoration list. Deleting one star now correctly yields an emphasis decoration rather than an empty list; the exact fallback ranges and source are asserted.
- **Final sequential UI handoff: 7 passed / 5 non-target cases skipped**, **52.35s**, two files (`.agent/phase42-final-handoff-ui.log`): six new formatting cases plus the raw-source save/Auto-save/reload regression. Four themes verify H1–H6 size hierarchy, strong700/italic/strike/code/highlight, exact CRLF/Unicode file bytes, source clipboard, neutral source reveal, focused/unfocused selected-code paint and zero edit/undo/redo RPCs for presentation. The native heading drag expands/contracts/reverses over wrapped and nested formatting, retains exact anchor/head and unchanged heading inner DOM during the gesture, then preserves DOM/CM endpoints and clipboard on release. Click reveal, heading/highlight delimiter edits, keyboard/workbench Undo/Redo and exact saved CRLF text pass.
- Earlier targeted accepted regressions: **13 passed / 1 failed**, **165.77s**, four files (`phase42-regression.log`). Native drag/lifecycle/IME/remote-edit behavior, final-line/EOF variants, clipboard/source preservation, dirty-close, native history and the old strong/viewport cases passed. The save test's failure compared rendered `Saved` with raw disk `# Saved`; the document/disk correctly retained Markdown. Changed only that test's reader to the shared CodeMirror source snapshot, preserving exact disk, dirty-state and reopen/reload expectations. Isolated corrected case passed (**11.79s**), then passed again in the final handoff above. All 20 distinct old/new UI cases passed across these runs; no clean combined20-case run is claimed.
- The first new UI run was **6/6**, **51.99s**, but screenshot review then exposed the selected-code fill defect. The added HC Light assertion failed before CSS correction (**11.91s**, other five cases skipped). Post-fix new UI passed **6/6**, **49.21s**, and passed again in the final handoff after the Setext range correction. Retained logs: `phase42-ui-{first,final}.log`, `phase42-selection-red.log`, `phase42-save-final.log`. Screenshots remain ignored under `packages/foam-vscode/out/ui-test-results/formatting/`; HC Light selected source was directly inspected and readable after the fix. No data-integrity failure was reproduced.
- Strict host/shared and Webview checks, extension compilation and Webview builds passed. Required baseline root build passed all six workspaces (**17.27s**) after `yarn.cmd` installation hit the existing Yarn-cache EPERM. Oxlint's accepted Windows Application Control limitation remains; lint was not rerun or bypassed. No unrelated monorepo suite or VSIX packaging was run.

### Limits and manual UAT

The [engine design](design/DECORATION_ENGINE.md#phase-042-implementation--2026-12-13) records the parser and layout decisions. Setext's empty underline row is intentionally retained. Inline-code interior source whitespace and the existing highlighter's heading underline are retained; comprehensive typography/spacing remains Phase04.4. Highlight uses exact `==` runs with no whitespace directly inside a delimiter and does not define an independent Foam semantic grammar. Existing CommonMark/frontmatter interpretation is unchanged; source round trips remain exact. No list/task/blockquote/callout/fenced-code/table/math/image/Foam renderer was added.

The accepted Native Drag adapter and its public offset mapping are unchanged. Automated gesture results do not replace physical cross-boundary UAT on the new heading layout. The accepted historical Light Modern validation risk remains tracked for Phase04.4; its investigation was not reopened. No new physical Vietnamese IME pass is claimed for these added renderer types; accepted Phase04.1 evidence and synthetic regressions remain distinct.

Use `packages/foam-vscode/src/vscode/features/live-editor/test/formatting.md` as the concise fixture:

- [ ] Confirm all heading levels, Setext, both strong/emphasis forms, combined forms, strike, highlight and literal code. Check Dark/Light/HC, neutral revealed delimiters and readable focused/unfocused selection.
- [ ] Click each construct, arrow across both boundaries, edit delimiters, then Undo/Redo via keyboard and workbench. Save/reopen and compare the intended raw Markdown, CRLF and Unicode.
- [ ] Narrow the editor until a formatted heading wraps. Drag through nested syntax, expand/contract/reverse across Explorer, release outside, return and click. Confirm stable anchors and copied source; repeat near the final line.
- [ ] Use real Vietnamese Telex inside a heading and highlight/code: cancel and commit, then Undo/Redo while checking a native split. Navigation alone must leave the tab clean and source unchanged.

**Handoff:** `.agent/phase-04.2-review.patch` includes source, tests, fixture, dependency declaration and documentation, including new files. Existing Progress content and the index are preserved. Review/UAT should precede acceptance or Phase04.3 authorization. No commit, push, PR, VSIX or Phase04.3 work was performed.

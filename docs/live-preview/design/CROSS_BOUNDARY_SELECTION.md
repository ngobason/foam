# Phase 04.1d: cross-boundary selection feasibility

## Current accepted state — 2026-12-13

**Phase04.1 is functionally accepted for the tested Windows scope.** Following architect review of the Phase04.1g diff and this report, the user reports final production physical UAT **5/5 PASS**: last-line selection without and with trailing newline, reversal, outside release with clipboard integrity, and neutral delimiter color. All other requested production UAT was reported passing in Phase04.1f. These supplied physical results close the prior targeted-retest gate; they are not a new automated run or an independent inspection by this agent.

The architect approves AST decorations, Native Drag with drawSelection, the local gesture lifecycle/stabilization, scoped gutter pointer transparency, neutral editor-foreground delimiters, TextDocument authority and ADR-005. The intermittent Light Modern empty-selection failure remains unexplained, with original assertions and diagnostics retained. Based on latest3/3 repetitions, successful user UAT and no reproduced data loss, the architect accepts it as a **tracked validation risk rather than a closure blocker**. Revisit in Phase04.4 or earlier if reproduced. The historical19/20 combined result remains19/20; passing retries do not establish a root cause.

CDP delivery limitations, cross-platform/Web/remote/minimum-host validation gaps, Oxlint environment restrictions and ADR-005 deferrals are unchanged. Phase04.2 is next planned and has not started. All gates and recommendations below describe their phase's historical evidence; this accepted state supersedes their pending/blocking status without deleting that evidence. Closure performs no new builds/tests or production edits and makes no Git commit/push.

## Historical Phase 04.1g boundary fix and acceptance gate — 2026-12-13

The user reports **production physical selection now follows the pointer outside the editor**, with all requested UAT passing except final-line dragging and the blue delimiter preference. The architect accepts the overall native-drag architecture subject to those remaining concerns. These are supplied acceptance reports, not new automated or independently inspected physical traces. No feasibility matrix or full physical UAT was repeated.

### Reproduced endpoint failure and minimal fix

The new forward-destination probe starts at offset3 in `first river\nsecond bridge\nfinal shore` (length37). Right space beside/below the final line reaches37. After selecting below EOF, moving left to the gutter beside the last line (page x≈370.8/y≈154.6; child content left=20) incorrectly retains **3/37**, rather than contracting to **3/26**. DOM and CM agree on37 and the clipboard follows that range: this is an endpoint/hit-testing failure, not a painting-only issue. Removing the nonselectable gutter from pointer hit testing in an isolated control makes the same contraction pass, including the trailing-newline variant. Logs: `.agent/phase41g-end-red.log`, `phase41g-gutter-control.log`.

Production now adds `foam-native-drag` to the editor only for an eligible active gesture; the corresponding CSS makes `.cm-gutters` pointer-transparent. Layout, text, paint, coordinate calculations and browser selection stay unchanged. Finish, text-change cancellation and disposal remove the class. Normal gutter interactions outside that gesture retain their existing handling. No new pointer handler, coordinate clamp, OS hook or selection-system replacement is shipped. Existing stabilization/release and history ownership are preserved.

Additional probes clarified two incorrect initial references. Native VS Code selects **Ln3/Col1** below the document on the left, versus **Ln3/Col12** on the right; below-left is not universally EOF. The final wrapped-row left boundary is314 at the actual gutter coordinate, versus315 at the initially queried text-interior coordinate. The final tests assert the correct geometry-specific endpoints. An expanded-content CSS experiment and a below-final-caret endpoint-correction experiment were rejected and removed; their failures/results remain in `phase41g-{surface-final,edge-repair,native-eof}.log`. None is part of production. No correct expectation was weakened to conceal an observed defect.

The final focused native/reference + production EOF + production native-drag run passed **4/4, 59.50s** (`phase41g-final-regression.log`). The four production document variants cover wrapped/unwrapped final text with/without a trailing newline, right/left space beside/below the last visual row, contraction/re-expansion, exact final character/length, DOM/CM endpoints, actual clipboard, unchanged disk/source and zero edit RPCs. Outside vertical EOF samples are explicitly labelled **CDP**; they retain the known missing-event behavior and are not counted as physical continuous-selection proof. The unchanged native-drag regression passes wrapped anchors, outside/missing-release recovery, clipboard, keyboard, synthetic IME/cancel/blur, remote updates, synthetic drag/drop/native Undo and disposal. The user's exact new physical final-line path has not been traced; confirmation of this targeted fix in production remains required.

### Neutral delimiter foreground and visual evidence

Revealed markers and nested highlighter spans now use scoped `--vscode-editor-foreground`, reusable by future handlers. Strong content remains computed **700**. Existing selected-text foreground/background rules remain higher precedence. The new neutral assertion first failed on Dark Modern blue **rgb(77,170,252)** versus editor foreground **rgb(204,204,204)**; all four theme tests pass after the fix (**25.38s**), with actual editor screenshots before/after and after selection.

| Theme | Final delimiter/editor foreground |
| --- | --- |
| Dark Modern | rgb(204,204,204), bright neutral gray |
| Light Modern | rgb(59,59,59) |
| High Contrast Dark | rgb(255,255,255) |
| High Contrast Light | rgb(41,41,41) |

Actual Dark captures: [before blue](../../../.agent/phase41g-delimiter-before/revealed-delimiters-remain-readable-in-default-dark-modern/after-default-dark-modern.png), [after neutral](../../../.agent/phase41g-delimiter-after/revealed-delimiters-remain-readable-in-default-dark-modern/after-default-dark-modern.png), [selected neutral](../../../.agent/phase41g-delimiter-after/revealed-delimiters-remain-readable-in-default-dark-modern/selected-default-dark-modern.png). Both directories retain all four theme pairs. The legacy capture filename says `after` in the before directory; that directory is an immutable copy made before styling changed. Dark before/after images were directly inspected. Logs: `phase41g-delimiter-{before,after}.log`, `phase41g-color-red.log`.

### Remaining validation and recommendation

Light Modern completed **3/3 bounded unchanged repetitions**, runner times **9.04, 8.70, 8.95s**. No failure occurred to generate new failure diagnostics; the existing diagnostic collector and `lpha` expectation remain intact. The Phase04.1f intermittent empty-selection cause is **still unexplained**, not reclassified as harmless by these passes. Logs: `phase41g-light-{1,2,3}.log`.

Focused units **78/78, 3.10s**, strict host/shared/Webview checks, compilation and necessary Webview builds passed. Root baseline build10.90s used installed dependencies after the existing cache EPERM. No unrelated monorepo tests or security/dependency changes were made. Delimiter contrast, native history, immediate synchronization, IME architecture and dirty-close assertions are retained. No source/data loss was observed.

Final added cleanup/painting assertions and existing horizontal reversal regression also passed **3/3, 46.58s**, with three non-target cases skipped (`phase41g-cleanup-horizontal.log`). They require the gesture class to disappear, gutter pointer events to return to `auto`, visible selection rectangles, exact EOF clipboard and unchanged source. Selected High Contrast Light was directly inspected and remains readable. No further unexplained failure occurred in the final focused runs.

**Recommendation:** accept the architecture and the measured fixes for review; close Phase04.1 only after a short production retest confirms the reported final-line symptom and neutral color. Keep the intermittent Light result as an unresolved validation risk requiring architect disposition; passing retries are not its root cause. Do not repeat accepted full UAT.

Retest only: (1) from earlier text, drag beside/below wrapped and unwrapped final lines in Explorer, then right space to the final character; include a trailing-newline note and reverse direction; (2) release outside, return and copy the exact selected Markdown; (3) check revealed markers and selected text in Dark and your preferred theme. Report the specific coordinate/endpoint mismatch if the physical symptom remains. No commit, push, VSIX or Phase04.2 work occurred.

Earlier sections below retain the preceding phase evidence and decisions.

## Historical implementation gate: Phase 04.1f — 2026-12-13

**Native drag is integrated in production under the architect's conditional authorization. Final acceptance remains qualified.** The contributor supplied architect-reviewed observations from a 46-second physical recording of Native ON + Live Preview + stable DOM + wrapped fixture, cancellation off. Expansion/contraction and wrapped selection continued across the boundary, sampled DOM/CM endpoints agreed and source stayed exact. At ~00:29: 125/81, dragging=true, delimiters=0, changes=0. At ~00:31–33: 125/0, dragging=false, delimiters=2, pointerup/mouseup/end:pointerup counts each 5, changes=0, with the pointer in Explorer. This supports outside release in that recorded case. Actual clipboard and precise click latency were not established by the recording. This agent did not independently inspect the video. Earlier automated missing-release evidence remains valid.

### Production contract

`webview/native-drag.ts` installs a per-view ViewPlugin before `livePreview`. It delegates only a single-range, editable, ordinary primary mouse single click in a CM text line, outside an existing nonempty selection. Touch/pen, modifiers, multi-clicks, read-only content and uneditable widgets retain CM handling. Existing selected-text drag/drop is left to CM. The eligible capture-phase listener stops that mousedown's propagation without preventing its browser default. This uses public ViewPlugin/DOM/position APIs, but relies on CM 6.44.2's built-in content mousedown handler being downstream and canceling native selection; audit this ordering on upgrades.

While the gesture is active, only preview decoration recomputation is held; drawSelection and CM's DOM observer keep updating. The same decoration set is mapped through updates, as with existing composition stability. Any document change ends the gesture and recomputes presentation immediately: text, remote changes, synchronization and native history are never buffered by this feature. Composition is still a separate condition with its existing end refresh. No changes to TextDocument authority, transport, history ownership, CSS or dependencies were required.

Delivered pointerup/mouseup, cancellation, focus leaving the editor, window blur, keyboard input, composition start and a move with no primary button end stabilization. No duration timeout is used. If release is missing outside, the last presentation remains stable until a zero-button re-entry or another cleanup signal. End refresh runs in a microtask, reads local focused DOM endpoints through `posAtDOM`, dispatches only selection and recomputes preview. A document change, newer active gesture or disposal invalidates that queued refresh. Disposal removes all listeners. Ordinary click reveal completes upon release, with no timer delay; physical perceptual latency still needs final UAT.

The renderer contract and block-widget boundary are in [Decoration engine](DECORATION_ENGINE.md). Research surfaces remain test-only. Packaging excludes `src/**`, research output `out/vscode/features/live-editor/test/**` and now compiled `out/**/*.ui.*`; no VSIX was generated.

### Actual regression outcomes

- New production wrapped regression was first **red** (2 revealed markers during the held drag, required 0), then passed after integration. It preserves anchor105 through heads75/25/90/12, verifies exact DOM endpoints after reveal, actual clipboard, and preserved anchor/head plus DOM/CM agreement after outside release/re-entry. The old disposable release test was also strengthened to require endpoint preservation and DOM/CM agreement.
- The final expanded production case **passed, 16.64 s runner time**: ordinary click reveal, double/Shift click, keyboard selection, copy across hidden Markdown (including `**`), cancel/blur/composition event simulation, remote file reload during a held gesture, zero outbound edit/history requests for selection-only operations, synthetic CM drag/drop followed by VS Code Undo, and disposal during a gesture. Synthetic drag/drop and composition are adapter evidence, not physical OS interaction acceptance. Logs: `.agent/phase41f-{red,green,native-final,native-clipboard}.log`.
- Combined production UI run: **19 passed / 1 failed, 163.90 s** across six files. Passed dirty-close, native history, dirty reload, Dark/Light preview navigation, nested syntax, source/CRLF/Unicode checks, wrapped/horizontal selection, four delimiter contrast themes, and the new lifecycle/remote-update case. The sole failure was existing Light Modern selection expecting `lpha` but observing an empty string. An unchanged diagnostic rerun passed (**8.23 s runner time**); its cause is **not established**. Failure-event diagnostics were added without weakening the expectation. This is an unresolved selection acceptance concern, not a clean full regression result or proof of harmlessness. Logs: `phase41f-regression.log`, `phase41f-light-diagnostic.log`.
- **78/78 focused units passed, 5.08 s**. Root six-workspace baseline build passed **9.79 s**; the production Webview was rebuilt after implementation. Final strict host/shared/Webview checks, extension compilation and changed-source formatting passed. The existing Yarn-cache EPERM prevents a fresh install; installed dependencies were used. Prior Oxlint Application Control limitation remains; no clean lint result is claimed. Runtime versions remain those recorded below.

No data-integrity failure was reproduced. The new code is integrated for review; **unconditional acceptance remains blocked by disposition of the intermittent Light selection failure and final physical production UAT**. CDP freezing outside is not evidence against the supplied physical success. No previous feasibility matrix or four-mode physical control was repeated. No commit, push, VSIX, dependency update or Phase 04.2 work occurred.

### Final production UAT

Use a development window loading this checkout's rebuilt extension, not an older installed VSIX:

1. Click wrapped/nested bold, then type immediately. Check reveal on completed click, unchanged delimiter contrast, double/Shift click and keyboard selection in Dark/Light/High Contrast. Include the previously intermittent Light `alphabet river` drag selecting `lpha`.
2. Drag from later text through wrapped Markdown into Explorer; expand, contract and reverse without re-entry. Release outside, wait, return without holding, then make a fresh click. Check stable anchor/direction and no resumed drag.
3. Copy selections spanning hidden/revealed markers and compare actual clipboard Markdown. Drag selected text, Undo/Redo with keys and menu, save/reopen exact CRLF/Unicode source.
4. Exercise real Vietnamese IME commit/cancel, keyboard interaction after an outside drag, focus loss, native split-editor changes during a gesture and dirty-close/Don't Save. Report any endpoint collapse, source loss or Light-theme empty selection. Physical production success is not inferred from the disposable recording.

The Phase 04.1e gate below is historical and superseded by this conditional integration and its measured limitations.

## Historical gate: Phase 04.1e

**Raw physical feasibility is established; production integration remains withheld.** The architect reviewed the user's 56.7-second recording: standard CM freezes with drawing on or off; native drag continues with drawing on or off. DOM/CM offsets agree in the sampled frames, source is exact, and document-change counts are zero. Native movement counters increase between sampled frames; this does **not** establish operation without JS movement events. The architect prefers keeping `drawSelection`.

| Recording time | Mode | Anchor/head |
| --- | --- | --- |
| 00:04 / 00:06 | CM ON | 58/46 → 58/46 |
| 00:26 / 00:30 | CM OFF | 58/46 → 58/46 |
| 00:40 / 00:42 | Native ON | 58/0 → 58/46 |
| 00:48 / 00:50 | Native OFF | 58/46 → 58/35 |

This is architect-reviewed physical evidence supplied by the contributor, not a fresh video inspection by this agent. It supersedes the pending raw physical comparison below. It is not production Live Preview acceptance. Neither the 19-control matrix nor the four raw controls was repeated.

### Wrapped preview intervention

Added an opt-in **Hold preview DOM during native gesture** checkbox to the disposable control. It reuses the production `InlinePreview` engine through a test-only ViewPlugin. While the scoped eligible primary gesture is held, selection/viewport updates retain its decoration set; CM's observer continues importing selection and `drawSelection` remains enabled. A document change immediately ends stabilization and recomputes against the new source instead of delaying text. Composition has its own condition; this experiment does not alter production IME handling.

With stabilization off, the prior wrapped trace loses anchor 105 and collapses to 65/65 during delimiter reveal. With stabilization on, the retained assertion now **passes**: anchor **105**, heads **75 → 25 → 90 → 12**, exact DOM/CM/source agreement and zero document changes. On in-frame release, recomputation preserves **105/12**; actual Unicode clipboard matches the CM source slice, Shift+Right reaches 13, and double-click selects `bridge`. The controlled intervention identifies selection-driven decoration DOM changes as the trigger in this reproduced fixture; the exact Chromium internal mechanism is not isolated. This is automated in-frame evidence, not physical wrapped acceptance.

### Lifecycle result and stopping point

The experiment ends stabilization on delivered mouseup/pointerup, pointercancel, blur, composition start, or zero-button mousemove on re-entry. Plugin disposal clears state/removes the scoped listener. Source changes cancel the hold; their interaction with an ongoing native gesture is not validated. No global event suppression or private CM member is introduced. The capture listener still depends on the installed CM behavior that stopping propagation before its content mousedown handler bypasses custom selection while browser defaults and the DOM observer remain active.

The focused outside-release run observed **105/81** with `dragging=true` and hidden delimiters after release outside (no release notification delivered). Re-entry with no button changes `dragging=false`, reveals the delimiters and retains **105/81**, exact source and zero document changes. Thus re-entry fallback works in this measured path, but termination **while remaining outside** is not demonstrated. No timer guesses whether a physical button is held.

**Decision: stop at the production gate.** The initial wrapped anchor defect has a successful bounded stabilization experiment, but reliable lifecycle and ordinary click reveal are not established. Holding from mousedown postpones reveal until release even for a click; a production design must distinguish that from a drag without reintroducing the initial DOM mutation. Focus/cancel/disposal/remote-edit paths are implemented or scoped in the experiment, not exhaustively verified. Nested syntax, IME, selected-text drag/drop, modifier gestures, theme rendering and native history remain integration risks. No production edit-RPC/history guarantee is inferred from a fixture without transport or a history stack. No production implementation or architectural workaround is shipped, and no deferral is approved.

Reproduce only this experiment: `run.cjs --cm-stable`. It passed the wrapped assertion, clipboard/keyboard/double-click checks and re-entry cleanup; local logs are `.agent/phase41e-{stable,release}.log`, full release trace is excluded output `cm-stable-release.json`. Root build **11.29 s**, strict production checks, extension compilation and strict fixture browser check passed. Install retains the existing Yarn-cache EPERM. Production, delimiter contrast and dirty-close correction remain unchanged.

For focused physical follow-up, run `run.cjs --prepare-cm`, reopen the disposable host and choose **Selection Spike: Open CodeMirror controls**. Choose Native drag / drawSelection ON with Live Preview, Wrapped fixture and Hold preview DOM enabled. Check expansion/contraction/reversal and clipboard, release in Explorer without re-entry and observe `dragging`, then return without holding. Export trace before changing modes. This tests the new wrapped/lifecycle hypothesis; do not repeat the four raw controls. There is no production UAT checklist because integration did not pass the gate.

The earlier sections below are retained investigation history; pending raw-physical statements and earlier stopping recommendations are superseded by this section.

**Current decision after physical follow-up: do not defer.** The user reports that plain HTML, textarea and contenteditable all continuously select while a physical mouse moves vertically in Explorer without re-entering the Webview. Both default-cancellation and explicit-capture options were disabled. The architect rejects deferral. The requirement remains blocking; the original automated matrix cannot establish a platform limitation for physical input.

This is user-reported physical evidence, **3/3 controls**, distinct from the CDP measurements below. No physical event trace or selection-offset sequence was supplied, so whether JavaScript received outside movement/selectionchange events in those successful gestures is unknown. The physical result demonstrates the native-selection capability in the user's environment; it does not yet demonstrate CodeMirror state synchronization.

The follow-up is restricted to native selection versus installed CodeMirror. A disposable five-mode control now compares native contenteditable, minimal CM with `drawSelection` on/off, and scoped browser-drag delegation with drawing on/off. All use the same four-line source, 700px width, 120px height, zero text padding and 16px/24px monospace geometry. The 19-control matrix was **not** repeated. See [physical CM procedure](#physical-codemirror-follow-up) below.

The decoration architecture, user-reported 10/11 UAT including real Vietnamese IME, and Phase 04.1c delimiter fix remain accepted evidence. No production selection, synchronization, history, dependencies or CSS changed in this spike. Finite negative experiments do not establish universal impossibility.

## Runtime and evidence scope

- Installed VS Code **1.150.0**, commit `c1c08d4bc39acf595a956a93846b9cd257d466af`, Windows x64. Disposable Webview runner read live `process.versions`: Electron **43.8.13**, Chromium **150.0.7871.250**, V8 **15.0.245.31-electron.0**, embedded Node **24.22.3**. Installed application manifest agrees with the Electron version.
- CodeMirror view **6.44.2**, state **6.7.6**, commands **6.11.2**, Markdown **6.5.3**. Inspected installed `@codemirror/view/dist/index.js`, not an assumed upstream version.
- Standalone browser: installed Microsoft Edge **158.0.4370.61**, headed, default security settings. Its reduced user agent reports Chrome **158.0.0.0**; the exact underlying Chromium build was not independently resolved. This is a second engine version, not an Electron-versus-browser comparison at identical Chromium revisions.
- Runner: Node **24.21.0**, Yarn **1.22.22**, Playwright **1.59.1**, Vitest **3.2.7**. `nvm use` is unavailable. `yarn.cmd` failed at the existing cache EPERM; root build passed with installed dependencies, all six workspaces, **37.62 s**.
- All automated gestures below use Playwright/CDP mouse input. `isTrusted: true` distinguishes browser-dispatched events from DOM `dispatchEvent`; it does **not** establish physical mouse equivalence. Earlier reports' “real mouse” automation has the same qualification. Physical native HTML now passes by user report, while these historical CDP observations remain failures.

Full local JSON traces are under `packages/foam-vscode/out/vscode/features/live-editor/test/cross-boundary/`, one file per configuration. Local transcripts: `.agent/phase41d-{webview-validated,browser-final,cross-port}.log`; final formatted/CSP fixture smoke: `phase41d-webview-csp-final.log`. These are disposable evidence, not packaged assets. The compact observations below make the findings reviewable without those ignored files.

## Original automated questions and controls (historical)

H1: browser-native text selection might establish a routing path that CodeMirror's custom selection does not. Test plain selectable `<pre>`, native `<textarea>` and `<pre contenteditable>` in a new Webview created only through `createWebviewPanel`. No CodeMirror or Foam code loads in this control. The HTML and event logger are identical in standalone controls.

H2: native mousedown default behavior might be necessary for outside delivery even when explicit capture is acquired. Compare contenteditable with capture and with/without **mousedown** `preventDefault`. Do not cancel pointerdown: that would suppress compatibility mouse events and introduce another variable. This tests native selection initiation, not another attempt at the three rejected CodeMirror capture variants.

H3: a cross-origin security check might explain the missing events. Compare same-origin, same-site/different-port cross-origin, and cross-site/different-hostname cross-origin frames. Hostnames are `localhost` and `127.0.0.1`; servers bind only to loopback. No site-isolation/security switches are changed.

Each gesture starts on line four, crosses left and remains outside while moving beside lines **3 → 2 → 1 → 3**, releases outside, then moves back inside with no button held. Four 100 ms outside samples separate event delivery from selection paint. Distinct gestures are separated by 650 ms. Every final configuration asserts an actual surface pointerdown, exact unchanged source, and unchanged selection on return after release. Measurement completion is not a pass of the continuous-selection requirement.

Fixture, UTF-16 line starts **0, 21, 35, 46**:

```text
first **bold** river
second bridge
third bank
fourth shore
```

At x left of the text, Chromium's sampled caret offsets are the line starts **35, 21, 0, 35**. Plain/contenteditable anchor is **55**. Textarea records sorted `selectionStart/selectionEnd` in the JSON's `anchor/head` fields plus `direction: backward`; its moving endpoint is therefore the first number.

| Control | Outside offsets at the four stops | Outside child move/up delivery |
| --- | --- | --- |
| Native VS Code editor, Phase 04.1c positive control, reused | Status follows Ln 3 → 2 → 1 → 3; 21 → 35 → 56 → 21 selected | Continuous selection demonstrated; native event internals not instrumented |
| Production / preview-disabled / minimal CM, Phase 04.1b–c, reused | CM head freezes at 35 rather than required 21 on second stop | No outside pointermove/mousemove; three capture variants acquired capture without fixing delivery |
| New Webview, plain / textarea / contenteditable | Plain/CE: 55/35 at every stop; textarea: [35,55] backward throughout | Zero outside pointermove/mousemove, zero pointerup/mouseup |
| New Webview, CE + explicit capture | 55/35 throughout | Same absence despite gotpointercapture |
| New Webview, CE + capture + canceled mousedown | No native selection initiated | Same absence; cancellation does not restore routing |
| Standalone top page, all three surfaces | Plain/CE heads 35 → 21 → 0 → 35; textarea starts follow the same sequence | Movement/release delivered in the page; no iframe boundary involved |
| Standalone same-origin iframe, all three surfaces | Same continuous sequence | 110 combined pointermove/mousemove records at child x < 0; pointerup and mouseup delivered |
| Same-origin iframe, CE + capture, default allowed / canceled | Allowed: continuous; canceled: no selection | Both receive 110 outside movement records and release events |
| Standalone cross-site iframe, all three surfaces | Same freeze as Webview | Zero outside movement or up events |
| Cross-site iframe, CE + capture, default allowed / canceled | Allowed: frozen; canceled: no selection | Neither gets outside movement/up events |
| Same-site cross-origin iframe, CE, different port | Head 35 → 21 → 0 → 35 | 110 outside movement records; pointerup and mouseup delivered |

**19 new configurations measured:** five Webview, thirteen initial browser configurations, one different-port control. All retain exact source and stop changing after outside release/return. Plain browser selection does not bypass the failure in the tested Webview or cross-site CDP path. Cancellation controls confirm native default behavior creates the selection, but it does not account for the difference in event delivery. Cross-origin status alone is insufficient: the different-port control succeeds.

## Trace excerpts

Final Webview plain-text run, page coordinates: surface x≈396.8/y≈157.8, outside x≈272.8 in Explorer; y≈217.8, 193.8, 169.8, 217.8. Child coordinates are relative to the inner frame, not these page coordinates.

```text
pointerdown    child x=124 y=174 buttons=1 trusted=true target=surface
mousemove     last held-button record child x=9 y=160
outside stops anchor/head: 55/35, 55/35, 55/35, 55/35
pointerup / mouseup / pointercancel: none delivered to child
return after release: 55/35, unchanged
```

The plain trace contains 16 pointermove, 16 mousemove, one pointerdown, one mousedown and seven selectionchange records. Browser-native selection can settle after the last JS event: the final stable head is 35 even when the event listener observed 46 during the last in-frame movement. This is why snapshots are sampled after movement rather than inferred from that listener alone.

Representative standalone same-origin contenteditable:

```text
last held mousemove: child x=-80 y=130 buttons=1
outside heads: 35, 21, 0, 35
pointerup: child x=-80 y≈130.6; mouseup: x=-80 y=130
```

Cross-site contenteditable instead ends its held movement stream at child x=0/y=141 and freezes at 55/35. In explicit-capture native HTML controls, both cross-site iframe and Webview report capture true immediately after outside release, then lostpointercapture on re-entry and capture false. No outside pointerup/mouseup/pointercancel reaches the child. This differs from Phase 04.1c's CM capture-state snapshot after release; it is not a claim that capture always persists. Selection remains unchanged after release/return in every measured native HTML control.

## Confirmed facts and remaining hypotheses

**Confirmed in the recorded CDP input paths:** missing outside events precede the missing CodeMirror update; native HTML is affected without CodeMirror; the same-origin and same-site cross-origin controls receive negative-x events; the cross-site control does not. Neither disabling decorations nor native mousedown selection nor successful explicit capture demonstrates the required Webview event stream **under that automation**. Physical native HTML contradicts extending this observation to physical selection. Unchanged source assertions cover the controls; the HTML fixture has no document RPC transport at all. Prior production CM tests separately measured zero `document.edit` RPCs.

**Not confirmed:** the Chromium component responsible, whether renderer-process separation is necessary, whether Electron adds another failure, and whether physical input behaves identically to CDP in each native HTML control. A cross-site/OOPIF routing path is a plausible hypothesis, not a demonstrated root cause; renderer target/process topology was not measured. The browser and Electron revisions also differ.

The same automation succeeds in native VS Code, standalone text and same-origin/different-port frames. That rules out a universal inability of the runner to drag outside a surface. It does **not** rule out a CDP problem specific to cross-site frames. A separate test-only Electron `sendInputEvent` attempt delivered no in-frame pointerdown and is an invalid positive control; it supplies no cross-boundary evidence. Its source/logs are retained in `.agent/phase41d-alternate-input.cjs` and `phase41d-electron-input*.log`; the invalid adapter is omitted from the delivered fixture. A later alternate-input attempt failed at command-palette startup, also without selection evidence.

## Source/API review and research leads

Installed CM `MouseSelection` registers document mousemove/mouseup, selects from delivered coordinates, and destroys the gesture when a later move has `buttons == 0`. Its mousedown handler uses custom selection. No coordinate clamp can recover vertical information that never arrives. This is separate from the browser's native selection path tested above.

[Pointer Events issue 493](https://github.com/w3c/pointerevents/issues/493) describes captured iframe drags losing events outside, and discussion questions the specification's cross-frame behavior. It is a relevant hypothesis lead, not a result for Chromium 150 or a public host relay API.

[Chromium issue 41302601](https://issues.chromium.org/issues/41302601) originally concerns parent capture moving **into** an iframe. Later comments describe the opposite direction; a January 2026 Edge report could not reproduce the original case. It does not identify the present failure or establish an applicable fixed version. These details were accessible through the search index; direct issue rendering exposed only sign-in.

[VS Code issue 140101](https://github.com/microsoft/vscode/issues/140101) led to pointer capture in Workbench controls, including editor content. Those controls begin in the parent Workbench. Their success does not establish child-to-parent capture continuity for a Webview.

Reviewed [current `webviewElement.ts`](https://github.com/microsoft/vscode/blob/main/src/vs/workbench/contrib/webview/browser/webviewElement.ts) and checked the corresponding installed minified methods: `windowDidDragStart/End` toggle the outer iframe's pointer events for Workbench drag/drop. They are internal methods, not extension APIs. Installed `browser/pre/index.html` separately forwards **inner → host** mouse activity (`did-mouse-move`) with screen coordinates. That is not a public outside-pointer subscription or a host → child relay. Current main is not substituted for the installed build: its service-worker revision differs; the exact installed-commit source URL was unavailable during research.

The [public Webview guide](https://code.visualstudio.com/api/extension-guides/webview), local `vscode` API declarations and installed preload show no supported extension API for subscribing to arbitrary Workbench pointer movement, changing outer-frame hit testing, or requesting a parent capture relay. `postMessage` transports data the sender already has; it cannot supply missing pointer coordinates. A synthetic child event likewise needs a real coordinate source.

## Original feasibility assessment (superseded by physical evidence)

The following assessment and recommendation are retained as historical content. **The recommendation to stop and propose a platform limitation is withdrawn.** No architect/user deferral is approved; the physical result warrants the focused CodeMirror investigation described below.

No minimally invasive supported solution met the decision gate, so **no production fix is proposed**. Expansion/contraction/reversal, wrapped delimiters, outside release, IME/history and zero-edit-RPC acceptance for a hypothetical fix cannot be claimed. Existing ordinary-selection/IME/history acceptance remains separate.

Keeping the current editor preserves its Desktop and future Web App dependency boundary. Native OS hooks/polling, Workbench injection, private IPC, security switches and editor replacement were excluded as requested. Pointer lock changes normal visible-pointer interaction and is not demonstrated as meeting the requirement; requesting it is not a justified solution.

A future **controlled parent host** could capture movement on the parent and relay coordinates, button/release/cancel state and geometry to the child. It would need lifecycle cleanup, focus handling, scaling and scrolling tests, and CM hit-testing integration. That may be browser-portable when the parent is owned, but stock VS Code exposes no demonstrated public API for it. Workbench internals would create host-version coupling and violate this task's constraints. Do not estimate that unsupported fork as a small Foam patch.

The finite spike leaves a small test-only fixture and one harness correction, with no production maintenance burden added. Further upstream diagnosis would need physical repros and potentially Chromium/VS Code owners; delivery time for a supported repair is unknown. Browser, OS and host upgrades can change the behavior, so any accepted limitation needs the runtime qualification and this reproducible control, not an unqualified impossibility statement.

**Historical recommendation (withdrawn):** end this implementation spike and propose the explicit platform-dependent limitation for joint architect/user approval. Keep the requirement blocking until that decision is made. Physical confirmation should accompany the decision; a physical result that differs from CDP reopens only input-delivery diagnosis, not a speculative production workaround.

## Physical CodeMirror follow-up

### Installed selection paths

Inspected `node_modules/@codemirror/view/dist/index.js`, view **6.44.2**:

- `handlers.mousedown` (around line 5108) creates `MouseSelection` for ordinary primary-button selection. `MouseSelection` (4878) listens for document mousemove/mouseup and selects using delivered coordinates. `runHandlers` (4675) calls `preventDefault()` when the handler returns true. Thus simply removing `drawSelection` does not opt out of custom mouse selection or cancellation.
- `drawSelection` (9750) installs selection/cursor layers, transparent native-selection styling and the internal `nativeSelectionHidden` facet. It does not install the custom mousedown behavior; CM state and the native DOM selection can still both exist. Painting alone is not evidence of the root cause.
- `DOMObserver.onSelectionChange` (7409) reads the DOM selection while the content is focused, flushes it through `DOMChange`/`applyDOMChange`, maps endpoints with `posFromDOM`, and dispatches a **selection-only** transaction when text is unchanged. `DocView.updateSelection` (3123) writes state back to the DOM only when needed. This existing path can import browser-native selection without a new text authority.
- `EditorView.domEventHandlers` returning true also prevents default; returning false allows CM's built-in handler. `mouseSelectionStyle` customizes range computation; returning null falls back to basic selection. Neither is a demonstrated “browser handles mousedown, skip CM but keep default” switch. `domEventObservers` explicitly do not suppress built-in handling.

These statements concern the installed implementation, not assumptions from a different CM release. Public declarations in the adjacent `index.d.ts` describe `ViewPlugin`, `contentDOM`, `dom`, `posAtDOM`, `posAtCoords` and DOM-handler behavior.

### Disposable prototype and authority

The new `cm-controls.ts` uses `ViewPlugin.define` and a capture-phase mousedown listener on the public `view.dom`. For an unmodified primary single click in content, outside an existing selection, it stops propagation before CM's custom mousedown handler, leaving browser default selection intact. It excludes multi-clicks, modifier gestures, composition and starts within an existing selection; those retain CM's usual paths. Listener cleanup runs on plugin destruction. This is a scoped browser/CM experiment, not an event-method monkey patch or a global cancellation change.

The prototype does **not** dispatch its own text or selection updates. CM's existing observer imports native endpoints. Read-only instrumentation compares `getSelection()` endpoints mapped with public `view.posAtDOM` against `state.selection.main`, including anchor/head direction, selected source and document-change count. A 100 ms timer samples changes without changing selection, so a physical trace can distinguish native evolution from JS mousemove delivery and from CM-state updates. Full event records include pointer/mouse down/move/up/cancel/capture, selectionchange, settled selection, copy, drag/drop and composition. No host-document RPC transport is present in this fixture; zero fixture document changes is not a new production-RPC measurement.

Five modes are available in the **same disposable Webview extension**:

1. Native contenteditable, the physical positive control.
2. Minimal CM, `drawSelection` on.
3. Minimal CM, `drawSelection` off.
4. Native drag delegation, `drawSelection` on.
5. Native drag delegation, `drawSelection` off.

All options default off. **Cancel mousedown** is a negative control for native/delegated starts. **Live Preview** adds the existing Markdown parser and production decoration plugin without modifying either. **Wrapped fixture** changes only this disposable text. No production import points back into these test controls; generated bundles remain under the previously excluded `out/vscode/features/live-editor/test/` tree. The delimiter contrast fix and dirty-close correction are unchanged.

### Measurements and decision boundary

Initial in-frame CDP control passed all four CM modes: anchor **55**, heads **38 → 25 → 48 → 12**, exact DOM/state agreement, unchanged source and zero document-change transactions. Standard modes record mousedown **prevented=true**, delegated modes **false**, with drawing either on or off. Shift+Right moves the head to **13** with matching DOM/state. Actual Ctrl+C clipboard content agrees with the CM source slice in all four modes; the first synchronous clipboard read was too early, and polling the same exact expectation passed. Copy-event payload is also checked, so an old clipboard value cannot satisfy the control by itself. Logs: `.agent/phase41d-physical-cm-{smoke-elevated,clipboard,clipboard-wait}.log`.

An expanded run initially observed **54 rather than 38** in a raw CM case; no diagnostic trace captured that original movement and its scheduling remains unresolved. The following instrumented run passed the four raw modes and their double-click checks, then found a decorated target at **10 rather than the pre-reveal 12**. DOM and CM both reported **55/10**: revealing the two opening delimiter characters shifts text under the pointer. Decorated checks therefore use the **final** public `posAtCoords` result, while raw checks retain their exact original offsets. This changes an invalid stale-coordinate target, not the requirement for exact DOM/state/clipboard agreement. The original failures remain recorded in `phase41d-physical-cm-preview{,-diagnostic}.log`.

The final expanded run completed **five configurations** (four raw CM modes plus unwrapped preview delegation), including exact clipboard, keyboard and double-click checks, then **failed the wrapped preview case**. The trace first records DOM/CM **105/105** on mousedown; while holding the button, subsequent updates collapse both endpoints together until **65/65**, selecting nothing. The final pointer maps to **73**, so this is not merely a stale pre-reveal endpoint. Source remains exact with zero document changes. The correct fixed-anchor expectation **105** is retained and fails. Log: `.agent/phase41d-physical-cm-final.log`; immutable failing trace: `.agent/phase41d-physical-wrapped-collapse.json`. No claim of a clean full prototype run is made.

One additional bounded control tests the specific hypothesis that **wrapping alone** causes that collapse: the same wrapped source with delegation/drawing on but preview off. It **passes** with anchor **105**, heads **75 → 25 → 90 → 12**, matching DOM/state, exact Unicode clipboard, Shift+Right and double-click, unchanged source and zero document changes. Log: `phase41d-physical-cm-wrap-final.log`; rerun: `run.cjs --cm-wrap-control`. An earlier attempt never reached the control because the command palette opened before command registration; the launcher now reopens the palette on that measured startup failure. Thus preview DOM/selection reconciliation during a native wrapped gesture is the narrower compatibility lead, not wrapping or drawing alone. Physical reproduction and the precise browser/CM interaction remain unverified.

**Current feasibility decision:** the native-drag path is technically plausible through public ViewPlugin/DOM APIs and the existing CM observer, and ordinary in-frame synchronization is demonstrated. **No production-ready solution is demonstrated.** The precise blockers are (1) pending physical cross-boundary DOM/CM/event-counter comparison, and (2) a failing wrapped preview gesture in the disposable prototype. Successful physical native HTML alone does not prove that CM's observer and drawn selection continue updating outside, or that decoration changes preserve a native gesture. Automated failure cannot disprove physical behavior. Stop at this bounded handoff; do not integrate the prototype, introduce host workarounds, or defer the requirement on the present evidence.

Root build passed all six workspaces (**12.10 s**) after the existing Yarn-cache install EPERM. Extension compilation, strict production host/shared/Webview checks, and a separate strict browser TypeScript check of `cm-controls.ts` passed. No production test or source changes were necessary in this follow-up; earlier production/dirty-close acceptance results below are historical. Formatting, syntax and incremental patch checks are recorded at handoff. No dependency was modified.

Remaining acceptance includes physical expansion/contraction/reversal and outside release; stable hidden/revealed delimiter and wrapped hit testing; exact copied Markdown; actual theme painting; selected-text drag/drop and modified gestures; real Vietnamese IME and VS Code-owned Undo/Redo; and zero production `document.edit` RPCs for selection-only operations. The isolated fixture intentionally has no independent undo stack or document host, so it cannot establish native history/transport compatibility. If physical raw delegation works, these checks must precede a production change; if DOM moves while CM remains stale, the precise next question is native selection notification/import, not a Workbench or OS relay.

### Minimal physical procedure

Prepare only the new control; no matrix or dependency install is required:

```powershell
node packages/foam-vscode/src/vscode/features/live-editor/test/cross-boundary/run.cjs --prepare-cm
code.cmd --new-window --extensionDevelopmentPath="D:\DACN\foam\packages\foam-vscode\out\vscode\features\live-editor\test\cross-boundary" --user-data-dir="D:\DACN\foam\.agent\phase41d-physical-cm-user" --extensions-dir="D:\DACN\foam\.agent\phase41d-physical-extensions" "D:\DACN\foam"
```

Run **Selection Spike: Open CodeMirror controls**. Leave checkboxes off. Begin near the end of `fourth shore`, hold the primary button, cross into Explorer, move beside lines **3 → 2 → 1 → 3** without re-entry, release, then return without holding. Repeat the four CM modes; the native baseline is available in the same menu. Check both **DOM head** and **CM head**, their direction, and whether pointermove/mousemove counters stop while offsets continue. Expected moving heads are **35 → 21 → 0 → 35**; the anchor depends on the start click. Selection must stay fixed after release/return. **Export trace** saves local JSON. Report mode, offset behavior, counters and release behavior; do not infer events from visible paint alone.

If delegation works, keep drawing on and repeat with **Live Preview**, then **Wrapped fixture**. Reverse direction, cross/reveal `**bold**`, copy with Ctrl+C, and check copied Markdown against `cm.selected` in the trace (DOM text alone may omit hidden source). Check Shift+arrows, double-click, drag selected text, both themes, and a fresh click after outside release. These are additional prototype checks, not approval to replace the production selection path. In-frame instrumentation can be rerun with `run.cjs --cm-smoke`.

## Dirty-close regression, independently

This is separate from pointer routing. Phase 04.1c's two authoritative traces already show exact saved CRLF/Unicode text at v4, accepted ` discard` at v5, explicit Don't Save restoring saved text at v6, then close/reopen. Their passing status never proved the earlier stale-frame failures harmless.

Before changing the test, the unchanged UI case failed again: **43.40 s**, fallback waiting for a tab that had already disappeared (`phase41d-close-before-elevated.log`). Earlier Phase 04.1b failures queried the detached frame in the same fallback. A screenshot shows the editor closed. The fallback's assumption that an absent prompt means a still-live panel is demonstrably invalid. The failing run lacks an authoritative trace; its delivery ordering cannot be reconstructed or classified as data loss.

A temporary generated-host logger then independently recorded `TextDocument.getText()`, version, dirty state, open/change/save/close for an unchanged-test pass (**10.69 s**) and a corrected-test pass (**9.60 s**). The corrected trace again shows exact v4 saved text, v5 accepted discard, v6 restored saved source, close, and exact reopen. It reads the document after panel disposal without accessing any Webview frame. Local evidence: `.agent/phase41d-authority-before.jsonl` (both runs, grouped by URI) and `phase41d-close-{traced-before,after-traced}.log`.

The test now verifies dirty state and exact source **before** requesting Workbench close. It uses the close command, requires Don't Save, preserves every existing exact disk-byte assertion, and adds exact source verification in the newly acquired reopened frame. It removes the shortcut fallback that dereferenced a retired frame. The removed assumption is documented here; no correct data-integrity expectation was weakened. This tests host-accepted dirty text. It does not add a guarantee for input closed before host delivery or reopen that previously accepted limitation.

Rebuilt the Node host to remove the logger. Final clean-bundle `live-editor.ui.ts`: **6/6 passed, 67.15 s**, including dirty-close, save/native propagation, history, themed selection, drag/autoscroll, cut/paste restoration and dirty reload. **78/78 focused units passed, 3.42 s**; strict host/shared/Webview checks and extension compilation passed. No data loss was reproduced. The historical untraced failures' exact scheduling remains unknown; the confirmed harness defect is fixed, rather than asserting a production lifecycle cause from passing retries.

## Original HTML physical procedure (completed by user)

The user has completed the three Webview HTML controls successfully with a physical mouse. This earlier procedure and optional browser controls are retained for reproducibility; do **not** repeat the 19-control matrix for the current follow-up. The focused CM procedure above is the next required physical comparison.

The disposable fixture is under `packages/foam-vscode/src/vscode/features/live-editor/test/cross-boundary/`. It is never imported by production. Existing `.vscodeignore` excludes `src/**` and generated `out/vscode/features/live-editor/test/**`. No VSIX was built.

From the repository root:

```powershell
node packages/foam-vscode/src/vscode/features/live-editor/test/cross-boundary/run.cjs --prepare
code.cmd --new-window --extensionDevelopmentPath="D:\DACN\foam\packages\foam-vscode\out\vscode\features\live-editor\test\cross-boundary" --user-data-dir="D:\DACN\foam\.agent\phase41d-physical-user" --extensions-dir="D:\DACN\foam\.agent\phase41d-physical-extensions" "D:\DACN\foam"
```

1. Run **Selection Spike: Open controls**. Choose Plain; leave both checkboxes off. Use the physical primary mouse button, not automation or DevTools event dispatch.
2. Start near the end of `fourth shore`. Cross left into Explorer and move beside lines 3 → 2 → 1 → 3 without re-entry. Record the displayed anchor/head after each stop. A short screen recording can capture the live counters; **Export trace** saves full JSON locally.
3. Release in Explorer and return without pressing. Check selection remains fixed and a new distinct click works. Repeat with Textarea and Contenteditable. Only then compare capture and canceled-mousedown controls for H2.
4. Run `node packages/foam-vscode/src/vscode/features/live-editor/test/cross-boundary/run.cjs --serve`. Open its loopback URL in a normal browser. Compare `/parent`, `/parent?port=1`, `/parent?cross=1`; use the same physical gesture. Export each trace and note browser version. Ctrl+C in the terminal stops the disposable server.
5. Compare native VS Code on the same four-line note. It should follow movement in Explorer. Report surface, host/browser version, direction and release behavior, including any difference from automation.

Automation reruns: `run.cjs` (five Webview controls), `run.cjs --browser` (thirteen browser controls), `run.cjs --cross-port` (one same-site cross-origin control). No argument triggers a dependency download. `FOAM_SPIKE_CODE` and `FOAM_SPIKE_BROWSER` optionally select installed executables/channel for another host.

Pending now: physical CM confirmation and event traces; the wrapped preview/native-gesture compatibility failure; identical-version Electron/browser comparison; direct renderer/input-routing diagnosis; other OSes, browser engines, VS Code Web/remote and minimum supported host. Synthetic composition or unchanged production code does not constitute fresh physical IME validation. No commit, push, PR, package or Phase 04.2 work was performed.

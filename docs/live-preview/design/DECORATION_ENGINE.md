# Cursor-aware decoration engine — Phase 04.1

## Current accepted contract — 2026-12-13

Phase04.1 is functionally accepted for the tested Windows scope after user-reported final production UAT5/5 and architect approval. The accepted combination is the AST strong-emphasis engine, Native Drag with drawSelection/theme styling retained, per-editor gesture lifecycle and decoration-only stabilization, scoped gutter pointer transparency during eligible drag, and neutral `--vscode-editor-foreground` delimiter styling. TextDocument authority, immediate synchronization and ADR-005 remain unchanged.

Inline renderers retain layout-changing decoration DOM during an active eligible native gesture; document updates cancel stabilization immediately. Completion imports native anchor/head through public CM offsets before recomputation. Release/cancel/focus/keyboard/IME/disposal cleanup and zero-primary re-entry recovery remain part of the contract, without a duration timeout. Future block widgets still need direct state-provided decorations and their own mapping/lifecycle validation. The full production contract and gutter/color refinement are retained below.

The Light Modern intermittent empty-selection failure is an architect-accepted validation risk for Phase04.4 or earlier reproduction, not a current closure blocker. Diagnostics/assertions and historical failed runs are retained. Earlier experimental gates, pending manual checks and superseded styling in this document are historical unless explicitly part of the current contract. Phase04.2 is next planned, not implemented.

## Boundaries

The Webview's existing `markdown()` extension supplies the incremental Lezer tree. Foam's parser still owns workspace semantics. `preview-syntax.ts` reads syntax nodes; `preview.ts` owns CodeMirror decorations and update scheduling; `editor.css` owns visual styling. Neither module imports host services or sends RPCs. TextDocument authority, immediate synchronization and [ADR-005](../decisions/ADR-005-native-text-history.md) are unchanged.

The initial handler is `StrongEmphasis`. Its two direct `EmphasisMark` children identify the source delimiters. Content receives a bold mark; inactive delimiters receive built-in empty replacements. Both `**bold**` and `__bold__` follow the existing parser. Nested constructs keep their own delimiters. Escapes, code and incomplete source follow the parser rather than a second regex grammar. For example, `**one****two**` is one strong node with `one****two` content in the installed parser; the engine preserves that interpretation.

## Handler registration and layout

Register an inline handler in the node-name map in `preview-syntax.ts`. It returns the construct's source range, content range, direct delimiter ranges and CSS class. Add focused parser fixtures and styling alongside it. This deliberately small contract covers today's strong-emphasis slice without a renderer framework, widget base classes or configuration surface.

Inline marks may span lines. Inline replacements must not cover line breaks or create block widgets: CodeMirror computes function-provided plugin decorations after determining the viewport. The current replacements cover only two-character delimiters, including for multiline strong content.

Future block handlers that affect vertical layout must provide decorations directly through a `StateField` and `EditorView.decorations.from(field)`. They can share syntax-range and selection-intersection policy, but must not pass block widgets or replacements containing newlines through this viewport plugin. Add that provider when a block feature is requested; no block renderer is implemented here.

## Activity and editing policy

- A collapsed cursor activates a construct at either boundary or anywhere inside it. This reveals hidden characters before ordinary arrow navigation reaches them.
- A nonempty selection activates every construct it strictly intersects, including either delimiter. Touching an edge from outside does not activate it. Every selection range participates, with the same rule for forward and backward selections.
- An active child activates its enclosing strong construct through range intersection. Adjacent nodes are evaluated independently; a cursor at a shared boundary may reveal both.
- Bold content stays bold while syntax is revealed. Focus changes alone do not hide selected source. Existing focused/unfocused selection styling remains in place.

Syntax replacements are not registered as atomic ranges and install no custom deletion handlers. CodeMirror retains source coordinates and selection state; the accepted Native Drag adapter supplies the scoped mouse delegation described in the current contract. There are no replacement widgets, source edits or local text-history extension in this engine. The earlier claim of no custom mouse handling applied to the initial decoration-only slice, before native-drag integration.

## Updates, partial parsing and composition

`InlinePreview` caches syntax for visible ranges. A different document, tree identity or visible-range boundary triggers syntax analysis. Traversal is bounded to each visible range and deduplicates constructs spanning multiple visible fragments. Cursor-only updates evaluate activity against the cached constructs; unchanged activity reuses the decoration set. A change to activity rebuilds visible decorations, not the document's syntax ranges. Extremely long visible constructs can still require traversing a large enclosing subtree; this is not a large-note performance guarantee.

The engine reads the currently published syntax tree and never forces a full parse. Unsupported or not-yet-parsed source remains literal. The language extension's background tree publication causes a refresh even without a text or selection change. Viewport updates discover newly visible constructs, including enclosing multiline nodes. Sorting the resulting ranges handles nesting and disjoint visible fragments.

While CodeMirror reports `compositionStarted`, existing decorations map through changes without regenerating the composing DOM. A cancellable animation-frame callback after `compositionend` dispatches an effect-only refresh. It creates neither a document change nor a text-history entry; the existing synchronization listener still processes only `docChanged` transactions. The engine adds no transport delay. True OS IME remains a manual acceptance check, separate from synthetic composition coverage.

## Verification

`webview/preview.test.ts` covers actual Markdown trees, activity boundaries, multiple ranges, nesting, adjacent runs, escapes, incomplete source, edits, viewport changes, partial-tree publication and decoration reuse. `preview.ui.ts` drives real keyboard/mouse input in the production editor and observes the VS Code API boundary using a test-only initialization script. It reads source separately from the rendered DOM, whose inactive delimiters are intentionally absent.

Measured results and platform limitations belong in [Progress](../PROGRESS.md). Other Markdown handlers, source-editing widgets, semantic history grouping and Phase 04.2 remain outside this slice.

## Historical interaction investigation and verification maintenance

Phase 04.1c withdraws the earlier proposal to accept frozen cross-boundary selection. Continuous selection while the pointer remains in Explorer is required. Bounded standard capture experiments did not deliver outside-frame events on the installed host; no capture implementation was shipped. The required regression in `pointer-capture.ui.ts` remains failing. This is an experimental result, not proof of an unavoidable platform limitation. See Progress for event traces and unresolved acceptance.

Phase04.1c introduced the reusable `foam-preview-delimiter` mark, initially styled with `--vscode-textLink-foreground` and editor link/foreground fallbacks, including nested highlighter spans. That historical blue styling superseded the default highlighter's fixed dark `processingInstruction` → `meta` color; Phase04.1g subsequently replaced it with the accepted neutral editor foreground. Existing selected-text rules retain precedence. Strong content remains weight700; hidden delimiters remain empty replacements.

The references inspected for the experiment were [MDN pointer capture](https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture) and [VS Code issue 140101](https://github.com/microsoft/vscode/issues/140101). The issue concerns the opposite crossing direction (Explorer into a Webview); its closure does not prove this requirement works or cannot work.

The architect approved this architecture after Phase 04.1. `test/ui-editor.ts` depends on CM 6.44's internal `cmTile.root.view` shape. The public `EditorView.findFromDOM` is preferable when the constructor is available in the same browser realm. The test runner's imported constructor runs in Node, while the Webview's constructor is private to its bundled closure. Sharing it would require browser-side test injection or a production export; neither is needed for the normal reader. Recheck this helper on CodeMirror upgrades. The optional isolated comparison probe also reads `state.config.base` to remove exactly the preview extension; this is a test-only internal dependency.

`interaction.ui.ts` normally tests the clean production bundle. For the three-configuration experiment, build the Webview, run `node packages/foam-vscode/src/vscode/features/live-editor/test/interaction-probe.cjs` from the repository root, then run the UI file with `FOAM_INTERACTION_REFERENCE=1` using the installed-host override. Rebuild immediately afterwards to remove the generated-bundle probe. Each variant uses a fresh window; do not carry a browser selection between reconfigurations. The probe is never imported by production code. Measurements do not promise dragging across VS Code's iframe boundary on every host.
# Phase 04.1e experimental constraint

Architect-reviewed physical evidence establishes native drag feasibility with `drawSelection` retained. Production integration is **not approved by this experiment**. In a disposable control, retaining `InlinePreview` decorations through a native gesture prevents the previously reproduced wrapped anchor collapse; recomputing on delivered release preserves anchor/head. The prototype leaves CM's observer and selection drawing active, and cancels stabilization on text changes rather than delaying synchronization.

At the historical Phase04.1e gate, missing outside release left decorations held until a zero-button re-entry move and a hold beginning at mousedown postponed click reveal. Neither behavior had yet been accepted as a production policy. IME and drag lifecycles remained distinct; remote edits, cancellation, nested syntax and disposal required verification before changing the production plugin. See [that historical feasibility gate](CROSS_BOUNDARY_SELECTION.md#historical-gate-phase-041e). Later production integration and final acceptance supersede this stopping decision.
# Phase 04.1f production native-drag contract — 2026-12-13

The Phase04.1f conditional integration superseded the earlier experimental gate; final acceptance is recorded at the top of this document. `nativeDrag` runs before `livePreview`; its per-view `active` flag holds preview decorations during eligible browser-native primary selection. `drawSelection`, theme styling, CM's DOM observer, TextDocument authority and native history ownership remain in place. Capture handling relies on installed CM 6.44.2's downstream custom mousedown behavior; it uses no private CM state in production.

Renderers must keep layout-changing replacements, marks and their DOM identities stable during an active native gesture, including parser/viewport selection updates. They must not delay document changes: text updates cancel stabilization and recompute from the new state. Composition stability remains distinct. Release/cancel/focus/keyboard/IME cleanup schedules a selection-only refresh, preserving local DOM anchor/head through public CM offsets before reveal. Missing outside release falls back to zero-button re-entry, without an arbitrary timeout; disposal removes listeners and invalidates queued refreshes.

Future inline handlers must obey this presentation boundary. Future block widgets still require direct state-provided decorations; this integration is **not** validation of block-widget native dragging. Widget DOM must correctly declare uneditable regions and retain CM's normal widget event handling. Do not freeze document/indexing updates or copy native DOM text into document authority. Test replacement-boundary mapping, virtualization, nested/wrapped geometry, clipboard source and cleanup before extending the renderer surface.

The new production regression verifies hidden-marker stability, exact DOM/state endpoints after release/re-entry and actual source clipboard; the combined suite retains one unexplained Light-theme empty-selection failure. Physical production UAT and disposition were pending at Phase04.1f; final user acceptance and the architect's tracked-risk disposition now close those gates. See [historical integration evidence](CROSS_BOUNDARY_SELECTION.md#historical-implementation-gate-phase-041f--2026-12-13).

# Phase 04.1g presentation/boundary refinement

Revealed delimiter marks and nested token spans use the scoped editor foreground (`--vscode-editor-foreground`), not a link/syntax accent. Future syntax handlers can reuse `foam-preview-delimiter`; selected-text foreground precedence and strong weight700 remain unchanged.

An eligible active native drag adds `foam-native-drag` to the editor; only then are gutters pointer-transparent. This prevents the nonselectable gutter from trapping the native endpoint at EOF during contraction toward the final line. Layout/paint and native text hit testing are retained; no coordinate clamp is introduced. Finish, text updates and disposal remove the class, restoring normal gutter interaction. Future gutter/widget renderers must preserve that distinction between decoration paint and gesture hit testing. See the Phase04.1g measured boundary references before assuming all below-document coordinates mean EOF.

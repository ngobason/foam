# Document synchronization

VS Code `TextDocument` is authoritative. Each Webview maintains the last acknowledged snapshot, a submitted batch, and pending transactions since submission. There is at most one in-flight edit per panel. A host queue keyed by canonical URI and document generation serializes panel mutations. Native edits and save hooks can still change the document independently of the queue.

Phase 02.1 implements this conservatively: sessions are keyed by the actual `TextDocument` object until it closes, and Webviews retain their visible text plus an authoritative base. Pending typing is composed into the minimal contiguous changed span after the prior batch is acknowledged and observed. A host edit during a submitted batch pauses submission and retains recovery text rather than rebasing. Reload state uses Webview `setState`; permanently closed-panel/crash recovery and broader history behavior remain Phase 3 work. See [measured results and limitations](../PROGRESS.md).

Phase 03.1 retains that architecture. An observed own edit records its accepted version even if native changes follow before the apply promise or acknowledgement resolves. Later host versions can advance an idle panel while its acknowledgement is delayed. Concurrent unaccepted input still pauses rather than attempting a rebase.

Reload retires the old connection immediately and waits for already running document operations before welcoming the new session. Queued retired requests cannot execute; cached responses cannot enter a replacement session. Closing a document retires its sessions. Disposed/cancelled panels cannot initialize after Foam readiness resolves.

Phase 03.2 matches edit acknowledgements to the submitted generation and base version and to the exact observed revision. A rejected Save or history request can be tried again from a synchronized panel. A conflicting draft is marked in Webview state and stays paused across restarts, even when disk still contains the last saved source. A timeout alone can still be reconciled on reload from the known submitted text.

During IME composition, the Webview checkpoints local text and defers submission and incoming document messages. After CodeMirror processes the final composition change, the panel consumes deferred messages before releasing pending input. Conflicting authoritative changes use the same recovery path as ordinary typing. The tested workbench history command can run directly on the active custom text editor, preserving CodeMirror focus.

VS Code owns close, rename and delete. A panel close retires queued operations. An edit already handed to VS Code may finish. Only text accepted by the host participates in native dirty-close prompts. Webview state supports reload recovery while the panel exists, but it does not protect input that is still local when the panel is permanently closed.

Phase 03.3 groups ordinary typing and same-direction deletion before submission. Each burst ends after 120 ms of inactivity or 200 ms from its first change. Cursor or selection movement, focus loss, a different input kind, composition start, explicit Save and explicit Undo/Redo release the current burst. Paste and completed IME input use the normal immediate submission path once earlier in-flight work has cleared. Recovery is checkpointed on each change. The close shortcut and page teardown attempt to release buffered typing, subject to the workbench delivering those events while the session is still live.

Each submitted WorkspaceEdit remains one VS Code undo step. Stable WorkspaceEdit metadata exposes no undo-stop controls for a custom text editor. The controls on TextEditor.edit require a native TextEditor instance. The bounded batching window can split a word, and consecutive gestures can still share a submitted edit when an earlier request is in flight. Host-side version checks and acknowledgement ordering still apply.

Phase 03.4 removes the Phase 03.3 typing timers. An idle projection submits the first local edit immediately. Input accumulated while waiting for both host signals is sent together against the accepted version. IME preedit remains local and the final composition is sent after deferred messages are reconciled. A selection-only update does not flush text or change history. Compare [the history decision](../decisions/ADR-005-native-text-history.md) and [measured results](../PROGRESS.md).

Recovery state keeps the authoritative base, visible text, submitted text awaiting observation, and last known saved source. Conflicts retain their original base through repeated reloads. A matching submitted snapshot allows later pending typing to resume. A dirty snapshot remains available even if the host reopens disk content. After a host restart, unsaved input may be resubmitted only when the bound URI matches, the generation changed, and the clean host snapshot equals the recorded saved source. Otherwise it stays visible and paused. An exact later host restoration also resolves recovery without an edit. Saved-source metadata comes from initialization and save/status outcomes, not a content event whose dirty flag may lag. This restores text through ordinary document edits; it does not reconstruct the old process's history or guarantee crash durability.

```mermaid
sequenceDiagram
  participant W as CodeMirror panel
  participant H as Extension host
  participant D as VS Code TextDocument
  W->>H: Hello
  H-->>W: Session and snapshot v
  W->>H: Request R with changes against v
  W->>W: Compose later local edits
  H->>D: Check base and apply minimal WorkspaceEdit
  D-->>H: Document change at version w
  H-->>W: Authoritative change v to w
  H-->>W: Correlated result R
  W->>W: Reconcile and submit next batch
```

## Application and acknowledgements

1. Verify the panel session and deduplicate the request. Inside the queue, check the generation, base version, range bounds, non-overlap, and expected spans against the current document snapshot. Convert each range into host positions from that same snapshot.
2. Apply a text-only WorkspaceEdit. Check its result and observe the actual document change. Use the host event as the common source for every panel. A matching authoritative change retires the submitted optimistic delta. Request outcome and event may arrive in either order. Process a version transition once and keep correlation until both are resolved. Repeated responses or events cannot produce another edit.
3. Annotate incoming CodeMirror transactions so the local outbound listener ignores them. Advance the canonical snapshot, then compose or map pending changes through the authoritative transition. Requests carry only the difference from the acknowledged version. Host signal order, event-origin attribution, and undo grouping require real-host tests.
4. If the base is stale or the expected text differs, return conflict/staleVersion and recover from the authoritative snapshot. Automatically map only when edits can be applied unambiguously against the proper base. For overlaps or unknown outcomes preserve the user's pending text and its base and surface recovery in the panel. Never blindly retry an old version or replace the whole file after a failed edit.

WorkspaceEdit accepts no caller-supplied version precondition for this protocol. The checks narrow the race window. The host must also handle unsuccessful apply calls and authoritative changes that differ from the expected result. Treat a clean reinitialization as a new session. For a recreated panel, recover unresolved local input from the available session state and compare against the new snapshot before resubmission. Verify crash/reload limits for edits that never reached VS Code. Hot exit protects the accepted TextDocument state.

## Coordinate and text rules

Wire positions are half-open offsets measured in UTF-16 code units over LF-normalized text. Normalize CRLF to LF when generating the snapshot. On receipt compute positions from line starts in the same normalized version, then map to VS Code line and character positions and preserve the document EOL convention for inserted line breaks. Convert host events from their previous-version coordinate space. If a host event spans an EOL conversion, replaces the document, or cannot be safely converted, send an authoritative snapshot. Validate offset boundaries, including edits near surrogate pairs and line breaks. Test range mapping on CRLF and non-BMP characters. Preserve frontmatter, whitespace, Unicode, trailing newlines, and other text outside the requested spans. Supported encoding and mixed-EOL behavior are constrained by the VS Code text model.

## Save and Undo/Redo

Submit input promptly so workbench save, Auto-save, dirty prompts, and hot exit see accepted changes. A save initiated inside the Webview waits for earlier local input to be accepted, then requests VS Code save. Native save can race with input still in transit. Test that subsequent changes remain dirty and recoverable. Observe Foam's `onWillSaveTextDocument` reference edits through the same change stream and preserve the upstream behavior. Verify which version was saved when new edits arrive during save.

VS Code owns Undo/Redo. Verify focused Webview keybindings, workbench commands, coalescing of typing, history across native and split panels, and caret/selection restoration. Phase 2 may limit offered commands to those verified by its slice. Phase 3 completes the lifecycle and history behavior before broader rendering.

Phase 03.1 implements serialized Save/Undo/Redo requests after outstanding typing. CodeMirror has no separate history. Each submitted WorkspaceEdit is a VS Code undo step; no cross-request typing coalescing or historical selection restoration is added. Incoming changes map the current CodeMirror selection through incremental replacements. A workbench command can run before input still in transit; subsequent input must remain dirty or retained on conflict. Foam save hooks and Auto-save continue through the existing VS Code save pipeline. See Progress for the tested paths and remaining manual checks.

Phase 03.4 keeps this command route. It skips an Undo/Redo that is still queued when new input arrives, so a later keystroke cannot become that command's target by moving ahead of it. Conflicts detected after an operation is already sent retain the local draft. When a native change event identifies Undo/Redo, a focused Webview can restore selections for its own matching recent edits. Other changes use CodeMirror's ordinary selection mapping. Foreign edits, version gaps and recovery invalidate the selection records.

## Acceptance cases

| Scenario | Required observation |
| --- | --- |
| Native edits while a Webview submits | Both views converge. Conflicting input remains available for recovery. |
| Two Webviews send against the same base | A stale batch is reconciled or rejected. Each accepted mutation occurs once. |
| Duplicate, delayed, or dropped response | Duplicate handling preserves one mutation and resync preserves pending input. |
| Save operation invokes Foam's wikilink hook | Both views show the resulting text and dirty state reflects any later input. |
| CRLF, Unicode, YAML, and whitespace fixtures | Incremental edits preserve untouched source and supported EOL/encoding behavior. |
| Auto-save, Undo/Redo, close, resolver cancellation, and reload | The saved revision and source history agree with VS Code. Retired sessions cannot mutate a reopened document. |

## Phase 03.7 approval

Architect and user approved ADR-005 after the Phase 03.6 review: retain CustomTextEditorProvider, CodeMirror 6, authoritative TextDocument/native text history and immediate incremental synchronization. Grouping granularity alone is accepted as a limitation; content errors, stale edits and loss of accepted or recoverable input remain defects. Semantic grouping is deferred to Phase 8 or a future stable public VS Code API review. The 120/200 ms transport batching design above is historical and remains removed. Phase 03.8 approved functional acceptance for the tested Windows scope. See Progress for final regression evidence, measured synchronization latency, recovery limits and user-reported 9/9 selection UAT.

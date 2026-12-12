# ADR-001 — Shared Foam instance and VS Code document ownership

**Status:** Accepted for design. Runtime verification is pending.

**Context.** Live Preview and the native editor operate on the same Markdown file. Foam already maintains a shared index and registerable feature adapters.

**Decision.** Register an opt-in `foam.livePreviewEditor` for `.md` in the existing feature registry and reuse its `Promise<Foam>`. Use `CustomTextEditorProvider`, `TextDocument`, versioned incremental edits, and a CodeMirror 6 projection per panel.

**Alternatives.** A custom binary/document model would require independent storage and lifecycle behavior. Running a Foam index in each panel would duplicate resolution, memory, and updates.

**Consequences.** VS Code owns save/history and panels share the document. The bridge must detect stale versions, recover pending input, and handle native changes and save-time edits. Editor behavior depends on real workbench validation.

**Verification.** Prove the thin round trip in Phase 2. In Phase 3 verify split/native contention, save, recovery, Undo/Redo, and EOL handling. See [document synchronization](../design/DOCUMENT_SYNC.md).

# Delivery roadmap

Each phase can close when its exit evidence is recorded in [Progress](PROGRESS.md). The order reflects technical dependencies. Release checks span the final system.

| Phase | Depends on | Deliverable | Exit evidence |
| --- | --- | --- | --- |
| 1. Research and Architecture | Audited fork | Repository evidence, product specification, decisions, test plan, upstream validation | Accepted architecture, reproducible baseline outcomes and known blockers, upstream source and dependency configuration preserved |
| 2. Editor Foundation | 1 | Opt-in `foam.livePreviewEditor` for `.md`, CodeMirror Webview, strict transport, document initialization, and minimal safe incremental editing | Real window opens a Markdown file in Live Preview and native editor, runs one round-trip edit, receives a native edit, and safely handles a stale request. Dev, production, and installed VSIX assets are verified. |
| 3. Document Synchronization | 2 | Queueing, acknowledgement, local pending changes, recovery, Undo/Redo, saves, and lifecycle | Two panels and native editor converge under contention. Save-time Foam edits, Auto-save, hot exit, Undo/Redo, CRLF, and recoverable conflicts pass host/UI acceptance. |
| 4. Live Preview Engine | 3 | Syntax-tree ranges and cursor-aware decorations for core Markdown | Selection reveals original syntax, view-only actions keep exact source, and shared fixtures cover parser agreement. |
| 5. Foam Integration and Live Indexing | 3–4 | Completion, hover and navigation, placeholder creation, and buffer-aware ingestion | Graph, Backlinks, and Tags see dirty edits and reconcile on discard/rename/delete. Candidate and navigation behavior agree with Foam. Record timing by workspace size. |
| 6. Rich Rendering and Media | 4–5 | Remaining renderers and widgets, transclusion, task interactions, local image import and rendering | Required rendering fixture matrix passes. Media failure recovery and safe resource access pass on intended hosts. No CDN is required. |
| 7. Web App Integration | 5–6 | Deployment spike, isolated IDE sessions, authenticated note navigation, optional save-driven hook | Chosen real server receives partner navigation, rejects unauthorized notes, renders Webview assets, and handles duplicate save deliveries. |
| 8. Production Validation and Release | 1–7 | Full regression evidence, security and performance review, reproducible single VSIX, capstone evidence | Clean desktop and supported server installations pass end-to-end acceptance. Document limitations, versions, measurements, and artifact inventory. |

# ADR-002 — Dual parsing and a separate Webview bundle

**Status:** Accepted for design. Build and rendering verification are pending.

**Decision.** Foam's existing parser owns semantic interpretation. CodeMirror/Lezer owns incremental presentation ranges. Keep a strict protocol and separate DOM Webview bundle, alongside the existing Node and browser host bundles and Graph UI. Bundle all dependencies needed at runtime into the VSIX.

**Alternatives.** Using Foam's resource output for every decoration would couple cursor and layout behavior to a full rich-domain parse. Using Lezer alone would require reproducing Foam resolution and semantic rules. Importing the editor UI into the extension host would mix DOM-only dependencies with the worker and Node targets.

**Consequences.** Markdown behavior has two parsers with distinct roles. Use shared fixtures and document deliberate differences. The build needs strict checks for new code and explicit asset steps after clean.

**Verification.** Typecheck transport and UI and inspect the installed VSIX in Phase 2. Verify agreed syntax fixtures in Phases 4–6.

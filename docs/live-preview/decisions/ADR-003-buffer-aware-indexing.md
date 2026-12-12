# ADR-003 — Buffer-aware ingestion through Foam

**Status:** Accepted for design. Implementation and measurements are pending.

**Decision.** Prefer authoritative eligible TextDocument content at the Markdown read boundary. Route buffer and filesystem work through the same ordered publication path with generation and delete guards.

**Alternatives.** The saved-only index misses unsaved link and tag changes. A parallel live indexing service would create competing writes and require reconciliation across indexes or queues. Changing all DataStore reads to prefer buffers would also change assumptions for filesystem operations, templates, and other consumers.

**Consequences.** Existing graph and tag events remain the view update source. Dirty documents add publication load, and transient metadata requires explicit cache behavior.

**Verification.** Test stale reads, discard, duplicate save notifications, deletion during reads, and directory renames. Measure payload and refresh cost in Phase 5. See [live indexing](../design/LIVE_INDEXING.md).

# Foam Live Preview

**Current status — 2026-12-13:** Phase04.2 is functionally accepted for the tested Windows scope after architect review and completed user UAT. Phase04.3 is next planned, not started. The earlier handoff states below are retained as history; current evidence and limitations are in Progress.

Live Preview extends Foam with an interactive Markdown editor in VS Code. The project documentation supports implementation, maintenance, evaluation, and capstone reporting. Obsidian is the UX reference. Use original implementation and assets.

| Document | Purpose |
| --- | --- |
| [Specification](SPEC.md) | Product requirements and evidence needed for acceptance |
| [Upstream analysis](UPSTREAM_ANALYSIS.md) | Findings tied to the audited Foam commit |
| [Architecture](ARCHITECTURE.md) | Components, dependencies, boundaries, and build outputs |
| [RPC protocol](design/RPC_PROTOCOL.md) | Versioned host and Webview messages and external integration boundary |
| [Document synchronization](design/DOCUMENT_SYNC.md) | Edit ordering, reconciliation, and source preservation |
| [Live indexing](design/LIVE_INDEXING.md) | Buffer-aware updates to the existing Foam models |
| [Decoration engine](design/DECORATION_ENGINE.md) | Syntax handlers, selection activity, inline layout and future block-provider boundary |
| [Roadmap](ROADMAP.md) | Dependencies and exit criteria for all eight phases |
| [Test plan](testing/TEST_PLAN.md) | Verification matrix and evidence to collect |
| [Baseline validation](testing/BASELINE_VALIDATION.md) | Environment and observed upstream command outcomes |
| [Progress](PROGRESS.md) | Designed, implemented, and verified work |
| [Decision records](decisions/) | Alternatives, consequences, and evidence still needed |

The specification defines user-visible acceptance. The architecture and ADRs record design intent. Keep measured results and runtime observations in the validation and progress records.

Phase04.1 is functionally accepted for the tested Windows scope; Phase04.2 is next planned, not started. [Progress](PROGRESS.md) records final user5/5, architect approval and retained risks; the [selection investigation](design/CROSS_BOUNDARY_SELECTION.md) preserves historical gates separately from current acceptance.

Phase04.2 now implements headings and inline formatting for review and manual UAT; the preceding sentence records the Phase04.1 handoff state. See the [engine design](design/DECORATION_ENGINE.md#phase-042-implementation--2026-12-13) and [formatting fixture](../../packages/foam-vscode/src/vscode/features/live-editor/test/formatting.md). Phase04.3 has not started.

# ADR-004 — External navigation and save delivery boundary

**Status:** Separation and isolation accepted. Transport is pending a deployment spike.

**Decision.** Separate editor RPC from authenticated external navigation and optional save-driven synchronization. Map note IDs within the authenticated workspace and use filesystem/session isolation.

**Alternatives.** An explicit workbench bridge needs deployment-specific message routing. A URI handler needs supported activation and safe identity mapping. Backend transport needs an authenticated IDE control channel and retry semantics. A parent iframe message alone cannot reach the extension host.

**Consequences.** The desktop editor can ship independently of the partner bridge. The chosen deployment must verify framing, origin and principal validation, routing, Webview resources, and reconnect. Save delivery should be idempotent and must be driven by a successful save rather than editor keystrokes.

**Verification.** In Phase 7 compare candidates against the selected server, prove authorized routing and isolation with two workspace sessions, and verify duplicate save events.

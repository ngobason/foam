# Live indexing

Use the open VS Code Markdown buffer as a read source at the Markdown provider/indexing boundary. Reuse FoamWorkspace publication and its existing graph, Connections, tags, and preview consumers. Keep general IDataStore reads and writes filesystem-backed.

```mermaid
flowchart LR
  Events[Document and filesystem events] --> Queue[Existing per-URI ingestion]
  Queue --> Read[Resolve Markdown source]
  Buffer[Eligible open TextDocument] --> Read
  FS[Workspace filesystem] --> Read
  Read --> Guard[Parse and verify generation]
  Guard --> Set[FoamWorkspace.set]
  Set --> Views[Graph, Connections, Tags, Preview]
```

## Ingestion invariants

- Reuse matcher eligibility, note extension configuration, URI normalization, provider ordering, and the existing fetch-and-publish path. Initially scope dirty indexing to existing workspace-backed Markdown notes. Decide untitled and Save As separately.
- Pick the authoritative open TextDocument snapshot when one exists and capture its document generation and version. A filesystem fallback has an ingestion generation/revision token. After any await and immediately before publication, ensure the selected source is still current. A watcher read that preceded a newer edit or deletion must never replace a newer resource.
- Preserve order on the same URI across create, buffer update, save, and watcher change. Treat delete, disposal, and URI replacement as invalidation. Inspect direct `fetchAndSet()` calls and the directory rename fast path so they participate in ordering or are proven safe. Implement a small shared change to the ingestion path if the current queue cannot express these guarantees.
- Coalesce by URI separately from editor sync. Skip identical content when safe. Investigate an ephemeral cache or cache bypass for dirty content to avoid persisting discarded metadata. Keep parser settings, including math, consistent with the shared parser.
- Render widgets and read hover/transclusion content according to the feature's snapshot policy. It is valid for a view of tags or backlinks to trail the editor by a bounded indexing delay.

| Trigger | Reconciliation |
| --- | --- |
| Buffer changes | Schedule the latest eligible version and publish once checked. |
| Save, including save-time edits | Prefer the current authoritative buffer while it remains open. Reconcile the saved revision and skip equivalent watcher events where safe. |
| Last document close or discard | Cancel queued buffer snapshots and reconcile with current disk content. Panel close alone leaves the buffer authoritative if a native or custom editor still uses it. |
| External file change | Use current open document text while authoritative. If VS Code reloads a buffer, index the resulting version. Observe disk changes for closed documents. |
| File/folder delete | Invalidate reads and remove old resources. Pending reads cannot restore deleted entries. |
| Rename/move | Invalidate old URI work, use the new eligible document identity, and preserve upstream link rewrite and folder handling. |

## Performance evaluation

The current tag index rebuilds across all resources, Graph serializes a full payload per update while open, and the built-in preview requests refresh on workspace events. Measure parse time, queue age, tag rebuild time, graph payload size, Connections refresh, and edit-to-view latency. Compare saved-only and dirty workloads with increasing workspace sizes, rapid typing, Graph open/closed, and several edited notes. Keep an edit coalescing window in the 150–250 ms range only as the initial tuning hypothesis. Choose actual bounds from correctness and latency measurements before changing graph/tag algorithms. See [upstream evidence](../UPSTREAM_ANALYSIS.md).

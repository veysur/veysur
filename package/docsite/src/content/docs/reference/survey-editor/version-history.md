---
title: Version History
description: How draft versions, restore, retention and automated write safeguards work in the survey editor.
---

## Draft versions

The survey editor records draft versions separately from publish snapshots. A version stores the current draft exactly, without publish preparation, including the survey, language records and participant attribute records. Versions are never tied to responses or publications.

Human editing records one version per editing session. The first accepted change opens the session version, later changes update it, and the session closes after ten idle minutes or when a publish, import, restore or another boundary occurs. Publish, import and restore each record their own versions. Publish versions can link to their publish snapshot.

Each version records its kind, actor, content hash, timestamps, an explicit pinned flag, and optional label and notes. Open editing sessions are mutable; all other versions are immutable. Restoring never edits history: it applies the version state as normal service writes and records a new restore version with a source version link.

## Using history

Open **History** in the survey editor sidebar to view the version timeline grouped by day. The list shows kind icons, actor, relative time, labels, notes, pinned state and open editing sessions. Search labels and notes, filter by kind, actor or pinned state, and load older versions on demand.

Select a version to inspect its details and changes against the current draft. Diffs are grouped into readable summaries for survey settings, sections, questions, subquestions, answer options, content, participant attributes, translated text and ordering. The Preview tab shows a read-only outline of the version's survey content.

Edit labels and notes without losing unsaved drafts while switching between versions. The **Changes** view shows the impact before restoring. Restoring requires confirmation, replaces the current draft, closes any open editing session and records a new restore version. After a restore, **Undo restore** restores the version that represented the draft immediately before it. If no version existed before the restore, history explains that the restore created the first recorded version.

## Pinning and retention

Pinning is an explicit per-version flag. Versions of the publish, import, restore, agent and manual kinds are always kept automatically, and other versions such as editing sessions can be pinned and unpinned manually. Labels are metadata only and do not affect retention.

Retention runs from the scheduled task manager. It closes stale editing sessions and thins unpinned editing-session versions older than seven days, keeping one per day, before removing them after thirty days. Pinned versions and referenced files are kept. The history view shows when an unpinned editing session is kept in full or may be thinned.

## Export and import

Survey template (`.vsst`) and full survey (`.vssa`) exports include retained versions under `versions/` by default, with one JSON file per version and a manifest. Pass `includeVersions: false` to exclude versions for clean template sharing. Publication archives (`.vssp`) remain publication-only.

Version archive records carry kind, pinned flag, label, notes, timestamps and automated-write model provenance, without actor IDs or conversation IDs. Import regenerates version IDs, remaps `surveyId` and `sourceVersionId`, recomputes content hashes, and copies and remaps files referenced by versions. Older archives without a pinned flag import as unpinned. An older `.vsst` without versions imports and receives one initial version from the imported survey. Versions are never synthesised from publish snapshots.

## Automated write safeguards

Automated writes use the survey write request endpoints. Each request carries a base version ID, an idempotency key and typed operations. The server validates operations and limits, checks that the base version is current, and rejects stale base versions. A request applies all operations in one transaction or none at all, and records the request ID, base version ID and result version ID.

Requests default to a preview with a comparison and must be accepted before applying. Auto-apply is limited to low-risk draft content edits when enabled. Destructive, bulk, publish, import and out-of-band operations always require explicit confirmation. Capabilities default to draft content; publish, bulk, import, delete and out-of-band operations are separate opt-ins. Operations still call domain services so access rules and invariants apply.

Automated write versions carry model provenance and a correlation ID. Removing the last automated write restores its pre-request version, and write requests, confirmations, applications and undo actions are recorded in the event log without secrets or excess personal data.

---
title: Version History
description: How draft versions, restore, labels, pinning and retention work in the survey editor.
---

## Draft versions

The survey editor records draft versions under **History**. Each version captures the draft at that point, including settings, questions, translations and participant attributes. Versions are separate from publications and responses.

An editing session records one version, updated by later changes and closed after ten idle minutes or after publishing, importing, restoring or an automated write.

Entries show kind, actor, time, label, notes and pinned state: editing session, published, restored, imported, manual or automated write.

## What appears in history

Select **History** in the sidebar to view the timeline grouped by day. Search labels and notes, filter by kind, actor or pinned state, and load older versions on demand.

Select a version to view its details, a change summary against the current draft and a preview. Edit labels and notes while moving between versions without losing unsaved draft changes.

History adds no version when nothing changes or an editing session ends at its starting state. Republishing an unchanged draft creates a publication but adds no version. Restore, import and manual versions are always kept.

## Restore and undo

Open **Changes** to see the impact before restoring. **Restore** asks for confirmation, replaces the current draft and closes any open editing session. A new restored version is added to history.

**Undo restore** returns to the draft state from immediately before the restore. If no earlier version exists, history notes that the restore created the first recorded version.

## Pinning and retention

Pin a version to stop retention from thinning or removing it. Publish, import, restore, automated-write and manual versions are kept automatically. Editing sessions can be pinned and unpinned. Labels and notes do not affect retention.

History closes stale editing sessions. Unpinned sessions older than seven days are thinned to one per day and removed after thirty days.

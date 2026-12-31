---
'veysur-common': minor
'veysur-api': minor
'veysur-app': minor
---

Add survey draft version history and automated write safeguards. Draft versions capture human editing sessions, publish, import and restore boundaries, with list/get, label and notes editing, comparisons and transactional restore. Version retention runs from the task manager and respects version file references. Survey template (`.vsst`) and full survey (`.vssa`) archives include retained versions by default under `versions/`; pass `includeVersions: false` to exclude them, and older archives still import and receive an initial version. Automated writes use versioned, idempotent write requests with validation, stale-version rejection, preview and confirmation rules, capability checks, audit logging and undo to the pre-request version.

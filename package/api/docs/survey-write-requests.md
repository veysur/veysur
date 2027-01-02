# Survey write requests

Versioned, idempotent write protocol for automated survey edits such as agent turns and scripts. Each request records typed operations against a base draft version, validates and previews them, requires confirmation for risky writes, applies in one transaction and records an audit event. Code: [`ServiceSurveyWrite.ts`](../src/model/service/core/ServiceSurveyWrite.ts), endpoints: [`ServiceSurveyWrite.endpoints.ts`](../src/model/service/core/ServiceSurveyWrite.endpoints.ts), model: [`SurveyWriteRequest.ts`](../../common/src/model/constructor/SurveyWriteRequest.ts), repo: [`RepoSurveyWriteRequest.ts`](../src/model/repo/core/RepoSurveyWriteRequest.ts).

## Endpoints

All routes are under `/api/survey-write`, require the `X-Project-Id` header and use the `projectAdmin` ACL role.

| Method | Path | Purpose |
|---|---|---|
| POST | `/:surveyId/propose` | Create a write request; optionally auto-apply low-risk patches. |
| POST | `/:surveyId/accept/:requestId` | Accept and apply a proposed request. |
| POST | `/:surveyId/undo-last-automated` | Restore the version before the last applied automated write. |
| GET | `/:surveyId/request/:requestId` | Get one request. |
| GET | `/:surveyId/list` | List requests, newest first. `page` defaults to 1, `perPage` to 20 (capped by `API_PAGINATION_MAX_PER_PAGE`). |

Propose and accept return `{ request, status, preview, resultVersionId, idempotent }`. Get returns `{ request }`. List returns `{ requests, requestCount }`. Undo returns `{ request, restoredFromVersionId, version }`.

## Propose body

| Field | Required | Description |
|---|---|---|
| `baseVersionId` | No | Latest draft version ID. Required when the survey has a version; omit when it has none. |
| `idempotencyKey` | Yes | Unique per survey, up to 128 characters. |
| `operations` | Yes | 1 to 50 operations. |
| `capabilities` | No | Opt-in capabilities beyond the default `draftContent`. |
| `autoApply` | No | Apply immediately when low risk. Defaults to false. |
| `confirmed` | No | Record confirmation on the request at proposal time. |
| `provenance` | No | `source` (`agent` or `automation`), plus optional `provider`, `model` and `correlationId`. |

Accept takes `confirmed` or `confirm` in the body. Applying an already applied request returns the same result with `idempotent: true`.

## Operations

| Operation | Fields | Capability | Notes |
|---|---|---|---|
| `survey.patch` | `patches` array | `draftContent` | A single operation with more than 20 patches also needs `bulk`. |
| `survey.publish` | Optional `options`: `label`, `notes`, `forceNewSnapshot` | `publish` | Must be the only operation. |
| `survey.delete` | None | `delete` | Must be the only operation. |
| `survey.restore` | `versionId` | `draftContent` | Must be the only operation. |

Short names `patch`, `publish`, `delete` and `restore` are accepted. A bare array of patches is normalized to one `survey.patch`.

Validation limits:

- 1 to 50 operations; non-patch operations must be alone.
- At most 200 distinct touched entities.
- More than 20 patches in total marks the request as bulk.
- At most 500 proposed requests per survey at once.
- Patch targets must exist in the current draft; supported patch types are `survey`, `section`, `element`, `content`, `answerOption` and `subquestion`. A section create needs a code; an element create needs an existing `sectionId`.
- Patch requests validate the resulting survey before the request is stored.

## Capabilities and confirmation

`draftContent` is always enabled. `publish`, `bulk`, `import`, `delete` and `outbound` are separate opt-ins; no current operation requires `import` or `outbound`.

A request requires confirmation when it is destructive, bulk, or uses a high-risk capability. Destructive operations are `survey.delete`, `survey.restore` and any patch with a `delete` action (restore always requires confirmation). High-risk capabilities are `publish`, `bulk`, `import`, `delete` and `outbound`.

`autoApply: true` applies during propose only when every operation is a non-destructive `survey.patch`, no high-risk capability is involved and confirmation is not required. Other requests stay `proposed`.

## Request record and statuses

Stored fields: `_id`, `surveyId`, `requestedById`, `idempotencyKey`, `baseVersionId`, `resultVersionId`, `status`, `operations`, `capabilities`, `requiresConfirmation`, `confirmedAt`, `preview`, `provenance`, `error`, `createdAt`, `updatedAt` and `appliedAt`.

| Status | Meaning |
|---|---|
| `proposed` | Waiting for acceptance. |
| `applied` | Applied successfully; `resultVersionId` and `appliedAt` are set. |
| `failed` | Apply failed, currently only for a stale base version; `error` holds the reason. |
| `rejected` | Reserved; no endpoint currently sets it. |

## Preview, idempotency and concurrency

- Patch preview: `operationTypes`, `patchCount`, `touchedEntities`, `comparison` of current draft against patched draft.
- Restore preview: `operationTypes`, `versionId`, `contentHash`.
- Publish and delete preview: `operationTypes`.

`(surveyId, idempotencyKey)` is unique. Repeating propose with the same key returns the existing request with `idempotent: true` and does not validate or apply again.

Propose rejects a missing or stale `baseVersionId` when a version exists. Apply rechecks it; a stale base version marks the request `failed` with `Base version is stale` and writes nothing.

## Apply and undo

- Patch operations combine into one batch and apply in a single transaction, closing open edit sessions and recording an `agentTurn` version with the request provenance. Missing provenance defaults to source `automation` with the request ID as `correlationId`.
- Publish, delete and restore call their domain services, so access rules and invariants still apply.
- `undo-last-automated` finds the latest applied request with both `baseVersionId` and `resultVersionId`, restores its base version and records a restore version.
- Event log entries: `surveyWrite.proposed`, `surveyWrite.confirmed`, `surveyWrite.applied`, `surveyWrite.undone`. See [events-catalogue.md](events-catalogue.md).

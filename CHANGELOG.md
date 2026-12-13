# veysur

`veysur-app`, `veysur-api`, `veysur-common`, `veysur-theme`, and `veysur-docsite` are
released together under a single version number (see `.changeset/README.md`). This file is
the canonical release history; the identical entry is duplicated into each package's own
`CHANGELOG.md` by [Changesets](https://github.com/changesets/changesets).

## 0.17.0

### Minor Changes

- ecd16d9: Self-hosting: a simpler install. `./install.sh --domain <domain>` or `./install.sh --local` asks nothing and takes
  the default for every other setting, `--email` also creates the administrator, and `--interactive` keeps the full
  walk-through. Fixes a stall under WSL while checking ports, and install failures on macOS. Also: creating the
  administrator no longer prints a Redis error or loses that event log entry, and containers report healthy sooner,
  so installing is quicker.

## 0.16.0

### Minor Changes

- 1ede9c5: The question type dialog now shows categories first, then the types in the chosen category. Choice questions ask for the selection rule in their own step, and changing type now saves it. The dialog no longer asks for randomise, input size or columns.

### Patch Changes

- 1ede9c5: Sorting on a number field now orders numerically instead of as text.

## 0.15.0

### Minor Changes

- a0f3ee4: Lighter light mode: white header, footer and side panels, a slightly brighter brand green, and the survey editor shows the survey on a white sheet over a tinted canvas. Dark mode surfaces are slightly lighter.
- 2e287f2: Redesigned survey editor. Point scales are edited in place, you can add and move questions from the canvas and the Structure panel, delete has moved into the element action menus, and the right panel is grouped into settings sections. The required marker is quieter, with a key explaining it.
- 0cf8d82: Add `MYSQL_SSL_CA` (and `MYSQL_SSL_REJECT_UNAUTHORIZED`) so the API can connect to MySQL over TLS with a verified server certificate. Unset keeps plain TCP.

### Patch Changes

- 2e287f2: Higher dark mode contrast and softer marketing page effects. The footer now stacks on narrow screens and uses the right logo in dark mode. Clearer messages for subdomain format errors and for signed-out users who have just verified their email.
- 01e2ca2: Update dependencies with published security advisories (fast-xml-parser, react-router, astro, engine.io, cross-spawn, minimatch and glob).
- 8460890: Security: update `dompurify` to 3.5.1.
- 0a5e752: Soft-delete the files uploaded to a response when the response is deleted (also when its publication, snapshot or survey is deleted), and delete a user's `email` rows when their account is anonymised.
- ab11709: Remove the `POST /event-log` endpoint, which let any signed-in user write audit events for any project and user.
- 4b565cd: Add `MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL` so the API can log in to MySQL 8.4 over a private network after a MySQL restart, and set it in the Compose stack.
- ac3b384: Update `ws` and `tar` to releases that fix published security advisories.
- aec865d: Stop the error reporter attaching request details such as client IP and headers to reports (`sendDefaultPii` is now off).
- 498b148: Fix task locks so that only one execution wins when several race for a new or expired lock.

## 0.14.2

### Patch Changes

- 8815d7f: Self-hosted: serve the Geist font. The nginx image did not include `/fonts/` and the Compose nginx config had no location for it, so every page load logged a 404 and fell back to the system font.
- e2f0ccd: Treat a MySQL duplicate-entry error as already written when flushing the event log. Only the MongoDB duplicate code was ignored, so a re-flushed entry logged "Duplicate entry" errors and could be moved to the dead letter queue.
- 541adb8: Self-hosted: create the project's survey settings at startup. Publishing a survey on a fresh install through the API failed with a 500 ("Setting survey not found") until the admin app had read the settings.

## 0.14.1

### Patch Changes

- 051d7de: `Logger` methods now serialise and forward every argument. Calls such as `logger.error(message, err)` previously dropped `err`, hiding the cause of failures in server logs.
- 355f034, bfa1935, 2bb9f6d, 998e96f: Improve the layout on mobile. The survey editor fits narrow widths, the editor panel toggles move to a bottom bar, the header collapses to a single navigation menu, and pages have a minimum width so layouts are no longer squashed.
- 0bdf15a: The verify-email page now hints at checking the spam folder and has clearer wording.
- 4cec578: Hide the rich text toolbar when focus moves to another editor.
- 28b89c5: Treat the `moveSection` index as a position among groups.
- a7582b7: Accept free-form metadata in the event log schema.

## 0.14.0

### Minor Changes

- 8891a06: Generate the `ProjectAdmin` and `SettingProject` schemas from tagged interfaces, alongside the `EmailTemplate`, `DataTransferJob` and `UserClient` pilot. The generated `*.schema.ts` files are not edited by hand; `pnpm gen` rewrites them and `pnpm lint` fails if they are stale.

### Patch Changes

- 7e15b11: Stop the event-log Redis flush scanning the whole keyspace. Write-ahead log entries are now tracked in a `wal:index` sorted set, so the flush and startup recovery cost does not grow with the number of keys in Redis. This also fixes the key-prefix mismatch that stopped the old scan from finding any entries. Dead-letter entries now expire after `DLQ_TTL_SECONDS` (default 7 days).

## 0.13.1

### Patch Changes

- b6a1920: Cache the published snapshot on the response save path, and the live publication, survey view and bot-protection reads on participant auth, in a per-pod cache backed by shared Redis. This cuts database and ORM work per participant under load. Publishing, unpublishing and settings writes invalidate the cached entries.

## 0.13.0

### Minor Changes

- b032e38: Move the server-only models (`Task`, `TaskExecution`, `EmailSuppression` and their schemas) from the main `veysur-common` index to the new `veysur-common/server` entry point, which `app` may not import. Build the survey leaf models, email documents and event log documents from the schema, and validate them in the API. Remove the deprecated `SurveyLanguage` message fields.
- 9fed09b: Remove the unused `MetaVerify`, `VerifyStatus`, `VerifyToken`, `MetaHistoryItem` and `MetaHistoryVerifiable` type exports.

### Patch Changes

- 0d9138a: Make a project-wide embed pointer refresh cheap: saving project settings no longer reloads every embedded survey's snapshot data, recomputes the project settings per survey or writes the pointers one by one. It rewrites the pointers only, computes the settings once and writes five at a time.
- 90618eb: Fix a publish that was retried after a database deadlock leaving a publication without its snapshot. The transaction body now keeps its working state local, and the response merge no longer retries.
- 1d3835b: Fix HTML entities appearing in the plain-text part of emails, which broke links such as the verification URL. Templates ending in `-text` are now compiled without HTML escaping.

## 0.12.0

### Minor Changes

- f4f2011: Add an optional Marketing cookie category and an extra gtag destination registry slot. Both are inert unless an extension registers marketing cookies or destinations. Existing visitors see the consent banner once more because the stored consent shape changed.

### Patch Changes

- b5a48dc: Reload the user's projects before the "already logged in" screen decides whether the target project is authorised, so a stale session snapshot no longer offers a Continue button that ends on a permission error.
- 3939976: Keep the router base path in the return URL when an unauthenticated visitor is sent to the auth domain, so switching projects lands back in the admin app instead of the public survey app.
- 4b38dd4: Disable the file upload question in the admin survey preview and show a hint that files are not saved there, instead of a picker that silently does nothing.

## 0.11.1

### Patch Changes

- bbd3702: Refresh the lockfile so the release image build installs with a frozen lockfile.

## 0.11.0

### Minor Changes

- 604457b: Optional bot protection for the survey start step. It is off by default. A project picks a provider (Cloudflare Turnstile, Google reCAPTCHA v3 or VeySur Bot Detection, a built-in proof-of-work check) and switches the bot check on for the project or per survey. Response and file writes need a verified participant token.
- 0ad8e3b: The embed loader accepts a `data-lazy` attribute that holds the survey iframe's `src` back until it is within about 300px of the viewport.
- ab02890: A map question's starting latitude, longitude and zoom are now optional. Left blank, the map opens on the participant's city, or their country, found from their IP address, or on the world map. Set `API_MAPS_AUTO_LOCATE=false` to turn the lookup off. Anonymous surveys never look the participant up.
- 62c4fed: Open surveys now stop the same browser completing them more than once, using a flag in the browser's local storage, which also works inside embedded surveys. The `preventRepeat` access setting defaults to on and has a switch in the Access settings. The retired `access.repeatCookie` setting, renamed `access.preventRepeat`, is removed from stored data by a migration.
- af85128: Text questions can require an email address, phone number, web address or custom pattern. Phone numbers are checked against the countries the author lists, in national or international format.
- f6d27d9: Field-encryption key rotation. Set `API_ENCRYPTION_KEYS` and `API_ENCRYPTION_ACTIVE_KEY_ID` to hold several keys and choose the one used for new values; the existing three variables still work as a single `default` key. A disabled `Field Encryption Rotation` task re-wraps stored values onto the active key. See `package/api/docs/encryption.md`.

### Patch Changes

- ba0b410: The project's Google Maps key and bot-protection settings now live in their own `settingProject` document instead of `settingSurvey`, and the bot-protection secret keys are encrypted at rest. A migration moves existing values and encrypts them, saving a key needs an encryption key to be configured, and the field-encryption rotation task has a second action, `reencryptProjectSettings`, for them. The project settings page saves through `PUT /setting-project/maps` and `PUT /setting-project/bot-protection`, and participant and embed payloads carry the map and bot-check settings as `settingProjectData`.
- ab02890: A map question's zoom now applies only together with a starting latitude and longitude, so it no longer overrides the automatic starting view. The editor disables the zoom field until both are set.
- 93cf6dd: Encrypted fields (the two-factor secret and the bot-protection secret keys) are no longer decrypted on every read. Reads return the stored ciphertext; only two-factor login verification and bot verification decrypt them. Reads that only check whether a secret is set no longer pay for an RSA operation.

## 0.10.1

### Patch Changes

- 34fca81: Refresh the lockfile so the release workflow can build the container images. The 0.10.0 release published no images or tarballs because the lockfile did not match the docsite manifest.

## 0.10.0

### Minor Changes

- 340308f: Let a host page choose the embedded survey's theme. The loader accepts `data-theme` (`light`, `dark` or `auto`) and exposes `window.VeySurEmbed.setTheme()` for live changes. The embed no longer reads the shared theme cookie, so it is light unless the host asks otherwise.
- aa9a88e: Embed a published survey in another website. The Share tab has an embed card with a copyable script tag and an on/off switch (`access.embed`). The allowed websites (`access.embedDomains`) are set in the Access Control settings, as a project default and per survey, and apply on publish. Publishing writes static, cacheable files (an immutable per-language file per snapshot and a short-lived pointer), so a passive page view makes no API or database call; the participant is authenticated only on their first answer. Only open surveys without public registration or file-upload questions can be embedded. A repair task (`surveyEmbedArtefact.repairAll`) rewrites missing files for surveys published before this release.
- 302b339: Add a `loginDefaults` registry slot that lets an extension pre-fill the login form. Without an extension registered the form starts empty, as before.
- af4bb1a: Add an optional private per-user `maxClients` setting that overrides the default limit of five signed-in clients, clamped between 1 and 100. Add `ServiceImportExport.importFromStream` for importing an archive already in memory, used by seeds and fixtures. It is not exposed through an endpoint.

### Patch Changes

- 88c981a: Fix the drag animation in the survey editor structure panel. Items at the drop position were pushed far out of place because a move was applied twice, once by the live reorder and again by the sorting animation. Moves within a group now animate neighbours and apply on drop, the dragged item leaves a dashed placeholder at the drop slot, and the item under the pointer stays visible through a semi-transparent drag preview.
- b23dc3a: Show the number of sections in the survey list as the count of section ids. A survey imported from markdown without a welcome or thank-you section previously showed -1.
- 28ccd0b: Stop the participant attribute snapshot endpoint returning a server error for an unsupported `lang` query parameter. A value such as `en-GB`, an unknown code or a repeated parameter failed language code validation. It now falls back to the survey's default language.
- cdfd6f4: Stop the bounce processor failing on bounce emails for deleted projects. A bounce that named a project whose database had been dropped raised "Unknown database", was never marked seen, and failed every run. It is now treated as an orphaned project: the suppression is recorded, the message is marked seen and the error is captured once.
- c878052: Pass search text straight to `$regex`: datacapy now treats a string operand as a literal substring match, so the API no longer escapes it (the `escapeRegex` helper is removed). Searching for `_` or `%` no longer acts as a LIKE wildcard.
- 2996e8e: Name the failing IMAP stage in mail canary errors. ImapFlow reports connection, greeting and socket timeouts as a bare "Timeout", which made failed canary runs hard to diagnose. The error now includes the stage (connect, mailbox lock, fetch or delete), the IMAP host and port, and the error code.
- b272a1c: A survey imported from markdown, or created from a template, now gets a language record for each of its languages. Without one, publishing produced a snapshot with no languages and an embedded survey reported itself unavailable. `importFromStream` also accepts an optional `surveyId` for a markdown survey.
- 6172377: Stop reserving `demo` as a project subdomain, so a deployment can use it for its own demo project.

## 0.9.0

Initial public release of the self-hostable core of VeySur.

VeySur has been in development for more than a year and has run in production for the hosted
service for a few months. This release is that same code base, published as source-available
software you can run on your own server. The git history in this repository starts in
September 2026 because it was seeded from a private repository; it does not show the earlier
development.

The version is 0.9.0 rather than 1.0.0 on purpose. The software is in real use, but the
public API, configuration format and upgrade path have not yet been exercised by outside
self-hosters. 1.0.0 will mark the point where those are stable and breaking changes follow
semantic versioning.

### What is included

- Survey editor with groups, questions, content elements and multi-language support.
- Survey templates, browsable by category, and survey generation from Markdown (including with an LLM chat bot).
- Publishing, participant management, response collection and anonymous surveys.
- Import and export of surveys, publications and answers.
- Self-hosting with Docker Compose, including generated configuration, TLS, backup and restore.
- File storage on local disk or an S3-compatible service (AWS S3, MinIO).
- The admin guide docsite.

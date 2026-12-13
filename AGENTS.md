# AGENTS.md

This file provides guidance to Claude Code (claude.ai/code) and other AI
coding agents working in this repository.

## What this repository is

VeySur is a survey platform: build a survey, publish it, collect responses.
This repository is the source-available, self-hostable VeySur, covering
the survey model, the survey editor, the survey-taking application, and
account management.

## Repository structure

A pnpm workspace monorepo. As packages land here, expect this shape:

- **`package/common`** - shared TypeScript library (survey model, schema,
  validation, shared utilities)
- **`package/app`** - React frontend (survey editor, survey-taking,
  account management)
- **`package/api`** - Node.js backend API server
- **`package/theme`** - shared design tokens and CSS consumed by the
  frontend
- **`package/docsite`** - user-facing documentation site
- **`deploy/`** - the Docker Compose stack, production Dockerfiles and
  operator scripts for self-hosting
- **`external/`** - git submodules for standalone shared libraries this
  project depends on

All packages use the pnpm workspace protocol (`workspace:*`) for
inter-package dependencies.

The submodule libraries are workspace members, so a dependency change there also
changes this repository's lockfile. Commit in the library first, then run
`./scripts/lockfile-refresh.sh` and commit the pointer with `pnpm-lock.yaml`. See
[docs/lockfiles.md](./docs/lockfiles.md).

## Development

Once packages land, the usual commands apply per package:

- `pnpm install` - install all dependencies
- `pnpm build` - build all packages
- `pnpm test` - run all tests
- `pnpm lint` - run linting
- `pnpm typecheck` - type-check all packages

Each package has its own `AGENTS.md` with package-specific commands and
conventions once it's added.

### Dev Docker Compose stack (`deploy/`)

- `pnpm dev` - start the dev stack (`docker compose ... watch`)
- `pnpm down` - stop it (`deploy/scripts/down.sh`); tears down the same dev
  compose overlay `pnpm dev` started (not just the base `compose.yaml`), and
  first clears any orphaned `docker compose ... watch` process left behind
  by an abruptly killed `pnpm dev` (closed terminal, workstation slept) -
  that straggler otherwise holds the project's exclusive lock and makes the
  next `pnpm dev` fail with "cannot take exclusive lock"
- `pnpm dev:task` - manually trigger a task-manager task/action against the
  running dev stack (`./deploy/scripts/task-run.sh`); see
  `package/api/docs/task-manager.md`'s "Manual Triggering" section
- MySQL is published on `localhost:3310` by default (override with
  `VEYSUR_MYSQL_PORT`) so a local MySQL client can connect to the dev
  stack's database directly

## Code style

- **TypeScript**: prefer concrete types; fall back to `unknown` with
  narrowing when a shape is genuinely dynamic. Never use `any`. `as unknown
  as X` is a last resort, only when crossing a genuine third-party
  boundary with no typed alternative.
- **Formatting**: Prettier, 2 spaces, no semicolons, single quotes.
- **Imports**: ES6 modules, prefer named imports.
- **Builder aliases**: datacapy exports only `SchemaBuilder`, `RepoRelationBuilder` and `RepoIndexBuilder`. Alias them locally as `sb`, `relb` and `repib` (`import { SchemaBuilder as sb } from '@datacapy/schema'`).
- **Comments**: default to none. Only add one when the reasoning behind the
  code isn't obvious from reading it: a hidden constraint, a workaround for
  a specific bug, behaviour that would surprise a reader. Don't explain what
  the code does; well-named identifiers already do that.
- **No premature abstraction**: three similar instances can justify pulling
  out a shared helper; one or two should stay concrete. Don't design for
  requirements you don't have yet.

## Writing style

No em-dashes anywhere in this repository: prose, docs, code comments, commit messages, PR
descriptions. Use a comma, colon, semicolon, or a full stop and a new sentence instead. It's
the single most common tell in AI-generated writing, so treat it as a hard rule, not a style
preference.

## Timestamp field naming

Every `Date`-typed field name must convey *when* it happened, through one of
these suffixes (or, nested under a parent object whose name already scopes
the meaning, the bare lowercase word on its own):

| Suffix | Bare (nested) form | Use for |
|---|---|---|
| `At` | `at` | A single point-in-time event (`createdAt`, `expiresAt`) |
| `From` | `from` | The start of a range paired with `To` |
| `To` | `to` | The end of a range paired with `From` |
| `Start` | `start` | The start of a range paired with `End` |
| `End` | `end` | The end of a range paired with `Start` |
| `Until` | `until` | A deadline framed as "valid until" |

A bare field name with no qualifying suffix (`expires`, `completed`) isn't
acceptable. When in doubt, default to `At`.

## Testing

Colocated tests in `src/**/*.test.{ts,tsx}`, run with Jest. New behaviour
needs a test; a bug fix needs a test that would have caught it.

## Committing changes

Conventional commit messages (`type(scope): summary`), imperative present
tense. Keep pull requests focused on one logical change.

Implement features on a feature branch and squash merge into `master` only once
they are covered by automated tests and documented. Small fixes may go straight
to `master`.

**A user-facing change needs a changeset** (`pnpm changeset`) in the same branch or commit,
including small fixes committed straight to `master`.

## Releases

Versioned via [Changesets](https://github.com/changesets/changesets); `veysur-app`,
`veysur-api`, `veysur-common`, `veysur-theme`, and `veysur-docsite` release together under
one `vX.Y.Z` tag (`fixed` grouping: self-hosters deploy/upgrade them as one unit through
`deploy/`). See [docs/versioning.md](./docs/versioning.md) for the full model, the
day-to-day `pnpm changeset` flow, the `./scripts/release.sh` release runbook (including how
it coordinates with `datacapy`/`s3-adaptor` releases), and onboarding a new package.
- Manual, maintainer-triggered flow for now: no CI release automation yet.
- A release is gated by the tests in `deploy/tests/` (fresh install, functional journey, upgrade from the previous release), which `release.yml` runs before it pushes any image. Change `deploy/` or the release workflows and `release-smoke.yml` runs them on the pull request; see [docs/releasing.md](./docs/releasing.md#what-gates-a-release).

## Documentation

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the contribution process and
CLA, [LICENSE](./LICENSE) and [FAQ.md](./FAQ.md) for licensing, and
[TRADEMARKS.md](./TRADEMARKS.md) for the VeySur name and logo policy.

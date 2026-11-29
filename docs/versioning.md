<!-- cspell:ignore Zenodo zenodo -->

# Versioning and releases

How `veysur` and its two submodule libraries (`datacapy`, `s3-adaptor`) are versioned, and the
step-by-step for cutting a release. The release artefact is a git tag plus a GitHub release
either way. `datacapy` (`@datacapy/*`) and `s3-adaptor` are also published to npm with
`scripts/publish.sh`. The `veysur-*` packages are not published: they ship as the Docker
Compose release package.

## What is a changeset?

A changeset is a small Markdown file that records a deferred release instruction: which
package(s) changed, how significant the change is (patch/minor/major), and what the
changelog entry should say. `pnpm changeset` writes one interactively and drops it in
`.changeset/`, e.g.:

```markdown
---
'@datacapy/schema': patch
---

Fix validator crashing on a null nested field
```

The point is to capture that information at the moment the change is made, in the PR that
made it, rather than trying to reconstruct "what changed and how much does it matter" from
a pile of commits weeks later when it's time to cut a release. Each changeset file just sits
in `.changeset/` accumulating until someone runs `changeset version` (what
`scripts/release.sh` does), which reads every pending changeset, bumps the affected
`package.json` version(s) by the right amount, writes the `CHANGELOG.md` entries, and
deletes the consumed changeset files. Nothing else in this workflow touches version numbers
or changelogs by hand.

## Overview

| Repo | Versioning model | Tag format | Config |
|---|---|---|---|
| `veysur` (this repo) | `fixed` group: `veysur-app`, `veysur-api`, `veysur-common`, `veysur-theme`, `veysur-docsite` always bump together | `vX.Y.Z` | `.changeset/config.json` |
| `external/datacapy` | Independent per package (`@datacapy/id`, `@datacapy/migrate`, `@datacapy/om`, `@datacapy/schema`, `@datacapy/server`) | `<package-name>@X.Y.Z` | `external/datacapy/.changeset/config.json` |
| `external/s3-adaptor` | Single package | `s3-adaptor@X.Y.Z` | `external/s3-adaptor/.changeset/config.json` |

All three use [Changesets](https://github.com/changesets/changesets). The workspace-root
`package.json` in `veysur` and `datacapy` (not a real consumable package, just orchestration
scripts) and `veysur-app` (a bundled application, not a library) stay `private: true`; every
other package here is consumed both via the pnpm `workspace:*` protocol internally and is
publishable to npm in principle. Each `.changeset/config.json` sets `"privatePackages": {
"version": true, "tag": true }` so Changesets still manages the few packages that remain
private, and `"access": "public"` since none of these package names are npm-scoped
(`restricted` access only works for a scoped `@org/pkg` name). `datacapy`'s packages are scoped and
`s3-adaptor` is not; both publish with `--access public`.

`veysur`'s five packages version together because self-hosters deploy and upgrade them as
one unit via `deploy/` (Docker Compose): they never pin `app` and `api` to different
versions from each other.

## Day to day: adding a changeset

When a PR changes a package's behaviour, add a changeset in that package's repo:

```bash
pnpm changeset
```

Pick the affected package(s) (in `veysur`, picking any one of the fixed-group packages bumps
all five together), the bump level (patch/minor/major), and write the changelog summary.
Commit the generated `.changeset/*.md` file with the PR.

## Cutting a release

The step-by-step runbook is [releasing.md](./releasing.md). This section explains what each step does.

Releases are cut in dependency order, since `veysur`'s `pnpm-lock.yaml` and submodule
pointers need to reflect `datacapy`/`s3-adaptor`'s latest tagged commit:

1. **`external/datacapy`** (if it has pending changesets): `cd external/datacapy && ./scripts/release.sh`.
   Bumps whichever `@datacapy/*` packages changed, commits, tags each
   `<package-name>@<version>`, pushes. Then `./scripts/publish.sh --dry-run`, and
   `./scripts/publish.sh` to publish the new versions to npm.
2. **`external/s3-adaptor`** (if it has pending changesets): `cd external/s3-adaptor &&
   ./scripts/release.sh`. Bumps, commits, tags `s3-adaptor@<version>`, pushes. Then
   `./scripts/publish.sh --dry-run` and `./scripts/publish.sh` to publish to npm.
3. In `veysur`'s own root, `git add external/datacapy external/s3-adaptor` to pick up the new
   submodule pointers if either was released, then `./scripts/lockfile-refresh.sh` to refresh the
   lockfile ([lockfiles.md](./lockfiles.md)).
4. **`veysur`** (if it has pending changesets): `./scripts/release.sh`. Bumps all five
   packages together, syncs the root `package.json` version, commits, tags `vX.Y.Z`, pushes.

Each `scripts/release.sh` for `datacapy` and `s3-adaptor` prints a `gh release create` command as
its last step. Run it (one per tag) to cut the actual GitHub release from that package's
`CHANGELOG.md` entry.

`veysur`'s `release.sh` runs the whole sequence and publishes only a release that has its assets:

1. Pre-flight: clean tree, on `master` and in sync with `origin/master`, `gh` signed in,
   `datacapy` and `s3-adaptor` released and pinned (`scripts/release-check-submodules.sh`),
   a warning for `feat`/`fix` commits with no changeset (`scripts/release-check-changesets.sh`), and
   `pnpm-lock.yaml` current (`scripts/lockfile-check.sh --head`, see [lockfiles.md](./lockfiles.md)).
2. It runs `.github/workflows/release-check.yml`, which builds the `api` and `nginx` images
   without pushing anything, and waits. A failure stops the release before any commit or tag.
3. Version bump, changelog, commit, tag `vX.Y.Z`, push.
4. It creates the GitHub release as a **draft**. The tag push starts `.github/workflows/release.yml`,
   which builds the images and tarballs (`build`), tests them (`test`), and only then (`publish`) pushes the
   images to GHCR (also tagged `latest`) and attaches the thin and `-with-images`
   operator tarballs to the draft, plus fixed-name copies (`veysur.tar.gz`, `veysur-with-images.tar.gz`)
   that the install docs link to through `releases/latest/download/`. See [deployment.md](./deployment.md#build-a-release-package)
   for what the package script does.
5. When that run succeeds, `release.sh` publishes the draft. If it fails, the draft stays private.

`./scripts/release.sh --dry-run` runs steps 1 and 2 only: nothing is versioned, tagged or published.
Use it after a dependency or submodule bump to see whether a release would build.

**Recovering from a failed publish run**: the release is still a private draft and nothing is
archived. Fix the cause, then re-run the workflow and publish the draft:

```bash
gh workflow run release.yml -f version=X.Y.Z
gh run watch -R veysur/veysur
gh release edit vX.Y.Z --draft=false --latest
```

If the fix changes the tagged commit, move the tag to it first (`git tag -f`, `git push -f origin vX.Y.Z`);
that is safe only while the release is a draft.

**One-time setup**: the first workflow run creates the `api`/`nginx` packages under `ghcr.io/veysur`
as private by default. Set them to public in GitHub's package settings (or link them to the
`veysur` repo for inherited visibility), or self-hosters pulling without credentials get 401s.

`scripts/release.sh` in each repo refuses to run with pending working-tree changes or with no
changesets staged. `veysur` publishes its images and tarballs from CI; the `datacapy` and
`s3-adaptor` releases remain manual, maintainer-triggered flows.

## Citable releases (Zenodo DOI)

Each `veysur` GitHub release is archived on [Zenodo](https://zenodo.org), which mints a DOI so
researchers can cite the software. Nothing extra is needed per release: Zenodo's GitHub
integration is enabled for this repo and listens for published releases.

- The release must be a published GitHub **release**, not only a tag. `release.sh` creates one
  with `gh release create`; if `gh` is missing, the manual release you create instead triggers
  it the same way. A release created by a workflow using `GITHUB_TOKEN` would not trigger
  Zenodo, so keep release creation in `release.sh`.
- Zenodo takes title, author, licence and abstract from `CITATION.cff` at the repo root. Edit
  that file before the release if any of them change. Zenodo does not read its `version` or
  date, so the file omits both. The archived metadata is fixed per release; fix a mistake by
  editing the Zenodo record or cutting a new release.
- Each release gets a version DOI. The concept DOI always resolves to the latest version, so
  link that one from the README and website. A new version appears under the same concept
  record, with no setup.
- If a release does not appear on Zenodo within a few minutes, check the repo's toggle at
  zenodo.org/account/settings/github and that the release is not a draft or pre-release.
- Only `veysur` is archived. `datacapy` and `s3-adaptor` are on npm and need no DOI.

## Onboarding a new package

Adding a package to any of these three repos (a new `@datacapy/*` library, or a 6th `veysur` core
package):

1. Decide its versioning model: does it belong to `veysur`'s `fixed` group (ships and
   upgrades with the other five, e.g. another package self-hosters deploy directly), or does
   it get independent semver like an `@datacapy/*` package (a standalone library other code
   depends on, that can change on its own schedule)?
2. If it's joining an existing `fixed` group, add its `name` to that repo's
   `.changeset/config.json` `fixed` array.
3. If it's a new independent-semver repo (a new submodule, following the `datacapy`/`s3-adaptor`
   pattern): add `@changesets/cli` as a dev dependency, scaffold `.changeset/config.json`
   and `.changeset/README.md` (copy an existing one as a template). If the package is
   `private: true` (an application, not a library meant to be depended on), confirm
   `privatePackages.version: true` is set, or `changeset version` will silently skip it.
4. If it has its own `package.json` with no sibling `package/*` packages (like
   `s3-adaptor`), give it its own `pnpm-workspace.yaml` with `packages: []` so pnpm and
   Changesets treat it as its own workspace root rather than resolving into `veysur`'s
   parent workspace: this was a real bug hit when `s3-adaptor` first adopted Changesets.
5. Add a `release` scope to `.cz-config.js` if `allowCustomScopes: false` there.
6. Add a baseline `CHANGELOG.md` (`## 0.1.0` / current version, "Initial tracked release").
7. Copy `scripts/release.sh` from a sibling repo with the matching versioning model
   (`veysur`'s for a fixed group, `datacapy`'s for independent-per-package, `s3-adaptor`'s for a
   single package) and adjust the tag format if needed. If the package is published to npm,
   copy the sibling's `scripts/publish.sh` too and add `files` and `publishConfig` to its
   `package.json`.
8. Add it to the overview table above.

# Lockfiles and submodules

How `pnpm-lock.yaml` stays in step with dependency changes, including those made in a submodule.

## Why this needs care

`datacapy` and `s3-adaptor` are submodules whose packages are also members of this pnpm
workspace. So one dependency change has to reach more than one lockfile:

| Lockfile | Covers | Used by |
|---|---|---|
| the library's own `pnpm-lock.yaml` | the library cloned on its own | the library's releases |
| `veysur`'s `pnpm-lock.yaml` | `veysur` and both libraries | image builds, CI, releases |
| a parent repository's, if `veysur` is itself a submodule | the whole larger workspace | that repository's builds |

pnpm reads only the lockfile of the workspace it runs in. A change committed in a library leaves
the parent lockfiles stale, host builds keep working, and the failure appears later, in an image
build that installs with `--frozen-lockfile`.

## Changing a dependency in a library

Work from the inside out:

1. In the library, change the dependency, then commit and push.
2. In `veysur`:

   ```bash
   ./scripts/lockfile-refresh.sh
   git add external/datacapy pnpm-lock.yaml   # the pointer and the lockfile, in one commit
   git commit
   git push
   ```

3. In a parent repository, repeat step 2 with its own scripts.

A change to a `package.json` in `veysur` itself needs only the refresh and one commit.

Run `pnpm install` when you also want `node_modules` updated, but only at the root of the outermost
workspace. Installing inside a nested one builds a second dependency tree.

## The scripts

| Script | Does |
|---|---|
| `scripts/lockfile-check.sh` | Reports problems. Never stages or commits |
| `scripts/lockfile-refresh.sh` | Rewrites `pnpm-lock.yaml`. Installs no packages |

The check covers each submodule named in `pnpm-workspace.yaml`, and fails when:

| Failure | Because | Fix |
|---|---|---|
| submodule checked out at a commit other than the pinned one | pnpm reads the checkout, so the lockfile would describe another commit | stage the pointer, or `git submodule update <path>` |
| uncommitted manifest changes in a submodule | nobody else could reproduce the lockfile | commit in the submodule, then move the pointer |
| lockfile does not match the manifests | image builds would fail | `scripts/lockfile-refresh.sh` |
| lockfile or manifests differ from the index or `HEAD` | what was checked is not what is being committed or pushed | stage, commit or stash them |

A manifest is a `package.json` or `pnpm-workspace.yaml`.

By default it checks the index. `--head` checks the `HEAD` commit. `--pre-push` is `--head`, skipped
when the checked-out commit is not among those being pushed. `--root DIR` lets a parent repository
apply the same rules to itself; a submodule that has its own `scripts/lockfile-check.sh` is then
checked as well.

## Where it runs

| Where | When |
|---|---|
| `.githooks/pre-commit` | a manifest, the lockfile or a library pointer is staged |
| `.githooks/pre-push` | every push of the checked-out commit, which covers merges and `--no-verify` commits |
| `.github/workflows/lockfile-check.yml` | pushes to `master` and pull requests |
| `scripts/release.sh` | before a release starts |

## Limits

- Hooks can be bypassed; the workflow is the backstop.
- The libraries do not check their own lockfiles.
- Overrides in a library's `pnpm-workspace.yaml` do not apply here. Repeat any that this
  workspace needs.

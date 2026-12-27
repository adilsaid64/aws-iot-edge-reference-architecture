# Notes

What broke, how it was fixed, and why things are the way they are.

## Stages

| Stage         | Lifetime  | Old versions | `sst remove` |
| ------------- | --------- | ------------ | ------------ |
| `prod`        | permanent | kept         | blocked      |
| `dev`         | permanent | kept         | blocked      |
| anything else | preview   | deleted      | allowed      |

**Why previews don't keep versions.** A component version can't be overwritten.
If a preview kept its versions after `sst remove`, they would still exist in AWS
but not in Pulumi's state, and recreating that stage would fail with a conflict.

**Why `dev` and `prod` do.** They are a record of what shipped, and they stop a
version number being reused. `sst` won't delete them, so they need cleaning up
separately.

## Releases

Trunk-based: `main` is the only long-lived branch, and we fix forward.

1. A pull request deploys to its own preview.
2. Merging deploys to `dev`.
3. After approval, the same commit goes to `prod`.

**No release rollbacks, but devices still recover themselves.** Deployments use
Greengrass's `ROLLBACK` policy: a device whose update fails returns to what it was
running. Nobody can reach these devices, so they must stay healthy enough to
receive the fix.

## Component files

Each stage has its own bucket. A device downloads a component's files from it.

**Why the S3 path contains a content hash.** AWS records a hash of the file when a
component version is created, and devices reject a file that doesn't match.
Overwriting a file under the same version would break updates. With the hash in
the path, a changed file gets a new path, which changes the recipe. If the version
wasn't bumped, the deploy fails instead of the devices.

## Python components

Each one is its own `uv` project: `pyproject.toml` for dependencies, `uv.lock` for
exact versions, and its own virtual env on the device.

**Why packages are shipped in the zip.** Installing from PyPI on the device needs
a good connection, and can fail or give a different result at each site. The zip
holds the exact packages, so every device installs the same thing, offline.

**Why one virtual env per version.** If an update fails, the old version's
environment is still there, unchanged. Old ones aren't deleted yet, so they slowly
use disk space.

**Why one zip for every platform.** Each app lists its platforms in
`components.ts`. The zip holds the packages for all of them, and `pip` on the
device picks the ones that fit. That keeps one version for the whole fleet, but
apps with very large packages would be better with a zip per platform.

## Global and per-stage resources

- `infrastructure/global/` is for resources too slow or expensive to create for
  every pull request. `dev` and `prod` each own a set, and previews borrow `dev`'s.
- `infrastructure/services/` is created separately for every stage.

**Why `dev` and `prod` don't share one set.** A `dev` deploy could then break
`prod`. The cost of a second set is worth that isolation.

**The catch.** A preview can't test a change to a global resource. That change is
first exercised in `dev`, so only put something there if it's really too costly
to copy.

## Problems found

- **Prod was unprotected.** The generated config checked for a stage called
  `production`, but ours is `prod`, so `sst remove` could have deleted it. Stage
  checks now live in `infrastructure/stage.ts`.
- **No region was set.** Deploys would have used the AWS profile's default
  region. Both providers now set `eu-west-2`.

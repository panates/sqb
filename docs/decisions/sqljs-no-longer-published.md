# `@sqb/sqljs` is no longer published

**Decided 2026-12-05. 6.8.0 is the last version of `@sqb/sqljs` on npm.** The package stays in this
repository, and its tests keep running, until 7.0.0 deletes it.

## Why

npm's deprecation notice lives on a **version**, not on a package. `npm deprecate` marks the
versions that exist when it runs, and a version published later inherits nothing. So a deprecated
package that keeps getting released needs the notice applied again after every release, or it
installs with no warning at all. There is no manifest field that does it instead: `"deprecated"` in
package.json is not something npm reads, and the `@deprecated` TSDoc only reaches an editor.

That cannot be automated here. Releases publish over npm Trusted Publishing (OIDC), which
authorizes `publish`, `stage publish` and - since September 2026, opt-in - dist-tag moves. A
deprecation is a write to the package document, so OIDC does not cover it. The one secret this
repository can read, the organization's `PANATES_NPM_TOKEN`, belongs to npm.panates.dev and not to
registry.npmjs.org, and the company keeps no long-lived npmjs.com token by policy.

A CI job that tried it anyway shipped in 6.8.0 and failed on its first real release with
`404 Not Found - PUT https://registry.npmjs.org/@sqb%2fsqljs`, leaving `@sqb/sqljs@6.8.0` published
without a notice. Leaving the step to a person instead means every future release depends on
somebody remembering it, and 7.0.0 has no date - so one forgotten step quietly puts an unmarked
version of a dead package back in front of users.

Not publishing it is the only shape with nothing to remember.

## How

`packages/sqljs/.rmanrc.yml` carries `publish: { skip: true }`. rman reads that as the
repository's own declaration about the package, as opposed to `package.json#private`, and it
excludes the package from every publish target **and** from the version bump - `rman version`
reports `skip ... not published`. So the package's version stays 6.8.0 while the rest of the group
moves on.

That is what keeps `@sqb/migrator` installable. Its `peerDependencies` name `@sqb/sqljs` as
`workspace:^`, which pnpm rewrites at pack time to `^<the workspace package's version>`. Frozen at
6.8.0, that stays `^6.8.0` - a range the published 6.8.0 satisfies - however far the rest of the
line moves. Had the version kept rising without a publish, migrator would have shipped a peer range
no published version could satisfy.

## What this costs

A fix for `@sqb/sqljs` can no longer reach npm. The repository still tests it against the current
`@sqb/builder` and `@sqb/connect`, so a break shows up here, and the choice then is to publish one
more version deliberately (drop the `.rmanrc.yml`) or to bring the 7.0.0 deletion forward.

# Contributing

KeepCryptoClean handles adversarial network data and consensus-visible output.
Small behavioral changes can affect rewards, slashing, API policy, or operator
credentials. Keep pull requests narrow and explain the trust-boundary impact.

## Setup

```bash
corepack enable
corepack prepare yarn@1.22.22 --activate
yarn install --frozen-lockfile
export KCC_TARGET_USER_ID=1234567890
export KCC_RELEASE_COMMIT="$(git rev-parse HEAD)"
yarn test:ci
```

Node 22.22.x is the supported runtime. Run full CI and release checks on
Linux, where artifact inspection can use no-follow and nonblocking file opens.
Unit tests and the quality checks in `yarn test:ci` run without external
services or secrets once dependencies are installed.

## Required checks

```bash
yarn lint
yarn test:unit
yarn build --public-target-user-id "$KCC_TARGET_USER_ID" --release-commit "$KCC_RELEASE_COMMIT"
yarn verify:artifact
yarn verify:licenses
yarn smoke:artifact
yarn check:repository
yarn audit:production
yarn audit:all
docker compose config --quiet
```

`yarn test:ci` runs preflight, formatting, and the quality checks through
`yarn check:repository`. The audits use the registry and the Compose check
uses Docker. Do not weaken, skip, or mark a check `continue-on-error` merely to
merge a change.

## Design rules

- Preserve the strictly read-only design; an X write path is out of scope.
- Parse untrusted data into a strict bounded schema before using it.
- Bind evidence to the expected target, round, node identity, and source ID.
- Preserve the exactly-one live existence/author attestation contract; do not
  claim timeline completeness, novelty, or wall-clock freshness.
- Keep the consensus target embedded at build time; do not restore a per-node
  target variable.
- Use deterministic inputs for consensus and distribution logic.
- Return invalid on validation uncertainty; never approve because a dependency
  or network call failed.
- Use the structured logger and redact tokens, passwords, cookies, wallet data,
  request headers, and raw personal data.
- Add unit tests for success, malformed input, timeouts, replay, duplicates, and
  dependency failure.
- Do not add browser automation, X user access tokens, or any X write method.
- Never add a fallback corpus that can post campaign or harassment text.

## Network tests

Normal tests are offline. X integration tests must use the official read-only
API in an isolated test task, with a mocked transport in automated CI. No test
may post, reply, like, repost, follow, or send a DM.

## Koii changes

Changes to `config-task.yml`, lifecycle callbacks, audit rules, distribution
math, staking, bounty values, or package versions require:

1. an entry in `CHANGELOG.md`;
2. migration and rollback notes;
3. a Koii test-task run covering at least the release checklist; and
4. explicit confirmation of the task ID, environment, funding source, and
   operator before any remote update.

## Pull requests

Use the pull-request template. Include the reason, user-visible behavior,
threat-model change, test evidence, and anything not verified. Security reports
belong in a private advisory, as described in [SECURITY.md](SECURITY.md).

Contributions are licensed under the repository's [MIT license](LICENSE).

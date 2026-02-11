# PackageDetector (Cloudflare Workers)

PackageDetector monitors npm packages and alerts on any release metadata changes, including new versions and dist-tag movement.

## One-command setup

1. Install dependencies:

```bash
npm install
```

2. Run deploy:

```bash
npm run deploy
```

The wizard will:

- install/update local `wrangler@latest`
- run `wrangler login` automatically only when required
- create/reuse D1
- apply schema
- set/update admin password
- optionally seed initial package list and global webhooks
- deploy the worker
- print worker URL and one-time login URL

## Re-run and reset behavior

When rerunning deploy with an existing DB config, defaults are optimized for fast redeploy:

- reuses existing D1 by default
- does not force password rotation
- does not force re-entering package/webhook seed data
- issues a fresh one-time login link

Reset options:

- interactive prompt: `Completely reset existing data?`
- CLI flag:

```bash
npm run deploy -- --reset
```

## What it detects

For each monitored package:

- package availability changes (present vs missing in npm registry)
- newly published versions
- removed/unpublished versions
- metadata drift for tracked versions (`dist.integrity`, `shasum`, tarball URL, deprecation, etc.)
- dist-tag changes (`latest`, `next`, etc.)
- maintainer list changes (top-level maintainers)

Checks are scheduled every 5 minutes by default, with round-robin execution (one enabled package per tick) to stay inside worker limits.

## Dashboard features

- password-protected admin UI
- add/edit/delete package monitors
- per-package and global alert destinations (Slack/webhook)
- manual check trigger
- event chart + full snapshot diff history

## Alerting

Supports:

- Slack incoming webhooks
- generic webhook POST

Alert kinds:

- `package_change`
- `package_error`

## Runtime vars

In `wrangler.toml` `[vars]`:

- `AUTH_COOKIE_NAME` (default: `packagedetector_session`)
- `SESSION_TTL_HOURS` (default: `168`)
- `NPM_REGISTRY_URL` (default: `https://registry.npmjs.org`)
- `VERSION_SAMPLE_SIZE` (default: `40`)
- `GLOBAL_SLACK_WEBHOOK` (optional fallback)
- `GLOBAL_WEBHOOK_URL` (optional fallback)

## Quality checks

```bash
npm run lint
npm run build
npm test
```

## Security notes

- Password hashing: PBKDF2 + per-user salt
- Session tokens are random and stored hashed
- Auth cookies are `HttpOnly`, `Secure`, `SameSite=Strict`

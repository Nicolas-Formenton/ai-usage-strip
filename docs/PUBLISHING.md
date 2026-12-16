# Publishing to the Hermes plugin catalog

This is the maintainer checklist for getting AI Usage Strip listed. The catalog is
a JSON file built from `plugin-catalog/*.yaml` entries in
`NousResearch/hermes-agent`; a maintainer reviews an entry before merging it.

## 1. Publish the repository

- Create a **public** GitHub repository: `https://github.com/Nicolas-Formenton/ai-usage-strip`.
- Push the default branch. Do not rewrite history after the catalog entry pins a
  commit; the entry records a full 40-character SHA.
- No secrets, `.env`, `auth.json`, emails, or account data may be committed. The
  `.gitignore` covers the common local files.

## 2. Validate the desktop package

From the repository root:

```bash
node --check plugin/desktop/plugin.js
hermes plugins validate plugin --json
```

The desktop package lives under `subdir: plugin`. Validating that folder keeps
the optional `provider/commandcode-usage/` companion out of the desktop
package's scan. The desktop package passes security, `no core override` and
`desktop surface`. The only warning is the expected `no __init__.py` for a
manifest-only desktop plugin.

The companion provider is validated separately:

```bash
hermes plugins validate provider/commandcode-usage --json
hermes plugins validate provider/nous-usage --json
```

Both companions pass security and `no core override`. They report the expected `private core imports` warning for `hermes_cli.runtime_provider` / `hermes_cli.nous_account`; those are the current public paths for the provider-wide usage calls. The desktop catalog entry does not include either companion. Upstreaming the fetchers to Hermes core would remove them and the warnings.

## 3. Build the catalog entry

Use the full commit SHA that was pushed:

```yaml
name: ai-usage-strip
title: AI Usage Strip
repo: https://github.com/Nicolas-Formenton/ai-usage-strip
subdir: plugin
sha: <40-CHARACTER-COMMIT-SHA>
description: "AI usage and quota chip for Hermes Desktop: Claude, Codex, CommandCode and Nous (5H/24H, weekly and monthly limits). One bar per provider, used %, red at 80%+, popover with resets; no network or credentials in the desktop plugin."
maintainer: Nicolas-Formenton
tier: community
category: desktop
requires_hermes: ">=0.21"
platforms: [macos, linux, windows]
docs_url: https://github.com/Nicolas-Formenton/ai-usage-strip
image: https://raw.githubusercontent.com/Nicolas-Formenton/ai-usage-strip/<40-CHARACTER-COMMIT-SHA>/screenshots/hero.png
screenshots:
  - https://raw.githubusercontent.com/Nicolas-Formenton/ai-usage-strip/<40-CHARACTER-COMMIT-SHA>/screenshots/popover.png
  - https://raw.githubusercontent.com/Nicolas-Formenton/ai-usage-strip/<40-CHARACTER-COMMIT-SHA>/screenshots/chip.png
capabilities:
  provides_tools: []
  provides_hooks: []
  provides_middleware: []
  requires_env: []
```

The entry and the images resolve at the pinned SHA, so the screenshot URLs must
use that SHA, not `main`.

## 4. Open the submission PR

1. Fork `NousResearch/hermes-agent`.
2. Add exactly one file: `plugin-catalog/ai-usage-strip.yaml` with the entry above.
3. Open a pull request. The catalog CI runs `hermes plugins validate` on the
   repo at the pinned SHA; a maintainer then reviews it.
4. If the reviewer asks for changes, push a new commit to the plugin repo and
   update the `sha` (and screenshot URLs) in the same PR.

## 5. After merge

```bash
hermes plugins install ai-usage-strip
```

The Marketplace card shows the entry's description, README, hero image and
screenshots. Updates follow the same flow: bump `plugin.yaml` version, commit,
push, open a catalog PR with the new SHA.

## Follow-ups

- **CommandCode companion:** keep `provider/commandcode-usage/` documented in
  the README. It is not part of the `subdir: plugin` package. A separate
  catalog entry for the provider (or an upstream core PR adding a CommandCode
  usage fetcher) is the clean long-term path.
- **Other providers:** the README's "Adding a provider" section is the contract.
  A provider only shows numbers when the gateway returns usage windows for its
  slug; add a provider plugin or upstream the fetcher otherwise.
- **Trademarks:** the marks are used for identification only. Keep the
  attribution section in the README.

## Checklist

- [ ] Public repo created and pushed.
- [ ] `node --check plugin/desktop/plugin.js` passes.
- [ ] `hermes plugins validate plugin --json` passes (only the expected
      manifest-only warning).
- [ ] No secrets, emails, profile names or account data in commits or images.
- [ ] Commit SHA recorded and used in the catalog entry and image URLs.
- [ ] One `plugin-catalog/ai-usage-strip.yaml` file in the PR.
- [ ] README and screenshots render in the Marketplace preview.

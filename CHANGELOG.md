# Changelog

## 0.2.0 - 2026-12-16

- Public release.
- One compact footer unit per provider (Claude, Codex, CommandCode) with a single square-dot bar.
- Used-percentage convention: 100% means the limit is spent; red at 80% or more.
- Popover with 5h / 7D / 30D / Fable rows, aligned bars, one-line reset summary and a refresh button.
- Per-profile sweep via `host.profileRoutes` / `host.requestProfile`.
- English UI; no credentials, network calls or storage in the desktop plugin.
- Optional `commandcode-usage` companion provider plugin registers a `fetch_account_usage` subclass through the public `register_provider` API.

## 0.1.0

- Internal prototype: Claude and Codex chip, then CommandCode, Fable row, stale fallback.

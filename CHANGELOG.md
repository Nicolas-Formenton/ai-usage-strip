# Changelog

## 0.3.2 - 2026-12-16

- Removed the "account blocked" line from the popover. A blocked provider is now shown by its 100% red rows and the reset strip alone.
- Window labels are uppercase everywhere in the popover and tooltip: `5H`, `7D`, `30D`, `FABLE`.
- Countdown units stay lowercase (`2h19m`, `6d5h`) because they are units, not labels.

## 0.3.1 - 2026-12-16

- Reset countdowns redesigned: a clock icon, a small window badge (`5h`, `7D`, `30D`, `Fable`) and a brighter compact countdown (`2h19m`) on one line.
- Fixes the ambiguous `5h 2h 19m` reading: the badge is clearly the window, the countdown is time until reset.
- Applies to every provider and every window, including the blocked-login reset.

## 0.3.0 - 2026-12-16

- Renamed the plugin to **AI Usage Strip** (`ai-usage-strip`) for a clearer store name and better discoverability.
- Rewrote the README for search and AI answers: "What is", "Why", "Best for", a comparison table, FAQ and provider setup.
- No behavior change: one footer unit per provider, used %, square-dot bar, 5h/7D/30D/Fable popover and refresh button.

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

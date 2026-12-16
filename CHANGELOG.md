# Changelog

## 0.4.3 - 2026-12-16

- Raise the local-profile sweep bound from 12 to 32. On a fleet with more than twelve profiles, `vest` could fall outside the old cap, so the Claude subscription login was never queried even though the gateway had its windows. The chip now includes it.
- The gateway restart is still required after a new provider login; with the raised bound, no profile has to be removed to make room.

## 0.4.2 - 2026-12-16

- Hide providers from the footer without losing their data: each provider header in the popover has an eye button. Clicking it removes that provider from the chip; the popover still lists all four and the choice persists in plugin storage. An eye-off fallback stays in the footer if every provider is hidden.
- Docs: local preference storage is now described; no credentials or network calls are added.

## 0.4.1 - 2026-12-16

- Nous mark is now the official monochrome vector (icon-only), filled with `currentColor` so it uses the same muted ink as the Claude, Codex and CommandCode marks. Removed the raster tile.
- `Mark` supports SVG `fill-rule` so the portrait's negative-space details survive at small sizes.

## 0.4.0 - 2026-12-16

- Added **Nous** as a fourth provider. The Portal reports Today (24H), This week (7D) and This month (30D), so the footer tags the short window `24H`; Nous has no 5-hour window.
- Added the optional `nous-usage` provider companion; it exposes the Portal's usage windows to Hermes's `model.options` without storing credentials.
- The popover now supports a 24H row and 24H reset badge alongside 5H/7D/30D/FABLE.
- Current 24H data is read only from the signed-in Nous profile; other profiles are unchanged.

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

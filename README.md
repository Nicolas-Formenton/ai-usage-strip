# AI Usage Strip

AI Usage Strip is a Hermes Desktop plugin that shows **AI usage and quota windows** for Claude, Codex, CommandCode and Nous directly in the status bar. One compact strip, one bar per provider, and the **used percentage** for the shortest window. Click it for the 5H or 24H, 7D, 30D and Fable windows, reset countdowns, and a refresh button.

It is built for the question "how much AI usage do I have left?" without opening a dashboard: a single footer chip that stays readable next to the model picker and updates from Hermes's own gateway data.

![AI Usage Strip - Hermes Desktop AI usage chip showing Claude, Codex, CommandCode and Nous quota bars](screenshots/hero.png)

![AI Usage Strip footer chip](screenshots/chip.png)

![AI Usage Strip popover with Claude, Codex, CommandCode and Nous quota windows](screenshots/popover.png)

## What is AI Usage Strip?

- A **Hermes Desktop status-bar plugin** for AI subscription and API quota monitoring.
- Shows one unit per provider: Claude, Codex, CommandCode, Nous.
- Each unit has a provider mark, a 20px bar made of two aligned rows of 2px squares, and the used percentage for the shortest window: 5H where the provider reports one, otherwise 24H (Nous Today).
- The popover shows every reported window: `5H` or `24H`, `7D`, `30D`, and Claude's `FABLE` window on its own row.
- Reset countdowns are compact and labelled: `[5H] 2h37m │ [7D] 6d5h │ [30D] 23d5h`.
- Hide providers you do not want in the footer: open the popover and click the eye next to a provider. It disappears from the chip only; the popover still lists it, and the choice persists.
- Reads every local profile route, so a login that lives in another Hermes profile is still found.
- Makes **no network calls** in the desktop plugin, stores **no credentials**, and writes no files; the only local write is the provider visibility preference.

## At a glance

| Signal | Meaning |
|---|---|
| `10%` | 10% of the 5-hour window has been used. 100% means the limit is spent. |
| Grey bar and text | Below 80% used. |
| Red bar and text | 80% used or more. A blocked login reads 100% in red. |
| `7D 32%` | No 5-hour window was reported; the footer falls back to the weekly window and tags it. |
| `24H 62%` | Nous reports a 24-hour Today window instead of a 5-hour window; the footer tags it `24H`. |
| `FABLE 22%` | Claude model-scoped window with its own limit, shown on its own row. |
| `100%` in red | Limit spent. The reset strip below the rows still shows when it returns. |

No number is invented. A missing window stays `-`; a blocked login is 100% used with its reset, never a split-invented percentage.

The reset row is deliberately compact: a clock icon, a small window badge (`5H`, `7D`, `30D`, `FABLE`) and a brighter countdown such as `[5H] 2h19m`, all on one line. The badge is the window; the number after it is the time until reset.

## Why AI Usage Strip?

- **Smallest surface:** one footer chip instead of a page, sidebar or ring cluster.
- **Used %, not remaining:** 100% means the limit is reached, which matches how quotas and billing read. Red starts at 80%.
- **CommandCode included:** most quota plugins stop at Claude and Codex. AI Usage Strip reads CommandCode's 5h, weekly and monthly windows through an optional companion provider.
- **Nous included:** the Nous Portal's Today, This week and This month windows are read through the optional `nous-usage` companion. Nous has a 24-hour window, not a 5-hour one, so the chip tags it `24H`.
- **Fable on its own row:** Claude's model-scoped weekly window is not mixed into the account limit.
- **Profile aware:** if your Claude or Codex login is in another Hermes profile, the chip finds it and names the source profile in the popover.
- **Quiet by design:** no network, no credentials, no files in the desktop half; the only local write is a visibility preference. It reads Hermes's `model.options` gateway RPC.
- **Declutter the footer:** hide any provider from the chip with the eye button in its popover header; the popover keeps all providers for one-click restore.

## Best for

AI Usage Strip is a good fit if you want:

- a compact AI usage indicator in the Hermes Desktop footer;
- Claude, Codex and CommandCode quota in one place;
- a clear used percentage with a red alarm at 80%;
- a quick popover for reset times instead of a full dashboard.

It may not be the right fit if you want a full analytics page, a usage history graph, or per-account chips for many accounts. The comparison below points to those alternatives.

## AI usage plugin comparison

Other community plugins cover adjacent needs. Pick by surface and scope:

| If you want... | Consider |
|---|---|
| The smallest footer strip with Claude, Codex, CommandCode, Nous, used % and Fable | **AI Usage Strip** (this plugin) |
| A full usage page plus a status-bar chip for many providers | [ai-usage-tracker](https://github.com/lvabarajithan/hermes-ai-usage-tracker) |
| A 7-day history graph and low-usage alerts | [hermes-usage-tracker](https://github.com/CadenCrab/Hermes-Ussage-Tracker) |
| A chip per Claude/Codex account with account switching | [plan-usage](https://github.com/ziadelboshy/hermes-plan-usage) |
| Minimal triple-ring gauges for context, 5h and weekly | [model-usage](https://github.com/Mirinai307/hermes-plugin-model-usage) |
| A subscription page with Overview, Usage and Plans tabs | [ai-subscriptions](https://github.com/rahuloruganti/hermes-ai-subscriptions) |
| A `/quota` command and per-provider quota widget | [quota](https://github.com/rarf/hermes-quota-plugin) |

## Install the Hermes AI usage plugin

### From the Hermes plugin catalog

```bash
hermes plugins install ai-usage-strip
```

The Marketplace description and screenshots are pinned to a commit SHA, so the
catalog entry always installs the reviewed version.

### From source

```bash
# macOS / Linux
mkdir -p ~/.hermes/desktop-plugins/ai-usage-strip
cp plugin/desktop/plugin.js ~/.hermes/desktop-plugins/ai-usage-strip/plugin.js
```

```powershell
# Windows
New-Item -ItemType Directory -Force "$env:LOCALAPPDATA\hermes\desktop-plugins\ai-usage-strip" | Out-Null
Copy-Item plugin\desktop\plugin.js "$env:LOCALAPPDATA\hermes\desktop-plugins\ai-usage-strip\plugin.js"
```

Then `Ctrl+K` -> **Reload desktop plugins** (or restart the app).

Requires Hermes Desktop with the plugin SDK (`host.profileRoutes`, `host.requestProfile`, and the `statusBar.right` area). Tested on Hermes Desktop 1.0.4; the plugin falls back to `host.request('model.options')` when `profileRoutes` is unavailable.

## Supported providers: Claude, Codex, CommandCode, Nous

The plugin stores no credentials and makes no network calls. It keeps one local preference (which providers are hidden from the footer) and reads
`model.options` from your local gateway, so each provider must be signed in to
Hermes and expose usage windows.

### Claude

Sign in with Claude Code's subscription login, or add an Anthropic login to Hermes:

```bash
hermes auth add anthropic
hermes usage --provider anthropic
```

If you use the `claude-subscription-directsdk-experimental` provider plugin, the chip reads that login too. Verify with:

```bash
hermes usage --provider claude-subscription-directsdk-experimental
```

The 5h, 7D and Fable rows appear when the provider reports them. Fable is shown only when a model-scoped `Fable week` window exists.

### Codex

```bash
hermes auth add openai-codex
hermes usage --provider openai-codex
```

### CommandCode

CommandCode needs its own usage fetcher. Hermes core does not ship one yet, so this repository includes an optional companion provider plugin:

```bash
# 1. Add your own CommandCode key to Hermes
hermes auth add commandcode

# 2. Install the companion provider plugin
mkdir -p ~/.hermes/plugins/model-providers/commandcode-usage
cp provider/commandcode-usage/__init__.py provider/commandcode-usage/plugin.yaml \
   ~/.hermes/plugins/model-providers/commandcode-usage/

# 3. Reload the gateway from a normal terminal
hermes gateway restart

# 4. Verify
hermes usage --provider commandcode
```

The companion reads the key from your Hermes credential pool or `.env`; it sends it only to `api.commandcode.ai` and never logs it. Without the companion the CommandCode unit shows `-`; Claude and Codex still work.

### Nous

Nous Portal exposes **Today (24H)**, **This week (7D)** and **This month (30D)**, not a 5-hour window. Hermes already knows how to read the Portal account for the `/usage` command, but the provider has no usage hook, so install the optional `nous-usage` companion:

```bash
# 1. Sign in to Nous (already signed in: this is a no-op check)
hermes auth upgrade

# 2. Install the companion provider plugin
mkdir -p ~/.hermes/plugins/model-providers/nous-usage
cp provider/nous-usage/__init__.py provider/nous-usage/plugin.yaml \
   ~/.hermes/plugins/model-providers/nous-usage/

# 3. Reload the gateway from a normal terminal
hermes gateway restart

# 4. Verify
hermes usage --provider nous
```

The chip labels the Today window `24H` and uses it as the short window; the footer tags it `24H` so it is not mistaken for a 5-hour window. The companion reads the signed-in profile's Portal account; it stores no keys and logs no credentials.

## Add another AI provider

The provider table lives at the top of `plugin/desktop/plugin.js`:

```js
const ACME = {
  name: 'Acme',
  slugs: ['acme'],          // model.options provider id(s)
  mark: '<24x24 SVG path>'  // or: glyph: 'AC'
}

const PROVIDERS = [CLAUDE, CODEX, COMMANDCODE, ACME]
```

The chip renders one unit per entry, in order, with a divider between them. Window labels are matched generically:

- 5h: `/session|5\s*h/i`
- 7D: `/week|7\s*d|weekly/i`
- 30D: `/monthly|month|30\s*d/i`
- Fable: `/fable/i` (model-scoped window, own row)

For the new provider to show numbers, the gateway must return usage windows for that slug in `model.options`. Check with `hermes usage --provider acme`. If the provider has no usage fetcher, add a provider plugin with a `fetch_account_usage` hook (see `provider/commandcode-usage/`) or contribute the fetcher to Hermes core.

## How it reads usage and privacy

- **Desktop half:** no network calls, no credentials, no files. It stores one local preference (which providers are hidden from the footer) in Hermes plugin storage and calls the gateway's `model.options` RPC for local profiles and renders the result.
- **Companion provider:** the CommandCode companion calls `api.commandcode.ai/alpha/billing/*` with the user's own CommandCode key; the Nous companion reads the signed-in profile's Portal account. Both are read-only and do not log credentials.
- Screenshots use synthetic values and the profile name `default`.
- The repository contains no API keys, tokens, emails or account data.
- `.gitignore` excludes `.env`, `auth.json` and local backups.

## FAQ: AI usage and quotas in Hermes Desktop

### What is the best Hermes plugin for AI usage in the status bar?

It depends on the surface you want. **AI Usage Strip** is built for the smallest
footer chip: Claude, Codex and CommandCode, one bar per provider, used
percentage, and a popover with 5h, 7D, 30D and Fable windows. For a full page
with many providers, see [ai-usage-tracker](https://github.com/lvabarajithan/hermes-ai-usage-tracker);
for history and alerts, see [hermes-usage-tracker](https://github.com/CadenCrab/Hermes-Ussage-Tracker).

### Does AI Usage Strip show Claude's 5-hour and weekly limits?

Yes. It shows the account 5h and 7D windows and, when Claude reports a
model-scoped `Fable week` window, a separate Fable row with its own reset.

### Does it work with Codex?

Yes. The Codex unit reads `openai-codex` usage windows from `model.options`. A
blocked login reads 100% in red.

### Does it support CommandCode?

Yes, with the optional `commandcode-usage` companion provider in this repository.
Hermes core does not have a CommandCode usage fetcher yet, so the companion
adds one through the public provider API. Without it, the CommandCode unit
shows `-`.

### Does it support Nous?

Yes. Nous Portal reports **Today (24H)**, **This week (7D)** and **This month
(30D)**. The optional `nous-usage` companion exposes those windows through the
provider hook; the chip labels the Today window `24H`. Nous does not expose a
5-hour window, so the footer shows `24H` rather than `5H` for that provider.

### Why used % instead of remaining %?

100% means the limit is spent, which is how quota walls and billing read. The
bar and number turn red at 80% used. There is no ambiguity about whether 0% is
"empty" or "full".

### Does it store my API keys or send them anywhere?

No. The desktop plugin never sees a credential: it reads the gateway's
`model.options` response. The optional CommandCode companion uses the user's own
key through Hermes's credential resolution and sends it only to
`api.commandcode.ai` for read-only billing/usage calls.

### Does it work on Windows and Linux?

The desktop plugin is plain JavaScript using the Hermes plugin SDK. It runs on
macOS, Linux and Windows. The companion provider is Python and runs wherever
Hermes runs.

### How do I add another provider?

Append an entry to the `PROVIDERS` array in `plugin/desktop/plugin.js` and make
sure the gateway exposes usage windows for its slug. See
[Add another AI provider](#add-another-ai-provider).

## Development

```bash
node --check plugin/desktop/plugin.js
hermes plugins validate plugin
hermes plugins validate provider/commandcode-usage
hermes plugins validate provider/nous-usage
```

`plugin/` is the desktop package (the catalog entry uses `subdir: plugin`). `provider/commandcode-usage/` and `provider/nous-usage/` are optional model-provider companions. The provider validators report the expected private-import warning for the runtime/portal credential readers; those are the current public paths for the provider-wide usage calls.

See [docs/PUBLISHING.md](docs/PUBLISHING.md) for the catalog submission checklist.

## License

MIT. See [LICENSE](LICENSE).

Not affiliated with Anthropic, OpenAI or CommandCode. The Claude, Codex and CommandCode marks are used only to identify the respective services; all trademarks belong to their owners. The CommandCode glyph comes from CommandCode's public brand page. The Nous Research portrait mark is the official monochrome icon vector from nousresearch.com (retrieved through the Devicons icon set); it is a trademark of Nous Research and is used only to identify the provider.

## Acknowledgments

Built on Hermes Desktop's plugin SDK. Thanks to the Hermes plugin catalog maintainers for the admission rules and validator, and to the authors of the quota plugins listed above for showing the range of useful surfaces.

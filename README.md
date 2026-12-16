# Quota Pair

A compact Hermes Desktop status-bar chip for provider quota windows.

One unit per provider: a mark, a 20px bar made of two aligned rows of 2px squares, and the **used** percentage for the 5-hour window. Click opens a popover with the 5h, 7D, 30D and Fable windows, reset countdowns, and a refresh button.

![Quota Pair](screenshots/hero.png)

![Footer chip](screenshots/chip.png)

![Popover](screenshots/popover.png)

## What it shows

| Signal | Meaning |
|---|---|
| `10%` | 10% of the 5-hour window has been used. 100% means the limit is spent. |
| Grey bar / text | Below 80% used. |
| Red bar / text | 80% used or more; a blocked login reads 100% and is red. |
| `7D 32%` | No 5-hour window was reported; the footer falls back to the weekly window and tags it. |
| `Fable 22%` | Model-scoped window with its own limit, shown on its own row in the popover. |

- The popover labels are `5h`, `7D`, `30D` and `Fable`, with the reset countdowns on one line: `5h 2h 37m | 7D 6d 5h | 30D 23d 5h`.
- The chip reads every local profile route, not just the profile the chat is focused on, because a subscription login can live in another profile. The popover names the profile that supplied the reading.
- No number is invented. A missing window stays `—`; a blocked login is 100% used with its reset, never a split-invented percentage.

## Install

Once listed in the Hermes plugin catalog:

```bash
hermes plugins install quota-pair
```

From source, copy the desktop entry into the desktop plugins directory and reload:

```bash
# macOS / Linux
mkdir -p ~/.hermes/desktop-plugins/quota-pair
cp plugin/desktop/plugin.js ~/.hermes/desktop-plugins/quota-pair/plugin.js
```

```powershell
# Windows
New-Item -ItemType Directory -Force "$env:LOCALAPPDATA\hermes\desktop-plugins\quota-pair" | Out-Null
Copy-Item plugin\desktop\plugin.js "$env:LOCALAPPDATA\hermes\desktop-plugins\quota-pair\plugin.js"
```

Then `Ctrl+K` -> **Reload desktop plugins** (or restart the app).

Requires Hermes Desktop with the plugin SDK (`host.profileRoutes`, `host.requestProfile`, and the `statusBar.right` area). Tested on Hermes Desktop 1.0.4.

## Provider setup

The plugin stores no credentials and makes no network calls. It only reads `model.options` from your local gateway, so each provider needs to be signed in to Hermes and expose usage windows.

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

The companion reads the key from your Hermes credential pool or `.env`; it sends it only to `api.commandcode.ai` and never logs it. Without the companion the CommandCode unit shows `—`; Claude and Codex still work.

## Adding a provider

The provider table lives at the top of `plugin/desktop/plugin.js`:

```js
const ACME = {
  name: 'Acme',
  slugs: ['acme'],          // model.options provider id(s)
  mark: '<24x24 SVG path>'  // or: glyph: 'AC'
}

const PROVIDERS = [CLAUDE, CODEX, COMMANDCODE, ACME]
```

The chip renders one unit per entry, in order, with a divider between them. The window labels are matched generically:

- 5h: `/session|5\s*h/i`
- 7D: `/week|7\s*d|weekly/i`
- 30D: `/monthly|month|30\s*d/i`
- Fable: `/fable/i` (model-scoped window, own row)

For the new provider to show numbers, the gateway must return usage windows for that slug in `model.options`. Check with `hermes usage --provider acme`. If the provider has no usage fetcher, add a provider plugin with a `fetch_account_usage` hook (see `provider/commandcode-usage/`) or contribute the fetcher to Hermes core.

## Privacy

- **Desktop half:** no network calls, no credentials, no files, no storage. It calls the gateway's `model.options` RPC for local profiles and renders the result.
- **Companion provider:** calls `api.commandcode.ai/alpha/billing/*` with the user's own CommandCode key, read through Hermes's credential resolution. It is read-only and does not log the key.
- Screenshots use synthetic values and the profile name `default`.
- The repository contains no API keys, tokens, emails or account data.

## Development

```bash
node --check plugin/desktop/plugin.js
hermes plugins validate plugin
hermes plugins validate provider/commandcode-usage
```

`plugin/` is the desktop package (the catalog entry uses `subdir: plugin`). `provider/commandcode-usage/` is the optional model-provider companion. The provider validator reports one warning about `hermes_cli.runtime_provider`; that is the only public path currently available for the provider-wide usage call to resolve the user's pooled key.

## License

MIT. See [LICENSE](LICENSE).

Not affiliated with Anthropic, OpenAI or CommandCode. The Claude, Codex and CommandCode marks are used only to identify the respective services; all trademarks belong to their owners. The CommandCode glyph comes from CommandCode's public brand page.

## Acknowledgments

Built on Hermes Desktop's plugin SDK. Thanks to the Hermes plugin catalog maintainers for the admission rules and validator.

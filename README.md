# AgentRouter × DeepSeek Harness kit (personal setup)

A small kit that lets [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)
(`dsh`) use the models on your [AgentRouter](https://agentrouter.org) account —
with your own API key. The model list is **fetched live** from your account at
setup time, so nothing here goes stale when AgentRouter changes its lineup.

> **Private / personal use.** This is a backup of a working local setup. Read
> the caveat below before doing anything with it beyond your own machine.

---

## What this actually does (read this)

DeepSeek Harness is open source and provider-agnostic — it will talk to any
OpenAI-compatible endpoint. It does **not** block anything.

The catch is on **AgentRouter's** side: AgentRouter only accepts requests whose
`User-Agent` is exactly `claude-cli/1.0.0 (external, cli)` (Claude Code's native
UA). dsh sends its own `deepseek-harness/…` UA, which AgentRouter rejects with
`401 unauthorized client detected`. dsh gives no way to change that header.

So this kit runs a **local proxy** (`proxy/proxy.mjs`) that sits in front of
AgentRouter, rewrites the outbound `User-Agent` to the one AgentRouter expects,
and injects your key. dsh points at the proxy instead of at AgentRouter directly.

**Caveat:** rewriting the User-Agent makes dsh identify as an accepted client.
`deepseek-harness` was added to AgentRouter's supported-client list, but its own
UA string is still rejected, which is what this works around. This is fine for
personal use of your own account and credits, but it may be against
AgentRouter's terms; if they enforce it your account/credits could be suspended.
The clean long-term fix is for AgentRouter to accept dsh's own UA directly (then
you can point dsh straight at `https://agentrouter.org/v1` and delete the proxy).
Don't redistribute this expecting it to keep working.

---

## Prerequisites

- **Node.js 22.19+ or 24+** (`node -v`)
- **DeepSeek Harness** installed. Easiest is the global CLI:
  ```sh
  npm i -g @deepseek-ai/dsh
  ```
  (Or build from source: `git clone https://github.com/deepseek-ai/deepseek-harness.git && cd deepseek-harness && corepack pnpm install && corepack pnpm run build`.)
- An **AgentRouter account + API token** (https://agentrouter.org/console → API Token)

## Setup (asks for your API key)

```sh
sh scripts/setup.sh
```
It prompts for your AgentRouter token (hidden input), stores it in `proxy/.key`
(git-ignored, `chmod 600`), then runs `scripts/configure-dsh.mjs`, which **fetches
your live model list** from AgentRouter and writes the provider into
`~/.dsh/settings.yaml`. Your real key never leaves `proxy/.key`.

## Run it

```sh
sh scripts/start.sh
```
This starts the proxy, then launches dsh — using a global `dsh` if present, or
`DSH_DIR=/path/to/deepseek-harness sh scripts/start.sh` for a source checkout.
Open the `http://127.0.0.1:3080/?token=…` URL it prints, click **Choose
workspace**, pick a folder, then pick a model in the composer and chat.

Both the proxy and dsh must be running. Stop everything with:
```sh
sh scripts/stop.sh
```

## Both surfaces: desktop app + web UI

DeepSeek Harness has two surfaces that each use their own profile under
`~/.dsh/profiles/`: the **web UI** (`dsh web`, opens in your browser) and the
**desktop app**. dsh imports `settings.yaml` into only the *first* profile it
boots, so to configure **both**:

1. Run `sh scripts/setup.sh` (writes `settings.yaml` with your live models).
2. Launch each surface you want at least once (the desktop app, and `dsh web`)
   so each profile folder exists.
3. Write the provider into every profile at once:
   ```sh
   node scripts/configure-dsh.mjs --profiles
   ```
   This sets the AgentRouter provider + default model in each profile's
   `cordis.patch.yml`, merging with any providers already there (e.g. a direct
   Anthropic one is left untouched).
4. Quit & reopen the desktop app, and restart `dsh web`, to reload.

## Models

Whatever your AgentRouter account exposes via `GET /v1/models` is what you get —
`configure-dsh.mjs` writes exactly that list, and prefers a `deepseek-*` model as
the default (usually the cheapest). **Nothing here is free:** every model is
billed per token against your AgentRouter balance. See exact deductions in your
AgentRouter console → **Usage log**.

To refresh after AgentRouter adds/removes models: re-run `sh scripts/setup.sh`
(it re-fetches), or in the app use **Settings → Models → AgentRouter → Fetch
available models**.

## Files

| Path | Purpose |
|---|---|
| `proxy/proxy.mjs` | The User-Agent bridge (no dependencies) |
| `scripts/setup.sh` | Prompts for the key, stores it, configures dsh |
| `scripts/configure-dsh.mjs` | Fetches live models + writes the dsh provider. Default: `~/.dsh/settings.yaml`. `--profiles`: every profile (desktop app + web UI) |
| `scripts/start.sh` / `stop.sh` | Launch / stop proxy + dsh |
| `dsh/settings.provider.yaml` | Reference copy of the provider config |
| `PROMPT.md` | A prompt to hand this repo to an AI coding agent for setup |

## Troubleshooting

- **`401 unauthorized client detected`** — a request reached AgentRouter without
  the rewritten UA (proxy not running, or dsh base URL isn't the proxy). Confirm
  the proxy is listening on 8788 and `~/.dsh/settings.yaml` `baseURL` is
  `http://127.0.0.1:8788/v1`.
- **`address already in use`** — a proxy or dsh is already running on that port.
  `sh scripts/stop.sh` then start again.
- **Setup can't fetch models** — check your key and network; `configure-dsh.mjs`
  writes nothing if the fetch fails (so you never get a stale list).
- **A reasoning model errors** — the `compat` block (`supportsDeveloperRole:
  false`, `maxTokensField: max_tokens`) handles the common cases; it's already
  in the provider config.

## Security

- Your API key lives only in `proxy/.key` (git-ignored). It is **never** written
  to `~/.dsh/settings.yaml` or committed — dsh sends a placeholder and the proxy
  injects the real key.
- The proxy binds to `127.0.0.1` only. Nothing is exposed off your machine.

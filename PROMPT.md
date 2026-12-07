# Setup prompt — hand this to an AI coding agent on a brand-new machine

Copy everything in the block below and paste it to an AI coding agent (Claude
Code, Cursor, etc.) that can run shell commands on your computer. It sets up
DeepSeek Harness to use your AgentRouter account from scratch, for **both** the
desktop app and the web UI (`dsh web`). Have your AgentRouter API token ready to
paste when it asks.

---

```text
Set up DeepSeek Harness to use my AgentRouter account on this machine, for BOTH
the desktop app AND the web UI (`dsh web`), using this repo:
https://github.com/Itsme23476/agentrouter-dsh-kit

Do it in this order:

1. Clone the repo and read its README.md first so you understand what the proxy
   does (it rewrites the User-Agent so AgentRouter accepts DeepSeek Harness):
       git clone https://github.com/Itsme23476/agentrouter-dsh-kit.git
       cd agentrouter-dsh-kit
2. Check prerequisites: Node 22.19+ (`node -v`).
   - Web UI: install the global CLI if missing -> `npm i -g @deepseek-ai/dsh`.
   - Desktop app: if I want it too, I'll install the DeepSeek Harness desktop
     app from its official download. Tell me to launch it ONCE so it creates its
     profile, then continue.
3. Run `sh scripts/setup.sh` and let ME paste my AgentRouter API key when it
   asks (hidden input). The key must ONLY go into proxy/.key (git-ignored) —
   never commit it, never print it back to me, and don't put it in
   ~/.dsh/settings.yaml. setup.sh fetches my LIVE model list and writes the
   provider into ~/.dsh/settings.yaml. Do NOT hardcode model names.
4. Configure BOTH surfaces. dsh imports settings.yaml into only the first
   profile it boots, so to cover the desktop app AND the web UI:
   - Launch each surface I want at least once (the desktop app, and `dsh web`)
     so each profile exists under ~/.dsh/profiles/.
   - Then run `node scripts/configure-dsh.mjs --profiles`. This writes the
     AgentRouter provider + default model into EVERY profile's cordis.patch.yml
     (desktop and web), merging with anything already there.
   - Tell me which profiles it patched and which models it found.
5. Start the proxy and the web UI with `sh scripts/start.sh` and give me the
   http://127.0.0.1:3080/?token=... URL it prints. For the desktop app, tell me
   to QUIT and REOPEN it so it reloads the config.
6. Remind me: the proxy must stay running while I use EITHER surface; click
   Choose workspace, pick a folder, and select a model in the composer. Every
   model is billed per token against my AgentRouter balance.

Note: the proxy rewrites the User-Agent to satisfy AgentRouter's client check —
it's for my own personal use with my own account.
```

---

That's it. Both the proxy and whichever dsh surface you use need to stay running;
re-run `sh scripts/start.sh` after a reboot, and `sh scripts/stop.sh` to stop.

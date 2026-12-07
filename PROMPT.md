# Setup prompt — hand this to an AI coding agent on a brand-new machine

Copy everything in the block below and paste it to an AI coding agent (Claude
Code, Cursor, etc.) that can run shell commands on your computer. It will set up
DeepSeek Harness to use your AgentRouter account from scratch. Have your
AgentRouter API token ready to paste when it asks.

---

```text
Set up DeepSeek Harness to use my AgentRouter account on this machine, using
this repo: https://github.com/Itsme23476/agentrouter-dsh-kit

Do it in this order:

1. Clone the repo and read its README.md first so you understand what the proxy
   does (it rewrites the User-Agent so AgentRouter accepts DeepSeek Harness):
       git clone https://github.com/Itsme23476/agentrouter-dsh-kit.git
       cd agentrouter-dsh-kit
2. Check prerequisites: Node 22.19+ (`node -v`). If DeepSeek Harness isn't
   installed, install the global CLI: `npm i -g @deepseek-ai/dsh`.
3. Run `sh scripts/setup.sh` and let ME paste my AgentRouter API key when it
   asks (hidden input). The key must ONLY go into proxy/.key (git-ignored) —
   never commit it, never print it back to me, and don't put it in
   ~/.dsh/settings.yaml.
4. setup.sh runs scripts/configure-dsh.mjs, which fetches my LIVE model list
   from AgentRouter and writes the provider into ~/.dsh/settings.yaml. Do NOT
   hardcode model names — whatever it fetched is correct. Tell me which models
   it found.
5. Start everything with `sh scripts/start.sh` and give me the
   http://127.0.0.1:3080/?token=... URL it prints.
6. Remind me to click Choose workspace, pick a folder, and select a model in the
   composer. Everything is billed per token against my AgentRouter balance.

Note: the proxy rewrites the User-Agent to satisfy AgentRouter's client check —
it's for my own personal use with my own account.
```

---

That's it. Both the proxy and `dsh web` need to stay running while you use it;
re-run `sh scripts/start.sh` after a reboot, and `sh scripts/stop.sh` to stop.

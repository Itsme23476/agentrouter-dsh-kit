// Configure DeepSeek Harness to use AgentRouter (via the local proxy).
//
// Self-updating: it fetches the LIVE model list from AgentRouter (using your
// key + the accepted User-Agent, the same rewrite the proxy does) and writes
// whatever models your account actually exposes. Nothing is hardcoded.
//
// Two modes:
//   node configure-dsh.mjs              -> writes ~/.dsh/settings.yaml, which dsh
//                                          imports into the FIRST profile it boots.
//   node configure-dsh.mjs --profiles   -> writes the provider directly into EVERY
//                                          existing profile's cordis.patch.yml
//                                          (desktop app AND web UI), merging safely
//                                          with any providers already there.
//
// Run the plain mode before first launch, and --profiles after the surfaces
// exist (the desktop app / `dsh web` create their profiles on first launch).
//
// The REAL API key never touches these files — it lives only in proxy/.key, and
// the proxy injects it at runtime. No dependencies except dsh's own bundled
// `yaml` lib (only used by --profiles).

import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const KEY_FILE = join(ROOT, 'proxy', '.key')
const UPSTREAM = process.env.AR_UPSTREAM || 'https://agentrouter.org'
const UA = process.env.AR_UA || 'claude-cli/1.0.0 (external, cli)'
const PROXY_BASE = process.env.PROXY_BASE || 'http://127.0.0.1:8788/v1'
const PROFILES_MODE = process.argv.includes('--profiles')

const DSH_HOME = process.env.DSH_HOME || join(homedir(), '.dsh')
const SETTINGS = join(DSH_HOME, 'settings.yaml')
const CREDS = join(DSH_HOME, '.credentials.yaml')

const read = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : '')

// --- 1) Discover the live model list from AgentRouter -----------------------
const key = read(KEY_FILE).trim()
if (!key) {
  console.error(`No key at ${KEY_FILE}. Run scripts/setup.sh first.`)
  process.exit(1)
}

let models = []
try {
  const res = await fetch(`${UPSTREAM}/v1/models`, {
    headers: { 'authorization': `Bearer ${key}`, 'x-api-key': key, 'user-agent': UA },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const body = await res.json()
  models = (body.data || []).map((m) => m.id).filter(Boolean).sort()
} catch (err) {
  console.error('Could not fetch the model list from AgentRouter:', err.message)
  console.error('Check your key and network, then re-run. Nothing was written.')
  process.exit(1)
}
if (models.length === 0) {
  console.error('AgentRouter returned no models for this account. Nothing was written.')
  console.error('Add/enable models in the AgentRouter console, then re-run.')
  process.exit(1)
}

// Default: prefer a deepseek model (usually the cheapest), else the first.
const defaultModel = models.find((id) => /deepseek/i.test(id)) || models[0]

mkdirSync(DSH_HOME, { recursive: true })

// --- credentials placeholder (both modes; proxy injects the real key) -------
function writeCreds() {
  let creds = read(CREDS)
  if (/AGENTROUTER_API_KEY:/.test(creds)) {
    console.log('.credentials.yaml: AGENTROUTER_API_KEY already present — unchanged.')
  } else if (!creds.trim()) {
    writeFileSync(CREDS, 'version: 1\nrefs:\n  AGENTROUTER_API_KEY: managed-by-proxy\n', 'utf8')
    console.log('.credentials.yaml: created with placeholder credential.')
  } else if (/^refs:/m.test(creds)) {
    creds = creds.replace(/^refs:\s*$/m, 'refs:\n  AGENTROUTER_API_KEY: managed-by-proxy')
    writeFileSync(CREDS, creds, 'utf8')
    console.log('.credentials.yaml: added placeholder credential under refs.')
  } else {
    if (!creds.endsWith('\n')) creds += '\n'
    creds += 'refs:\n  AGENTROUTER_API_KEY: managed-by-proxy\n'
    writeFileSync(CREDS, creds, 'utf8')
    console.log('.credentials.yaml: appended refs with placeholder credential.')
  }
}

const providerObj = {
  displayName: 'AgentRouter',
  apiKeyEnv: 'AGENTROUTER_API_KEY',
  api: 'openai-completions',
  baseURL: PROXY_BASE,
  compat: { supportsDeveloperRole: false, maxTokensField: 'max_tokens' },
  models: models.map((id) => ({ id })),
}

// --- 2a) --profiles: patch every existing profile (desktop app + web UI) ----
if (PROFILES_MODE) {
  const require = createRequire(import.meta.url)
  const yamlPath = join(DSH_HOME, 'profiles', 'node_modules', 'yaml')
  let YAML
  try {
    YAML = require(yamlPath)
  } catch {
    console.error(`Could not load the yaml lib at ${yamlPath}.`)
    console.error('Launch the desktop app and/or `dsh web` once so dsh creates its')
    console.error('profiles, then re-run:  node scripts/configure-dsh.mjs --profiles')
    process.exit(1)
  }
  const profilesDir = join(DSH_HOME, 'profiles')
  let names = []
  try {
    names = readdirSync(profilesDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name !== 'node_modules')
      .map((d) => d.name)
  } catch {}
  if (names.length === 0) {
    console.error(`No profiles under ${profilesDir}. Launch a dsh surface once, then re-run.`)
    process.exit(1)
  }

  let patched = 0
  for (const name of names) {
    const patchFile = join(profilesDir, name, 'cordis.patch.yml')
    if (!existsSync(patchFile)) continue
    let arr
    try {
      arr = YAML.parse(readFileSync(patchFile, 'utf8'))
    } catch (e) {
      console.error(`profile '${name}': could not parse cordis.patch.yml (${e.message}); skipped.`)
      continue
    }
    if (!Array.isArray(arr)) {
      console.error(`profile '${name}': cordis.patch.yml is not a list; skipped.`)
      continue
    }
    // upsert llm-pi-ai > providers.agentrouter (keep any other providers)
    let llm = arr.find((e) => e && e.id === 'llm-pi-ai')
    if (!llm) {
      llm = { id: 'llm-pi-ai', name: '@deepseek-ai/dsh-llm-pi-ai', config: { providers: {} } }
      arr.push(llm)
    }
    llm.config = llm.config || {}
    llm.config.providers = llm.config.providers || {}
    llm.config.providers.agentrouter = providerObj
    // upsert agent-default-model
    let def = arr.find((e) => e && e.id === 'agent-default-model')
    if (!def) {
      def = { id: 'agent-default-model', name: '@deepseek-ai/dsh-agent-default-model', config: {} }
      arr.push(def)
    }
    def.config = def.config || {}
    def.config.provider = 'agentrouter'
    def.config.model = defaultModel
    writeFileSync(patchFile, YAML.stringify(arr), 'utf8')
    console.log(`profile '${name}': AgentRouter provider (${models.length} models) + default ${defaultModel}.`)
    patched++
  }
  writeCreds()
  console.log(`\nPatched ${patched} profile(s). Quit & reopen the desktop app (and restart \`dsh web\`) to reload.`)
  console.log('Your real key stays in proxy/.key only.')
  process.exit(0)
}

// --- 2b) default: write ~/.dsh/settings.yaml (dsh imports on first boot) -----
const modelLines = models.map((id) => `        - id: ${id}`).join('\n')
const PROVIDER_BLOCK = `llm-pi-ai:
  providers:
    agentrouter:
      displayName: AgentRouter
      apiKeyEnv: AGENTROUTER_API_KEY
      api: openai-completions
      baseURL: ${PROXY_BASE}
      compat:
        supportsDeveloperRole: false
        maxTokensField: max_tokens
      models:
${modelLines}
`
const DEFAULT_MODEL_BLOCK = `agent-default-model:
  provider: agentrouter
  model: ${defaultModel}
`

let settings = read(SETTINGS)
if (/^\s{4}agentrouter:/m.test(settings)) {
  console.log('settings.yaml already has an agentrouter provider.')
  console.log('Live models right now:', models.join(', '))
  console.log('To update per-surface, use: node scripts/configure-dsh.mjs --profiles')
} else if (/^llm-pi-ai:/m.test(settings)) {
  console.log('settings.yaml already has an `llm-pi-ai:` block. Add this provider')
  console.log('under llm-pi-ai > providers manually, or use --profiles:\n')
  console.log(PROVIDER_BLOCK.split('\n').slice(1).join('\n'))
} else {
  if (settings.length && !settings.endsWith('\n')) settings += '\n'
  settings += PROVIDER_BLOCK
  writeFileSync(SETTINGS, settings, 'utf8')
  console.log(`settings.yaml: added AgentRouter provider with ${models.length} live model(s): ${models.join(', ')}`)
}

settings = read(SETTINGS)
if (!/^agent-default-model:/m.test(settings)) {
  if (settings.length && !settings.endsWith('\n')) settings += '\n'
  settings += DEFAULT_MODEL_BLOCK
  writeFileSync(SETTINGS, settings, 'utf8')
  console.log(`settings.yaml: default model set to ${defaultModel}. Change it in-app anytime.`)
}

writeCreds()
console.log('\nDeepSeek Harness is configured. Your real key stays in proxy/.key only.')

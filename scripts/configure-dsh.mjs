// Configure DeepSeek Harness to use AgentRouter (via the local proxy).
//
// Self-updating: it fetches the LIVE model list from AgentRouter (using your
// key + the accepted User-Agent, the same rewrite the proxy does) and writes
// whatever models your account actually exposes. Nothing is hardcoded, so this
// never goes stale when AgentRouter changes its lineup.
//
// Writes an `agentrouter` provider into ~/.dsh/settings.yaml and a placeholder
// credential into ~/.dsh/.credentials.yaml. The REAL API key never touches
// these files — it lives only in proxy/.key, and the proxy injects it at runtime.
//
// No dependencies — Node 22+ built-ins only (global fetch). dsh reads
// settings.yaml on boot (0.2.x imports it into the booted profile).

import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const KEY_FILE = join(ROOT, 'proxy', '.key')
const UPSTREAM = process.env.AR_UPSTREAM || 'https://agentrouter.org'
const UA = process.env.AR_UA || 'claude-cli/1.0.0 (external, cli)'
const PROXY_BASE = process.env.PROXY_BASE || 'http://127.0.0.1:8788/v1'

const DSH_HOME = process.env.DSH_HOME || join(homedir(), '.dsh')
const SETTINGS = join(DSH_HOME, 'settings.yaml')
const CREDS = join(DSH_HOME, '.credentials.yaml')

function read(path) {
  return existsSync(path) ? readFileSync(path, 'utf8') : ''
}

// --- 1) Discover the live model list from AgentRouter -----------------------
const key = read(KEY_FILE).trim()
if (!key) {
  console.error(`No key at ${KEY_FILE}. Run scripts/setup.sh first.`)
  process.exit(1)
}

let models = []
try {
  const res = await fetch(`${UPSTREAM}/v1/models`, {
    headers: {
      'authorization': `Bearer ${key}`,
      'x-api-key': key,
      'user-agent': UA,
    },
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

mkdirSync(DSH_HOME, { recursive: true })

// --- 2) settings.yaml -------------------------------------------------------
let settings = read(SETTINGS)
if (/^\s{4}agentrouter:/m.test(settings)) {
  console.log('settings.yaml already has an agentrouter provider.')
  console.log('This script does not rewrite YAML in place (to avoid corrupting other')
  console.log('providers). Update the models list manually, or use the app:')
  console.log('  Settings -> Models -> AgentRouter -> Fetch available models.')
  console.log('\nLive models right now:', models.join(', '))
} else if (/^llm-pi-ai:/m.test(settings)) {
  console.log('settings.yaml already has an `llm-pi-ai:` block. Add this provider')
  console.log('under llm-pi-ai > providers manually:\n')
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

// --- 3) .credentials.yaml (placeholder only; proxy injects the real key) ----
let creds = read(CREDS)
if (/AGENTROUTER_API_KEY:/.test(creds)) {
  console.log('.credentials.yaml: AGENTROUTER_API_KEY already present — leaving it unchanged.')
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

console.log('\nDeepSeek Harness is configured. Your real key stays in proxy/.key only.')

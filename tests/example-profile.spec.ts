/** The example machine configuration and the documented model interface, read with the entry-list dialect DSH reads profile patches with. */
import { expect, it } from 'vitest'
import { applyPatch, parsePatch, readRepo, type ProfileProvider, type ProfileRow } from './fixtures/profile-patch.ts'

/** The rows the profile's earlier layers already hold, so a by-id patch finds each one. */
const seeded: ProfileRow[] = [{ id: 'webserver', name: 'webserver' }, { id: 'dsh-superagent', name: 'dsh-superagent' },
  { id: 'llm-pi-ai', name: '@deepseek-ai/dsh-llm-pi-ai' }, { id: 'agent-default-model', name: '@deepseek-ai/dsh-agent-default-model' },
  { id: 'dsh-superagent-feishu', name: 'dsh-superagent/feishu-watch', disabled: true }]
/** The comments that wrap the example's optional model interface, so the spec parses exactly the rows a person uncomments. */
const OPEN = '# --- optional external model interface', CLOSE = '# --- end optional external model interface ---'

/** The `yaml` fenced snippet under a `## <heading>` section of a document. */
function fenced(document: string, heading: string): string {
  const lines = document.split('\n')
  const start = lines.indexOf(`## ${heading}`)
  expect(start, `the document has a ${heading} section`).toBeGreaterThanOrEqual(0)
  const end = lines.findIndex((line, index) => index > start && line.startsWith('## '))
  const section = lines.slice(start, end < 0 ? undefined : end)
  const fence = section.findIndex(line => line.trim() === '```yaml')
  expect(fence, `the ${heading} section carries a yaml snippet`).toBeGreaterThanOrEqual(0)
  const close = section.findIndex((line, index) => index > fence && line.trim() === '```')
  return `${section.slice(fence + 1, close).join('\n')}\n`
}
/** The example's marked, commented rows, uncommented: what a person copying the file would enable. */
function uncommented(example: string): string {
  const lines = example.split('\n')
  const start = lines.findIndex(line => line.startsWith(OPEN))
  const end = lines.findIndex((line, index) => index > start && line.startsWith(CLOSE))
  expect(start, 'the example marks its optional model interface').toBeGreaterThanOrEqual(0)
  expect(end, 'the example closes its optional model interface').toBeGreaterThan(start)
  return `${lines.slice(start + 1, end).map(line => line.replace(/^# ?/, '')).join('\n')}\n`
}
/** The rows a model interface patch adds, as both the example and the document must yield them. */
const rowsOf = (rows: readonly ProfileRow[]) => {
  const providers = (rows.find(row => row.id === 'llm-pi-ai')?.config as { providers: Record<string, ProfileProvider> }).providers
  return {
    moark: providers.moark,
    google: providers.google,
    defaultModel: rows.find(row => row.id === 'agent-default-model')?.config,
    name: rows.find(row => row.id === 'llm-pi-ai')?.name,
  }
}

it('keeps the model interface optional: the example routes no Session to a third party until a person uncomments it', async () => {
  const { rows, warnings } = await applyPatch(seeded, await parsePatch(readRepo('examples', 'profile.cordis.patch.yml')))
  expect(warnings).toEqual([])
  expect(rows.map(row => row.id)).toEqual(['webserver', 'dsh-superagent', 'llm-pi-ai', 'agent-default-model', 'dsh-superagent-feishu'])
  // A by-id patch keeps the base row's package name, and Feishu stays disabled until a bot CLI is configured.
  expect(rows.find(row => row.id === 'dsh-superagent-feishu')?.disabled).toBe(true)
  expect((rows.find(row => row.id === 'dsh-superagent')?.config as { stateDir: string }).stateDir).toContain('<absolute path')
  // Nothing enabled adds a provider route or moves the default model, so no Session content leaves the deployment.
  expect(rows.find(row => row.id === 'llm-pi-ai')?.config).toBeUndefined()
  expect(rows.find(row => row.id === 'agent-default-model')?.config).toBeUndefined()
})

it('parses the example\'s commented route and keeps it exactly the route the model access section documents', async () => {
  const example = await applyPatch(seeded, await parsePatch(uncommented(readRepo('examples', 'profile.cordis.patch.yml'))))
  expect(example.warnings).toEqual([])
  const documented = await applyPatch(seeded, await parsePatch(fenced(readRepo('docs', '006-deployment.md'), 'Model access')))
  expect(documented.warnings).toEqual([])
  // Both copies apply by id and name the same routes and default model, so neither can drift from the other silently.
  expect(rowsOf(example.rows)).toEqual(rowsOf(documented.rows))
  expect(rowsOf(example.rows)).toEqual({
    moark: { displayName: 'MoArk', apiKeyEnv: 'MOARK_API_KEY', api: 'openai-completions', baseURL: 'https://api.moark.com/v1',
      models: [{ id: 'deepseek-v4.1-flash', name: 'DeepSeek-V4.1-Flash' }] },
    // Google is a catalog route, so it declares only the display name and credential; the installed catalog supplies
    // the protocol, endpoint and model list.
    google: { displayName: 'Google Gemini', apiKeyEnv: 'GEMINI_API_KEY' },
    defaultModel: { provider: 'moark', model: 'deepseek-v4.1-flash' },
    name: '@deepseek-ai/dsh-llm-pi-ai',
  })
})

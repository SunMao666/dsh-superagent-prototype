/** The example machine configuration, read with the entry-list dialect DSH reads profile patches with: it injects the bundle rows, patches the base rows by id without a warning, and completes the Gitee AI route. */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { expect, it } from 'vitest'

interface Row { id?: string; name?: string; disabled?: unknown; config?: Record<string, unknown> & { providers?: Record<string, Provider> } }
interface Provider { displayName?: string; apiKeyEnv?: string; api?: string; baseURL?: string; models?: { id?: string; name?: string }[] }
/** The rows the profile's other layers already hold, so a by-id patch finds each one. */
const seeded: Row[] = [{ id: 'webserver', name: 'webserver' }, { id: 'dsh-superagent', name: 'dsh-superagent' },
  { id: 'llm-pi-ai', name: '@deepseek-ai/dsh-llm-pi-ai' }, { id: 'agent-default-model', name: '@deepseek-ai/dsh-agent-default-model' },
  { id: 'dsh-superagent-feishu', name: 'dsh-superagent/feishu-watch', disabled: true }]

/** The example profile patch as DSH reads it: Cordis's include plugin parses `!!js` scalars and applies the inserts to the row list. */
async function example(): Promise<Row[]> {
  const cordis = createRequire(createRequire(import.meta.url).resolve('@deepseek-ai/cordis/package.json'))
  const include = cordis.resolve('@deepseek-ai/cordis-plugin-include')
  const { entryListSchema, applyEntryPatches } = await import(include) as {
    entryListSchema: unknown; applyEntryPatches(data: Row[], patches: unknown[], warn: (message: string) => void): Row[] }
  const yaml = await import(createRequire(include).resolve('js-yaml')) as { load(text: string, options: { schema: unknown }): unknown }
  const patches = yaml.load(readFileSync(join(import.meta.dirname, '..', 'examples', 'profile.cordis.patch.yml'), 'utf8'), { schema: entryListSchema }) as unknown[]
  const warnings: string[] = []
  const rows = applyEntryPatches(structuredClone(seeded), patches, message => { warnings.push(message) })
  expect(warnings).toEqual([])
  return rows
}

it('patches every row the example names and leaves every placeholder to fill', async () => {
  const rows = await example()
  expect(rows.map(row => row.id)).toEqual(['webserver', 'dsh-superagent', 'llm-pi-ai', 'agent-default-model', 'dsh-superagent-feishu'])
  const stateDir = (rows.find(row => row.id === 'dsh-superagent')?.config as { stateDir: string }).stateDir
  expect(stateDir).toContain('<absolute path')
  // A by-id patch keeps the base row's package name, and Feishu stays disabled until a bot CLI is configured.
  expect(rows.find(row => row.id === 'llm-pi-ai')?.name).toBe('@deepseek-ai/dsh-llm-pi-ai')
  expect(rows.find(row => row.id === 'dsh-superagent-feishu')?.disabled).toBe(true)
})

it('declares the Gitee AI route the model access section documents, and makes it the profile default', async () => {
  const rows = await example()
  const provider = (rows.find(row => row.id === 'llm-pi-ai')?.config as { providers: Record<string, Provider> }).providers['gitee-ai']
  expect(provider).toMatchObject({ displayName: 'Gitee AI', apiKeyEnv: 'GITEE_AI_API_KEY', api: 'openai-completions', baseURL: 'https://ai.gitee.com/v1' })
  expect(provider?.models).toEqual([{ id: 'deepseek-v4.1-flash', name: 'DeepSeek-V4.1-Flash' }])
  expect(rows.find(row => row.id === 'agent-default-model')?.config).toEqual({ provider: 'gitee-ai', model: 'deepseek-v4.1-flash' })
})

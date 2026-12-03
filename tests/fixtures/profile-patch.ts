/** The entry-list dialect DSH reads profile and bundle patches with, shared by the specs that exercise those files. */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

/** One provider route as `llm-pi-ai` stores it; only the fields the specs read are typed. */
export interface ProfileProvider { displayName?: string; apiKeyEnv?: string; api?: string; baseURL?: string; models?: { id?: string; name?: string }[] }
/** One entry as the include plugin hands it back; only the fields the specs read are typed. */
export interface ProfileRow {
  id?: string
  name?: string
  disabled?: unknown
  config?: (Record<string, unknown> & { providers?: Record<string, ProfileProvider>; plugins?: ProfileRow[] }) | ProfileRow[]
}
/** A patch document's parsed entries, before they are applied to an entry list. */
export type ProfilePatches = unknown[]

/** The repository root from this fixture's location, so a spec reads the same files wherever it lives. */
export const REPO_ROOT = join(import.meta.dirname, '..', '..')
/** Read a repository file as text. */
export const readRepo = (...parts: string[]): string => readFileSync(join(REPO_ROOT, ...parts), 'utf8')

let dialect: Promise<{ parse(text: string): ProfilePatches; apply(rows: readonly ProfileRow[], patches: ProfilePatches): { rows: ProfileRow[]; warnings: string[] } }> | undefined

/** Load the modules exactly as DSH's include plugin uses them: its `!!js` schema, then js-yaml, then `applyEntryPatches`. */
async function loaded() {
  dialect ??= (async () => {
    const cordis = createRequire(createRequire(import.meta.url).resolve('@deepseek-ai/cordis/package.json'))
    const include = cordis.resolve('@deepseek-ai/cordis-plugin-include')
    const { entryListSchema, applyEntryPatches } = await import(include) as {
      entryListSchema: unknown; applyEntryPatches(data: ProfileRow[], patches: ProfilePatches, warn: (message: string) => void): ProfileRow[] }
    const yaml = await import(createRequire(include).resolve('js-yaml')) as { load(text: string, options: { schema: unknown }): unknown }
    return {
      parse: (text: string) => yaml.load(text, { schema: entryListSchema }) as ProfilePatches,
      /** Apply patches to a copy of `rows` and collect the loader's warnings, which name a patch whose row the list does not hold. */
      apply: (rows: readonly ProfileRow[], patches: ProfilePatches) => {
        const warnings: string[] = []
        const applied = applyEntryPatches(structuredClone(rows) as ProfileRow[], patches, message => { warnings.push(message) })
        return { rows: applied, warnings }
      },
    }
  })()
  return dialect
}

/** Parse a patch document as DSH reads it. */
export async function parsePatch(text: string): Promise<ProfilePatches> {
  return (await loaded()).parse(text)
}

/** Apply parsed patches to an entry list as DSH reads them. */
export async function applyPatch(rows: readonly ProfileRow[], patches: ProfilePatches): Promise<{ rows: ProfileRow[]; warnings: string[] }> {
  return (await loaded()).apply(rows, patches)
}

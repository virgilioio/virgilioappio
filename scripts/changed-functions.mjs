// Which Supabase Edge Functions a change touches (2026-12-18).
//
// Used by .github/workflows/deploy-functions.yml: on a push to main it names
// the functions to redeploy, so a shared file's change reaches every function
// that bundles it, and a function nobody touched stays as it is.
//
//   node scripts/changed-functions.mjs <base-sha> <head-sha>   from a diff
//   node scripts/changed-functions.mjs --list "a, b"           names typed in
//   node scripts/changed-functions.mjs --list all              every function
//
// Rules: a file under supabase/functions/<name>/ names that function; a file
// under supabase/functions/_shared/ (tests aside) names every function whose
// imports reach it, directly or through other shared files; supabase/functions/
// deno.json names them all; a change to supabase/config.toml names the
// functions whose [functions.<name>] block changed. A function is a folder with
// an index.ts. Prints one name per line, sorted, nothing else.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const FUNCTIONS = path.join(ROOT, 'supabase', 'functions')
const SHARED = path.join(FUNCTIONS, '_shared')

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' })
}

/** Every deployable function: a folder under supabase/functions with an index.ts. */
export function allFunctions() {
  return readdirSync(FUNCTIONS)
    .filter((d) => d !== '_shared' && !d.startsWith('.') && !d.startsWith('_'))
    .filter((d) => statSync(path.join(FUNCTIONS, d)).isDirectory() && existsSync(path.join(FUNCTIONS, d, 'index.ts')))
    .sort()
}

function tsFilesUnder(dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === '__tests__') continue
      out.push(...tsFilesUnder(p))
    } else if (/\.(ts|tsx|js|mjs|json)$/.test(entry.name)) out.push(p)
  }
  return out
}

const IMPORT_RE = /(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g

/** The relative files each file imports (absolute paths), for every file in the functions tree. */
function importGraph() {
  const graph = new Map()
  for (const file of tsFilesUnder(FUNCTIONS)) {
    if (!/\.(ts|tsx|js|mjs)$/.test(file)) continue
    const text = readFileSync(file, 'utf8')
    const deps = new Set()
    for (const m of text.matchAll(IMPORT_RE)) {
      let target = path.resolve(path.dirname(file), m[1])
      if (!existsSync(target) && existsSync(target + '.ts')) target = target + '.ts'
      if (existsSync(target) && statSync(target).isDirectory()) {
        const idx = ['mod.ts', 'index.ts'].map((n) => path.join(target, n)).find((p) => existsSync(p))
        if (idx) target = idx
      }
      deps.add(target)
    }
    graph.set(file, deps)
  }
  return graph
}

/** Every file a function's bundle reaches, from its index.ts. */
function reach(graph, start) {
  const seen = new Set()
  const stack = [start]
  while (stack.length) {
    const f = stack.pop()
    if (seen.has(f)) continue
    seen.add(f)
    for (const d of graph.get(f) ?? []) stack.push(d)
  }
  return seen
}

/** The [functions.<name>] blocks of a config.toml, name -> block text. */
export function functionBlocks(toml) {
  const blocks = new Map()
  let name = null
  const lines = []
  const flush = () => {
    if (name) blocks.set(name, lines.join('\n').trim())
    lines.length = 0
  }
  for (const line of toml.split('\n')) {
    const m = line.match(/^\s*\[functions\.([A-Za-z0-9_-]+)\]\s*$/)
    if (m) {
      flush()
      name = m[1]
      continue
    }
    if (/^\s*\[/.test(line)) {
      flush()
      name = null
      continue
    }
    if (name) lines.push(line)
  }
  flush()
  return blocks
}

function configChanges(base, head) {
  const read = (sha) => {
    try {
      return git('show', `${sha}:supabase/config.toml`)
    } catch {
      return ''
    }
  }
  const before = functionBlocks(read(base))
  const after = functionBlocks(read(head))
  const out = new Set()
  for (const [name, block] of after) if (before.get(name) !== block) out.add(name)
  return out
}

/** The functions a list of changed repo paths names (config.toml handled by the caller). */
export function functionsFor(changed, graph, functions) {
  const out = new Set()
  const sharedChanged = []
  for (const rel of changed) {
    const abs = path.join(ROOT, rel)
    if (rel === 'supabase/functions/deno.json') return new Set(functions)
    if (!rel.startsWith('supabase/functions/')) continue
    const parts = rel.split('/')
    const dir = parts[2]
    if (dir === '_shared') {
      if (parts[3] === '__tests__') continue
      sharedChanged.push(abs)
    } else if (functions.includes(dir)) out.add(dir)
  }
  if (sharedChanged.length) {
    for (const fn of functions) {
      const files = reach(graph, path.join(FUNCTIONS, fn, 'index.ts'))
      if (sharedChanged.some((s) => files.has(s))) out.add(fn)
    }
  }
  return out
}

function main(argv) {
  const functions = allFunctions()
  let names
  if (argv[0] === '--list') {
    const asked = (argv[1] ?? '').split(/[\s,]+/).filter(Boolean)
    if (asked.includes('all')) names = new Set(functions)
    else {
      names = new Set()
      for (const a of asked) {
        if (!functions.includes(a)) throw new Error(`No such function: ${a}`)
        names.add(a)
      }
    }
  } else {
    const [base, head] = argv
    if (!base || !head) throw new Error('Usage: changed-functions.mjs <base> <head> | --list <names|all>')
    const changed = git('diff', '--name-only', base, head).split('\n').filter(Boolean)
    names = functionsFor(changed, importGraph(), functions)
    if (changed.includes('supabase/config.toml')) for (const n of configChanges(base, head)) if (functions.includes(n)) names.add(n)
  }
  for (const n of [...names].sort()) console.log(n)
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  main(process.argv.slice(2))
}

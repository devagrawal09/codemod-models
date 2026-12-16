import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const sides = ['next', 'checkout', 'isolated']
const seen = new Map()
const normalize = url => url
  .replace(/(\/groups\/)(?!create(?:\/|$))[^/]+/, '$1:group')
  .replace(/(\/expenses\/)(?!create(?:\/|$))[^/]+/, '$1:expense')
  .replace(/(\/search\/)[^/]+/, '$1:chat')
for (const side of sides) {
  for (const line of readFileSync(join(process.argv[2], `${side}.jsonl`), 'utf8').trim().split('\n')) {
    const row = JSON.parse(line)
    if (!row.js) continue
    for (const visit of row.hydration ?? []) {
      const page = normalize(visit.url)
      if (!seen.has(page)) seen.set(page, {})
      const results = seen.get(page)
      results[side] ??= { visits: 0, uncaught: new Set(), boundaries: new Set(), console: new Set() }
      const data = results[side]
      data.visits++
      visit.uncaught.forEach(error => data.uncaught.add(error.split('\n')[0]))
      visit.boundaries.forEach(error => data.boundaries.add(error))
      visit.console.forEach(error => data.console.add(error.split('\n')[0]))
    }
  }
}
console.log('| Page | Next | Start checkout | Start isolated |')
console.log('|---|---|---|---|')
for (const [path, results] of [...seen].sort()) {
  console.log(`| ${path} | ${sides.map(side => {
    const data = results[side]
    if (!data) return 'not reached'
    const issues = [
      data.uncaught.size && `${data.uncaught.size} uncaught`,
      data.boundaries.size && `${data.boundaries.size} error boundary`,
      data.console.size && `${data.console.size} console error`,
    ].filter(Boolean)
    return issues.length ? issues.join(', ') : 'clean'
  }).join(' | ')} |`)
}

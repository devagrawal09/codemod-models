import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const sides = ['next', 'checkout', 'isolated']
const rows = new Map()
for (const side of sides) {
  for (const line of readFileSync(join(process.argv[2], `${side}.jsonl`), 'utf8').trim().split('\n')) {
    const row = JSON.parse(line)
    const key = `${row.flow} / JS ${row.js ? 'on' : 'off'}`
    if (!rows.has(key)) rows.set(key, {})
    rows.get(key)[side] = row
  }
}
console.log('| Flow | Next | Start checkout | Start isolated |')
console.log('|---|---|---|---|')
const count = { same: 0, different: 0, broken: 0, notRun: 0 }
const status = row => row ? row.result : 'no result'
for (const [key, runs] of rows) {
  const values = sides.map(side => status(runs[side]))
  console.log(`| ${key} | ${values.join(' | ')} |`)
  if (values.every(v => v === 'not run')) count.notRun++
  else if (values[0] === 'works' && values.slice(1).some(v => v !== 'works')) count.broken++
  else if (values.every(v => v === values[0])) count.same++
  else count.different++
}
console.log(JSON.stringify(count))
if (process.env.BATTLE_REQUIRE_PARITY === '1' && (count.broken || count.different)) process.exitCode = 1

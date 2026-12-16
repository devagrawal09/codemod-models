import { readFile } from 'node:fs/promises';

const [app, label = 'write-paths'] = process.argv.slice(2);
if (!['workout-cool', 'nodejs-org'].includes(app)) throw new Error('Pass workout-cool or nodejs-org');
const start = `_battle/logs/${app}-${label}`;
const layouts = [
  ['Next', `_battle/logs/${app}-next-standalone-checkout`],
  ['Start checkout', `${start}-in-checkout`],
  ['Start same path', `${start}-output-only-same-path`],
  ['Start relocated', `${start}-output-only`],
];
const rows = new Map();
for (const [index, [, prefix]] of layouts.entries()) {
  const data = await readFile(`${prefix}.jsonl.write.jsonl`, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '';
  });
  for (const line of data.trim().split('\n').filter(Boolean)) {
    const { name, javascript, result } = JSON.parse(line);
    const flow = `${name} | ${javascript === undefined ? '—' : javascript ? 'on' : 'off'}`;
    if (!rows.has(flow)) rows.set(flow, Array(layouts.length).fill('no result'));
    rows.get(flow)[index] = result;
  }
}
console.log(`| Flow | JS | ${layouts.map(([name]) => name).join(' | ')} |`);
console.log(`|${'---|'.repeat(layouts.length + 2)}`);
for (const [name, outcomes] of rows) console.log(`| ${name} | ${outcomes.join(' | ')} |`);

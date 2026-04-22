/**
 * run-all.js — runs all test suites in sequence
 * Run: node run-all.js
 */

const { spawnSync } = require('child_process');
const path = require('path');

const SUITES = [
  'tests/02-team-members.js',
  'tests/03-speakers.js',
  'tests/04-events.js',
];

const SEP = '='.repeat(52);
console.log('\n' + SEP);
console.log('  ICT Meetup API -- Full E2E Run');
console.log(SEP);

const results = [];
for (const suite of SUITES) {
  console.log(`\n>> ${path.basename(suite, '.js')}`);
  console.log('-'.repeat(52));
  const r = spawnSync('node', [suite], { cwd: __dirname, stdio: 'inherit' });
  results.push({ label: path.basename(suite, '.js'), code: r.status ?? 1 });
}

console.log('\n' + SEP);
console.log('  Summary');
console.log(SEP);
let anyFailed = false;
for (const r of results) {
  if (r.code !== 0) anyFailed = true;
  console.log(`  ${r.code === 0 ? 'PASS' : 'FAIL'}  ${r.label}`);
}
console.log(SEP + '\n');
process.exit(anyFailed ? 1 : 0);
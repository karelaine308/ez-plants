#!/usr/bin/env node
// Resolves the conflicts two plant branches always cause when merged: each plant adds its own
// line to the same shared lists (README table, registrations, public-api tests, budget file,
// organ-LOD list). For those, the right answer is "keep both sides". Run it in the middle of a
//   git merge --no-commit --no-ff <other-plant-branch>
// that stopped on conflicts. It then:
//   - keeps both sides of every conflict block in every conflicted file;
//   - rebuilds scripts/source-registry.json as the union of both sides' hosts (a text merge of
//     JSON breaks it), with the later "updated" date;
//   - prints what it could not settle by itself.
// It does NOT fix the organ-kind total in test/organ-lod-composition.test.js (git merges that
// number without a conflict even when it is wrong with both plants): run `npm test` and set the
// number the failing assertion reports.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const sh = (c) => execSync(c, { encoding: 'utf8' });
const conflicted = sh('git diff --name-only --diff-filter=U').split('\n').filter(Boolean);
if (!conflicted.length) { console.log('no conflicted files; nothing to do'); process.exit(0); }

const block = /<<<<<<< [^\n]*\n([\s\S]*?)=======\n([\s\S]*?)>>>>>>> [^\n]*\n/g;
for (const f of conflicted) {
  if (f === 'scripts/source-registry.json') {
    const ours = JSON.parse(sh('git show :2:scripts/source-registry.json'));
    const theirs = JSON.parse(sh('git show :3:scripts/source-registry.json'));
    const seen = new Set(ours.hosts.map((h) => h.host));
    for (const h of theirs.hosts) if (!seen.has(h.host)) ours.hosts.push(h);
    ours.updated = [ours.updated, theirs.updated].sort().pop();
    writeFileSync(f, JSON.stringify(ours, null, 2) + '\n');
    console.log(`${f}: hosts unioned (${ours.hosts.length})`);
    continue;
  }
  const text = readFileSync(f, 'utf8');
  const out = text.replace(block, (_, a, b) => a + b);
  writeFileSync(f, out);
  console.log(`${f}: kept both sides of ${(text.match(/<<<<<<< /g) ?? []).length} conflict(s)`);
}
console.log('\nNext: git add the resolved files, run `npm test` (fix the organ-kind total in');
console.log('test/organ-lod-composition.test.js to the number it reports), then run the gate for each plant and commit.');

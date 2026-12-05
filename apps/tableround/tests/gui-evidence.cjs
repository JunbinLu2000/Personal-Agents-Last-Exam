'use strict';

// Shared by the GUI evidence scripts (browser.cjs, layout.cjs): which files and commit the pages come from, and the
// seeds the runs load through Infra.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');

const appRoot = path.resolve(__dirname, '..');
const repo = path.resolve(appRoot, '../..');
const runtime = process.env.PALE_RUNTIME_ROOT || path.join(repo, 'runtime');
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

// Package digest over every file except evidence/: identifies exactly which pages were exercised.
function packageDigest() {
  const files = [];
  const walk = rel => {
    for (const entry of fs.readdirSync(path.join(appRoot, rel), {withFileTypes: true})) {
      const next = rel ? rel + '/' + entry.name : entry.name;
      if (next === 'evidence' || next === 'node_modules') continue;
      if (entry.isDirectory()) walk(next); else files.push(next);
    }
  };
  walk('');
  files.sort();
  const hash = crypto.createHash('sha256');
  for (const file of files) hash.update(file + '\0' + sha(path.join(appRoot, file)) + '\n');
  return {files: files.length, sha256: hash.digest('hex')};
}

// Which commit the pages come from, by read-only git. Without git, TABLEROUND_BASELINE declares the baseline.
function revision() {
  const git = (cwd, ...args) => execFileSync('git', ['--no-optional-locks', ...args], {cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']});
  try {
    const top = path.resolve(git(appRoot, 'rev-parse', '--show-toplevel').trim());
    const head = git(top, 'rev-parse', 'HEAD').trim();
    const rel = p => path.relative(top, path.resolve(p)).split(path.sep).join('/');
    if (!git(top, 'ls-files', '--', rel(appRoot) + '/app.json').trim()) throw new Error('package not tracked here');
    const checked = [rel(appRoot), ':(exclude)' + rel(appRoot) + '/evidence'];
    if (!rel(runtime).startsWith('..')) checked.push(rel(runtime));
    const changed = git(top, 'status', '--porcelain', '--untracked-files=all', '--', ...checked).split('\n').filter(Boolean).map(line => line.slice(3));
    return changed.length ? {state: 'uncommitted', commit: null, parent: head, changed} : {state: 'committed', commit: head};
  } catch {
    return {state: 'no-git', commit: null, baseline: process.env.TABLEROUND_BASELINE || null,
      note: 'Archive export without git. The baseline is declared by TABLEROUND_BASELINE; the package digest identifies the exact files.'};
  }
}

function scenarioSeed(id) {
  const file = path.join(appRoot, 'fixtures/scenarios', id + '.json');
  const f = JSON.parse(fs.readFileSync(file, 'utf8'));
  return {label: 'fixtures/scenarios/' + id + '.json', sha256: sha(file), data: f.data, binding: f.binding, virtual_now: f.virtual_now};
}

// The four half-year partitions of the synthetic two-year history (fixtures/history) loaded as one seed, so lists
// and pagination are exercised against the whole delivered history.
function historySeed() {
  const ids = ['2025h1', '2025h2', '2026h1', '2026h2'];
  const parts = ids.map(id => JSON.parse(fs.readFileSync(path.join(appRoot, 'fixtures/history/partitions', id + '.json'), 'utf8')));
  const last = parts[parts.length - 1];
  return {label: 'fixtures/history/partitions/{' + ids.join(',') + '}.json (editions concatenated)',
    sha256: ids.map(id => sha(path.join(appRoot, 'fixtures/history/partitions', id + '.json'))).join(','),
    data: {...last.data, editions: parts.flatMap(p => p.data.editions)}, binding: last.binding, virtual_now: last.as_of};
}

module.exports = {appRoot, repo, runtime, sha, packageDigest, revision, scenarioSeed, historySeed};

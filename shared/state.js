require('dotenv').config();
const fs   = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'state.json');

function load() {
  if (!fs.existsSync(FILE)) return {};
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (_) { return {}; }
}

function save(patch) {
  const current = load();
  fs.writeFileSync(FILE, JSON.stringify({ ...current, ...patch }, null, 2));
}

function require_state() {
  const s = load();
  const missing = [];
  if (!s.token)              missing.push('token');
  if (!s.activeVersionId)    missing.push('activeVersionId');
  if (!s.draftVersionId)     missing.push('draftVersionId');
  if (!s.archivedVersionId)  missing.push('archivedVersionId');
  if (missing.length) {
    console.error('\nERROR: state.json missing:', missing.join(', '));
    console.error('Run setup first:  node tests/01-setup.js\n');
    process.exit(1);
  }
  return s;
}

module.exports = { load, save, require_state };
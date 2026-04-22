/**
 * tests/01-setup.js
 * Run ONCE. Seeds DB, logs in, creates 3 flagship versions, saves state.json.
 * All other test files auto-refresh the token — no need to run this again.
 *
 * Usage:  node tests/01-setup.js
 */

const fetch    = (...a) => import('node-fetch').then(({ default: f }) => f(...a));
const fs       = require('fs');
const path     = require('path');
const { makeForm }    = require('../shared/client');
const { save }        = require('../shared/state');
const Runner          = require('../shared/runner');

const BASE_URL    = process.env.BASE_URL;
const CREDENTIALS = { email: process.env.API_EMAIL, password: process.env.API_PASSWORD };
const runner     = new Runner('01 -- Setup');

async function postJson(endpoint, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Cookie'] = `access_token=${token}`;
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method: 'POST', headers, body: JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch (_) {}
  return { status: res.status, json, headers: res.headers };
}

async function createVersion(token, { label, status, versionNumber, isCurrent }) {
  const start = new Date(new Date().getFullYear() + 1, 0, 1).toISOString().split('T')[0];
  const end   = new Date(new Date().getFullYear() + 1, 11, 31).toISOString().split('T')[0];
  const form  = makeForm({
    version_name: `Saugat ${label} Version`,
    slug:         `test-${status}-${Date.now()}`,
    version_number: versionNumber,
    start_date:   start,
    end_date:     end,
    status,
    tagline:      `Automated test (${status})`,
    is_current:   isCurrent,
    logo:         'FILE',
  });
  const headers = { ...form.getHeaders(), Cookie: `access_token=${token}` };
  const res = await fetch(`${BASE_URL}/api/flagship-event/versions`, {
    method: 'POST', headers, body: form,
  });
  let json = null;
  try { json = await res.json(); } catch (_) {}
  const id = json?.id || json?.data?.id;
  runner.assert(`Create ${status} version`, res.status >= 200 && res.status < 300 && !!id,
    `status=${res.status} ${JSON.stringify(json)}`);
  return id || null;
}

async function run() {
  console.log('\n====================================================');
  console.log('  ICT Meetup API -- Setup (run once)');
  console.log('====================================================\n');

  // 1. Seed
  console.log('[ 1/4 ] Seeding...');
  const seed = await postJson('/api/seeds/init', CREDENTIALS);
  runner.assert('Seed users', seed.status >= 200 && seed.status < 300,
    `status=${seed.status}`);

  // 2. Login
  console.log('[ 2/4 ] Logging in...');
  const login = await postJson('/api/auth/login', CREDENTIALS);
  runner.assert('Login returns 200', login.status === 200, `status=${login.status}`);
  const cookie = login.headers.get('set-cookie') || '';
  const match  = cookie.match(/access_token=([^;]+)/);
  const token  = match ? match[1] : null;
  runner.assert('Token received', !!token);
  if (!token) { runner.exit(); return; }

  // 3. Create 3 versions
  console.log('[ 3/4 ] Creating 3 flagship versions...');
  const activeVersionId   = await createVersion(token, { label: 'Active',   status: 'active',   versionNumber: 1, isCurrent: true  });
  const draftVersionId    = await createVersion(token, { label: 'Draft',    status: 'draft',    versionNumber: 2, isCurrent: false });
  const archivedVersionId = await createVersion(token, { label: 'Archived', status: 'archived', versionNumber: 3, isCurrent: false });

  if (!activeVersionId || !draftVersionId || !archivedVersionId) {
    console.log('\nERROR: One or more versions failed. Check output above.');
    process.exit(1);
  }

  // 4. Save state
  console.log('[ 4/4 ] Saving state.json...');
  save({ token, credentials: CREDENTIALS, activeVersionId, draftVersionId, archivedVersionId });

  console.log('\n  Saved to state.json:');
  console.log(`    activeVersionId   = ${activeVersionId}`);
  console.log(`    draftVersionId    = ${draftVersionId}`);
  console.log(`    archivedVersionId = ${archivedVersionId}`);
  console.log('\n  Now run any test file:');
  console.log('    node tests/02-team-members.js');
  console.log('    node tests/03-speakers.js');
  console.log('    node tests/04-events.js');
  console.log('    node run-all.js\n');

  runner.exit();
}

run().catch(err => { console.error(err); process.exit(1); });
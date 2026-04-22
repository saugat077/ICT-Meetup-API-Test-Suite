require('dotenv').config();
const fetch    = (...a) => import('node-fetch').then(({ default: f }) => f(...a));
const FormData = require('form-data');
const fs       = require('fs');
const path     = require('path');
const state    = require('./state');

const BASE_URL = process.env.BASE_URL;
const IMAGE_PATH = path.join(__dirname, '..', 'test_image.jpg');

async function request(method, endpoint, { body, form, auth = true, _retry = false } = {}) {
  const s       = state.load();
  const headers = {};
  if (auth && s.token) headers['Cookie'] = `access_token=${s.token}`;

  let fetchBody;
  if (form) {
    fetchBody = form;
    Object.assign(headers, form.getHeaders());
  } else if (body) {
    headers['Content-Type'] = 'application/json';
    fetchBody = JSON.stringify(body);
  }

  const res = await fetch(`${BASE_URL}${endpoint}`, { method, headers, body: fetchBody });

  if (res.status === 401 && auth && !_retry) {
    const ok = await reLogin();
    if (ok) return request(method, endpoint, { body, form, auth, _retry: true });
  }

  let json = null;
  if ((res.headers.get('content-type') || '').includes('application/json')) {
    try { json = await res.json(); } catch (_) {}
  } else { await res.text(); }

  return { status: res.status, json, headers: res.headers };
}

async function reLogin() {
  const s = state.load();
  if (!s.credentials) {
    console.warn('\n  WARNING: token expired — no credentials in state.json. Run setup.\n');
    return false;
  }
  console.log('\n  >> Token expired, re-logging in...');
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(s.credentials),
  });
  if (res.status !== 200) return false;
  const cookie = res.headers.get('set-cookie') || '';
  const match  = cookie.match(/access_token=([^;]+)/);
  if (!match) return false;
  state.save({ token: match[1] });
  console.log('  >> Token refreshed.\n');
  return true;
}

function makeForm(fields) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    if (v === 'FILE') {
      fd.append(k, fs.createReadStream(IMAGE_PATH), { filename: 'test.jpg', contentType: 'image/jpeg' });
    } else {
      fd.append(k, String(v));
    }
  }
  return fd;
}

module.exports = { request, makeForm };
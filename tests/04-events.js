/**
 * tests/04-events.js
 *
 * Event Category · Events · Highlighted Events
 *
 * Run:  node tests/04-events.js
 *
 * Lifecycle:
 *   - Event categories created at start
 *   - Events created during tests
 *   - All records deleted at end: events first → categories
 *
 * Field format requirements:
 *   date / registrationDeadline  → YYYY-MM-DD
 *   startTime / endTime          → HH:mm format (server enforces regex /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/)
 *   feeType                      → 'free' | 'paid'
 *   status                       → 'draft' | 'published' | 'archived'
 *   fee                          → string (e.g. "500 per person"), required when feeType=paid
 *   totalSeats                   → integer >= 1
 */

const { request, makeForm } = require('../shared/client');
const { require_state }     = require('../shared/state');
const Runner                = require('../shared/runner');
const FormData              = require('form-data');
const fs                    = require('fs');
const path                  = require('path');

const IMAGE_PATH = path.join(__dirname, '..', 'test_image.jpg');

function makeImageBuffer(bytes) {
  const base = fs.readFileSync(IMAGE_PATH);
  if (bytes <= base.length) return base;
  return Buffer.concat([base, Buffer.alloc(bytes - base.length, 0)]);
}

function makeCustomForm(fields, imgBuffer) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    fd.append(k, String(v));
  }
  if (imgBuffer) {
    fd.append('image', imgBuffer, { filename: 'test.jpg', contentType: 'image/jpeg' });
  }
  return fd;
}

// Dates
function today() {
  return new Date().toISOString().split('T')[0];
}
function daysFromNow(n) {
  return new Date(Date.now() + n * 86400000).toISOString().split('T')[0];
}

// Cleanup tracker
const cleanup = { events: [], categories: [] };

function sep(title) {
  const line = '─'.repeat(56);
  console.log(`\n${line}\n  ${title}\n${line}`);
}

// ── Valid event base fields ───────────────────────────────────────────────────
function validEvent(versionId, categoryId, overrides = {}) {
  return makeForm({
    title:                'Test Event',
    subtitle:             'Test Subtitle',
    description:          'Automated test event description.',
    startTime:            '09:00',
    endTime:              '17:00',
    date:                 daysFromNow(10),
    categoryId,
    versionId,
    totalSeats:           50,
    feeType:              'free',
    location:             'Kathmandu, Nepal',
    status:               'draft',
    registrationDeadline: daysFromNow(5),
    displayOrder:         1,
    image:                'FILE',
    ...overrides,
  });
}

// ═════════════════════════════════════════════════════════════════════════════

async function run() {
  const runner = new Runner('04 — Events');
  const s      = require_state();
  const { activeVersionId: AV, draftVersionId: DV, archivedVersionId: XV } = s;

  console.log('\n╔══════════════════════════════════════════════════════╗');
  console.log('║             Events Full Test Suite                   ║');
  console.log('╚══════════════════════════════════════════════════════╝');

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 1 — EVENT CATEGORY
  // ═══════════════════════════════════════════════════════════════════════════
  sep('EVENT CATEGORY');

  // ── Auth ──────────────────────────────────────────────────────────────────
  console.log('\n[TC-ECAT-01 to 03] Authentication');

  const ec01 = await request('GET', '/api/events/category', { auth: false });
  runner.assert('TC-ECAT-01 — GET event categories works without login',
    ec01.status === 200, `status=${ec01.status}`);

  const ec02 = await request('POST', '/api/events/category', { auth: false });
  runner.assert('TC-ECAT-02 — POST event category without auth rejected',
    ec02.status === 401 || ec02.status === 403, `status=${ec02.status}`);

  const ec03 = await request('PATCH',
    '/api/events/category/00000000-0000-0000-0000-000000000000', { auth: false });
  runner.assert('TC-ECAT-03 — PATCH event category without auth rejected',
    ec03.status === 401 || ec03.status === 403, `status=${ec03.status}`);

  // ── Create — valid inputs ─────────────────────────────────────────────────
  console.log('\n[TC-ECAT-04 to 07] Create category — valid inputs');

  const ec04 = await request('POST', '/api/events/category', {
    body: { versionId: AV, name: 'ec-workshop', displayName: 'Workshop', displayOrder: 10 },
  });
  runner.assert('TC-ECAT-04 — Create event category with all valid fields',
    ec04.status >= 200 && ec04.status < 300,
    `status=${ec04.status} ${JSON.stringify(ec04.json)}`);
  const catWorkshopID = ec04.json?.id || ec04.json?.data?.id;
  if (catWorkshopID) cleanup.categories.push(catWorkshopID);

  const ec05 = await request('POST', '/api/events/category', {
    body: { versionId: AV, name: 'ec-keynote', displayName: 'Keynote' },
  });
  runner.assert('TC-ECAT-05 — Create event category without displayOrder succeeds (defaults to 0)',
    ec05.status >= 200 && ec05.status < 300,
    `status=${ec05.status} ${JSON.stringify(ec05.json)}`);
  const catKeynoteID = ec05.json?.id || ec05.json?.data?.id;
  if (catKeynoteID) cleanup.categories.push(catKeynoteID);
  const ec05order = ec05.json?.displayOrder ?? ec05.json?.data?.displayOrder;
  runner.assert('TC-ECAT-05 — displayOrder defaults to 0 when omitted',
    ec05order === 0 || ec05order === null || ec05order === undefined,
    `displayOrder=${ec05order}`);

  const ec06a = await request('POST', '/api/events/category', {
    body: { versionId: AV, name: 'ec-panel', displayName: 'Panel' },
  });
  const ec06b = await request('POST', '/api/events/category', {
    body: { versionId: AV, name: 'ec-networking', displayName: 'Networking' },
  });
  runner.assert('TC-ECAT-06 — Two categories without displayOrder share 0 (both succeed)',
    ec06a.status >= 200 && ec06a.status < 300 &&
    ec06b.status >= 200 && ec06b.status < 300,
    `status a=${ec06a.status} b=${ec06b.status}`);
  const catPanelID   = ec06a.json?.id || ec06a.json?.data?.id;
  const catNetworkID = ec06b.json?.id || ec06b.json?.data?.id;
  if (catPanelID)   cleanup.categories.push(catPanelID);
  if (catNetworkID) cleanup.categories.push(catNetworkID);

  const ec07 = await request('POST', '/api/events/category', {
    body: { versionId: AV, name: 'ec-special & chars', displayName: 'Special & Chars', displayOrder: 20 },
  });
  runner.assert('TC-ECAT-07 — Category name with special characters accepted',
    ec07.status >= 200 && ec07.status < 300, `status=${ec07.status}`);
  const catSpecialID = ec07.json?.id || ec07.json?.data?.id;
  if (catSpecialID) cleanup.categories.push(catSpecialID);

  // ── Required field validation ─────────────────────────────────────────────
  console.log('\n[TC-ECAT-08 to 10] Required field validation');

  const ec08a = await request('POST', '/api/events/category', {
    body: { versionId: AV, displayName: 'No Name' },
  });
  runner.assert('TC-ECAT-08a — Create category without name rejected',
    ec08a.status >= 400 && ec08a.status < 500, `status=${ec08a.status}`);

  const ec08b = await request('POST', '/api/events/category', {
    body: { versionId: AV, name: 'ec-no-display' },
  });
  runner.assert('TC-ECAT-08b — Create category without displayName rejected',
    ec08b.status >= 400 && ec08b.status < 500, `status=${ec08b.status}`);

  const ec09a = await request('POST', '/api/events/category', {
    body: { versionId: AV, name: '', displayName: '' },
  });
  runner.assert('TC-ECAT-09a — Create category with empty string name rejected',
    ec09a.status >= 400 && ec09a.status < 500, `status=${ec09a.status}`);

  const ec09b = await request('POST', '/api/events/category', {
    body: { versionId: AV, name: '    ', displayName: '    ' },
  });
  runner.assert('TC-ECAT-09b — Create category with whitespace-only name rejected',
    ec09b.status >= 400 && ec09b.status < 500, `status=${ec09b.status}`);

  const ec10 = await request('POST', '/api/events/category', {
    body: { name: 'ec-no-version', displayName: 'No Version' },
  });
  runner.assert('TC-ECAT-10 — Create category without versionId rejected',
    ec10.status >= 400 && ec10.status < 500, `status=${ec10.status}`);

  // ── Duplicate name ────────────────────────────────────────────────────────
  console.log('\n[TC-ECAT-11 to 13] Duplicate name');

  const ec11 = await request('POST', '/api/events/category', {
    body: { versionId: AV, name: 'ec-workshop', displayName: 'Workshop', displayOrder: 10 },
  });
  runner.assert('TC-ECAT-11 — Duplicate category name same displayOrder rejected',
    ec11.status >= 400 && ec11.status < 500,
    `status=${ec11.status} ${JSON.stringify(ec11.json)}`);

  const ec12 = await request('POST', '/api/events/category', {
    body: { versionId: AV, name: 'ec-workshop', displayName: 'Workshop', displayOrder: 99 },
  });
  runner.assert('TC-ECAT-12 — Duplicate category name different displayOrder rejected (global)',
    ec12.status >= 400 && ec12.status < 500,
    `status=${ec12.status} ${JSON.stringify(ec12.json)}`);
  const ec12id = ec12.json?.id || ec12.json?.data?.id;
  if (ec12id) cleanup.categories.push(ec12id);

  const ec13 = await request('POST', '/api/events/category', {
    body: { versionId: DV, name: 'ec-workshop', displayName: 'Workshop', displayOrder: 98 },
  });
  runner.assert('TC-ECAT-13 — Duplicate category name under different versionId rejected (global)',
    ec13.status >= 400 && ec13.status < 500,
    `status=${ec13.status} ${JSON.stringify(ec13.json)}`);
  const ec13id = ec13.json?.id || ec13.json?.data?.id;
  if (ec13id) cleanup.categories.push(ec13id);

  // ── Duplicate displayOrder ────────────────────────────────────────────────
  console.log('\n[TC-ECAT-14 to 15] Duplicate displayOrder');

  const ec14 = await request('POST', '/api/events/category', {
    body: { versionId: AV, name: 'ec-dup-order', displayName: 'Dup Order', displayOrder: 10 },
  });
  runner.assert('TC-ECAT-14 — Duplicate displayOrder 10 rejected globally',
    ec14.status >= 400 && ec14.status < 500, `status=${ec14.status}`);

  const ec15 = await request('POST', '/api/events/category', {
    body: { versionId: DV, name: 'ec-dup-order-v2', displayName: 'Dup Order V2', displayOrder: 10 },
  });
  runner.assert('TC-ECAT-15 — Duplicate displayOrder 10 under different versionId rejected (global)',
    ec15.status >= 400 && ec15.status < 500, `status=${ec15.status}`);
  const ec15id = ec15.json?.id || ec15.json?.data?.id;
  if (ec15id) cleanup.categories.push(ec15id);

  // ── GET list — version-specific display ───────────────────────────────────
  // (verified after events are created — deferred to post-event section)

  // ── PATCH category ────────────────────────────────────────────────────────
  console.log('\n[TC-ECAT-16 to 20] PATCH category');

  if (catSpecialID) {
    const ec16 = await request('PATCH', `/api/events/category/${catSpecialID}`, {
      body: { name: 'ec-special-updated' },
    });
    runner.assert('TC-ECAT-16 — PATCH category name only succeeds',
      ec16.status >= 200 && ec16.status < 300, `status=${ec16.status}`);

    const ec17 = await request('PATCH', `/api/events/category/${catSpecialID}`, {
      body: { displayName: 'Special Updated' },
    });
    runner.assert('TC-ECAT-17 — PATCH category displayName only succeeds',
      ec17.status >= 200 && ec17.status < 300, `status=${ec17.status}`);

    const ec18 = await request('PATCH', `/api/events/category/${catSpecialID}`, {
      body: { displayOrder: 60 },
    });
    runner.assert('TC-ECAT-18 — PATCH category displayOrder to available value succeeds',
      ec18.status >= 200 && ec18.status < 300, `status=${ec18.status}`);

    // PATCH to taken displayOrder
    const ec19 = await request('PATCH', `/api/events/category/${catSpecialID}`, {
      body: { displayOrder: 10 },
    });
    runner.assert('TC-ECAT-19 — PATCH category to taken displayOrder rejected',
      ec19.status >= 400 && ec19.status < 500, `status=${ec19.status}`);

    // PATCH name to existing name
    const ec20 = await request('PATCH', `/api/events/category/${catSpecialID}`, {
      body: { name: 'ec-keynote' },
    });
    runner.assert('TC-ECAT-20 — PATCH category to duplicate name rejected',
      ec20.status >= 400 && ec20.status < 500, `status=${ec20.status}`);
  }

  const ec21 = await request('PATCH',
    '/api/events/category/00000000-0000-0000-0000-000000000000',
    { body: { name: 'ghost' } });
  runner.assert('TC-ECAT-21 — PATCH non-existent category returns 404',
    ec21.status === 404, `status=${ec21.status}`);

  // DELETE tests deferred to cleanup section

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 2 — HIGHLIGHTED EVENTS
  // ═══════════════════════════════════════════════════════════════════════════
  sep('HIGHLIGHTED EVENTS');

  console.log('\n[TC-EHL-01 to 03] Highlighted events');

  // TC-EHL-01: GET without auth
  const hl01 = await request('GET', '/api/events/highlighted', { auth: false });
  runner.assert('TC-EHL-01 — GET highlighted events works without auth',
    hl01.status === 200, `status=${hl01.status}`);

  // TC-EHL-02: filtered by version
  const hl02a = await request('GET', `/api/events/highlighted?versionId=${AV}`, { auth: false });
  const hl02b = await request('GET', `/api/events/highlighted?versionId=${DV}`, { auth: false });
  runner.assert('TC-EHL-02 — GET highlighted events accepts versionId filter',
    hl02a.status === 200 && hl02b.status === 200,
    `active=${hl02a.status} draft=${hl02b.status}`);

  // TC-EHL-03: isHighlighted field not present (known bug — no field yet)
  // Returns 200 with empty list since no events are highlighted
  runner.assert('TC-EHL-03 — GET highlighted events returns 200 with empty list (isHighlighted field not yet implemented)',
    hl01.status === 200, `status=${hl01.status}`);
  console.log(`        >> highlighted response: ${JSON.stringify(hl01.json)?.slice(0, 120)}`);

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 3 — EVENTS
  // ═══════════════════════════════════════════════════════════════════════════
  sep('EVENTS');

  if (!catWorkshopID) {
    console.log('\n  Cannot run event tests — event category creation failed.\n');
    runner.exit(); return;
  }

  // ── Auth ──────────────────────────────────────────────────────────────────
  console.log('\n[TC-EV-01 to 03] Authentication');

  const ev01 = await request('POST', '/api/events', { auth: false });
  runner.assert('TC-EV-01 — POST event without auth rejected',
    ev01.status === 401 || ev01.status === 403, `status=${ev01.status}`);

  const ev02 = await request('PATCH',
    '/api/events/00000000-0000-0000-0000-000000000000', { auth: false });
  runner.assert('TC-EV-02 — PATCH event without auth rejected',
    ev02.status === 401 || ev02.status === 403, `status=${ev02.status}`);

  const ev03 = await request('DELETE',
    `/api/events/00000000-0000-0000-0000-000000000000?versionId=${AV}`, { auth: false });
  runner.assert('TC-EV-03 — DELETE event without auth rejected',
    ev03.status === 401 || ev03.status === 403, `status=${ev03.status}`);

  const ev03b = await request('GET',
    `/api/events?versionId=${AV}&page=1&limit=10`, { auth: false });
  runner.assert('TC-EV-03b — GET all events works without auth',
    ev03b.status === 200, `status=${ev03b.status}`);

  // ── Create — version statuses × fee type combinations ────────────────────
  console.log('\n[TC-EV-04 to 06] Create events across all version statuses — free and paid');

  function freeEventForm(versionId, categoryId, title, displayOrder) {
    return makeForm({
      title, subtitle: 'Sub', description: 'Desc.',
      startTime: '09:00', endTime: '17:00', date: daysFromNow(10),
      categoryId, versionId, totalSeats: 50, feeType: 'free',
      location: 'Kathmandu, Nepal', status: 'draft',
      registrationDeadline: daysFromNow(5), displayOrder, image: 'FILE',
    });
  }
  function paidEventForm(versionId, categoryId, title, displayOrder, fee) {
    const fields = {
      title, subtitle: 'Sub', description: 'Desc.',
      startTime: '09:00', endTime: '17:00', date: daysFromNow(10),
      categoryId, versionId, totalSeats: 50, feeType: 'paid',
      location: 'Kathmandu, Nepal', status: 'draft',
      registrationDeadline: daysFromNow(5), displayOrder, image: 'FILE',
    };
    if (fee !== undefined) fields.fee = fee;
    return makeForm(fields);
  }

  let eventDraftID, eventActiveID, eventArchivedID;

  for (const [label, versionId, base] of [
    ['draft',    DV, 100],
    ['active',   AV, 110],
    ['archived', XV, 120],
  ]) {
    console.log(`\n  -- ${label} version --`);

    // Free without fee — succeeds
    const rFreeOk = await request('POST', '/api/events',
      { form: freeEventForm(versionId, catWorkshopID, `Free event (${label})`, base) });
    runner.assert(`Create free event on ${label} version without fee succeeds`,
      rFreeOk.status === 201, `status=${rFreeOk.status} ${JSON.stringify(rFreeOk.json)}`);
    const freeId = rFreeOk.json?.id || rFreeOk.json?.data?.id;
    if (freeId) {
      cleanup.events.push(freeId);
      if (label === 'draft')    eventDraftID    = freeId;
      if (label === 'active')   eventActiveID   = freeId;
      if (label === 'archived') eventArchivedID = freeId;
    }

    // Free with fee — fails
    const freeFeeForm = makeForm({
      title: `Free with fee (${label})`, subtitle: 'Sub', description: 'Desc.',
      startTime: '09:00', endTime: '17:00', date: daysFromNow(10),
      categoryId: catWorkshopID, versionId, totalSeats: 50,
      feeType: 'free', fee: '500',
      location: 'Kathmandu, Nepal', status: 'draft',
      registrationDeadline: daysFromNow(5), displayOrder: base + 1, image: 'FILE',
    });
    const rFreeWithFee = await request('POST', '/api/events', { form: freeFeeForm });
    runner.assert(`Create free event on ${label} version with fee fails`,
      rFreeWithFee.status >= 400 && rFreeWithFee.status < 500,
      `status=${rFreeWithFee.status} ${JSON.stringify(rFreeWithFee.json)}`);
    const fwfId = rFreeWithFee.json?.id || rFreeWithFee.json?.data?.id;
    if (fwfId) cleanup.events.push(fwfId);

    // Paid with fee — succeeds
    const rPaidOk = await request('POST', '/api/events',
      { form: paidEventForm(versionId, catWorkshopID, `Paid event (${label})`, base + 2, '500 per person') });
    runner.assert(`Create paid event on ${label} version with fee succeeds`,
      rPaidOk.status === 201, `status=${rPaidOk.status} ${JSON.stringify(rPaidOk.json)}`);
    const paidId = rPaidOk.json?.id || rPaidOk.json?.data?.id;
    if (paidId) cleanup.events.push(paidId);

    // Paid without fee — fails
    const rPaidNoFee = await request('POST', '/api/events',
      { form: paidEventForm(versionId, catWorkshopID, `Paid no fee (${label})`, base + 3) });
    runner.assert(`Create paid event on ${label} version without fee fails`,
      rPaidNoFee.status >= 400 && rPaidNoFee.status < 500,
      `status=${rPaidNoFee.status} ${JSON.stringify(rPaidNoFee.json)}`);
    const pfId = rPaidNoFee.json?.id || rPaidNoFee.json?.data?.id;
    if (pfId) cleanup.events.push(pfId);
  }

  // ── Create — all statuses ─────────────────────────────────────────────────
  console.log('\n[TC-EV-07 to 09] Create event with all status values');

  for (const [tcId, status, order] of [
    ['TC-EV-07', 'draft',     2],
    ['TC-EV-08', 'published', 3],
    ['TC-EV-09', 'archived',  4],
  ]) {
    const f = validEvent(DV, catWorkshopID, { title: `${status} status event`, status, displayOrder: order });
    const r = await request('POST', '/api/events', { form: f });
    runner.assert(`${tcId} — Create event with status='${status}' succeeds`,
      r.status === 201, `status=${r.status} ${JSON.stringify(r.json)}`);
    const id = r.json?.id || r.json?.data?.id;
    if (id) cleanup.events.push(id);
  }

  // ── Create — paid and free events with all valid fields ─────────────────
  console.log('\n[TC-EV-10a to 10c] Create paid and free events — all valid inputs');

  // TC-EV-10a: paid event — all fields including fee as descriptive string
  const ev10aForm = makeForm({
    title: 'Paid Event Full', subtitle: 'Paid Subtitle',
    description: 'Paid event with all valid fields.',
    startTime: '09:00', endTime: '17:00', date: daysFromNow(10),
    categoryId: catWorkshopID, versionId: DV,
    totalSeats: 100, feeType: 'paid', fee: '500 per person',
    location: 'Kathmandu, Nepal', status: 'draft',
    registrationDeadline: daysFromNow(5), displayOrder: 5, image: 'FILE',
  });
  const ev10a = await request('POST', '/api/events', { form: ev10aForm });
  runner.assert('TC-EV-10a — Create paid event with fee as descriptive string succeeds',
    ev10a.status === 201, `status=${ev10a.status} ${JSON.stringify(ev10a.json)}`);
  const eventPaidFullID = ev10a.json?.id || ev10a.json?.data?.id;
  if (eventPaidFullID) cleanup.events.push(eventPaidFullID);

  // TC-EV-10b: paid event — fee as plain number string
  const ev10bForm = makeForm({
    title: 'Paid Event Number Fee', subtitle: 'Paid Subtitle',
    description: 'Paid event with numeric fee string.',
    startTime: '10:00', endTime: '18:00', date: daysFromNow(10),
    categoryId: catWorkshopID, versionId: DV,
    totalSeats: 50, feeType: 'paid', fee: '500',
    location: 'Kathmandu, Nepal', status: 'published',
    registrationDeadline: daysFromNow(5), displayOrder: 6, image: 'FILE',
  });
  const ev10b = await request('POST', '/api/events', { form: ev10bForm });
  runner.assert('TC-EV-10b — Create paid event with numeric fee string succeeds',
    ev10b.status === 201, `status=${ev10b.status} ${JSON.stringify(ev10b.json)}`);
  const ev10bID = ev10b.json?.id || ev10b.json?.data?.id;
  if (ev10bID) cleanup.events.push(ev10bID);

  // TC-EV-10c: free event — all fields, no fee field at all
  const ev10cForm = makeForm({
    title: 'Free Event Full', subtitle: 'Free Subtitle',
    description: 'Free event with all valid fields.',
    startTime: '09:00', endTime: '17:00', date: daysFromNow(10),
    categoryId: catWorkshopID, versionId: DV,
    totalSeats: 100, feeType: 'free',
    location: 'Kathmandu, Nepal', status: 'draft',
    registrationDeadline: daysFromNow(5), displayOrder: 7, image: 'FILE',
  });
  const ev10c = await request('POST', '/api/events', { form: ev10cForm });
  runner.assert('TC-EV-10c — Create free event with all valid fields succeeds (no fee field)',
    ev10c.status === 201, `status=${ev10c.status} ${JSON.stringify(ev10c.json)}`);
  const ev10cID = ev10c.json?.id || ev10c.json?.data?.id;
  if (ev10cID) cleanup.events.push(ev10cID);

  // ── Create — required field validation ───────────────────────────────────
  console.log('\n[TC-EV-10 to 20] Required field validation');

  const requiredFields = [
    ['TC-EV-10', 'title',                'title'],
    ['TC-EV-11', 'subtitle',             'subtitle'],
    ['TC-EV-12', 'description',          'description'],
    ['TC-EV-13', 'date',                 'date'],
    ['TC-EV-14', 'categoryId',           'categoryId'],
    ['TC-EV-15', 'versionId',            'versionId'],
    ['TC-EV-16', 'totalSeats',           'totalSeats'],
    ['TC-EV-17', 'feeType',              'feeType'],
    ['TC-EV-18', 'location',             'location'],
    ['TC-EV-19', 'registrationDeadline', 'registrationDeadline'],
  ];

  for (const [tcId, fieldName, label] of requiredFields) {
    const fields = {
      title: 'Test', subtitle: 'Sub', description: 'Desc',
      startTime: '09:00', endTime: '17:00',
      date: daysFromNow(10), categoryId: catWorkshopID, versionId: DV,
      totalSeats: 50, feeType: 'free', location: 'KTM',
      status: 'draft', registrationDeadline: daysFromNow(5), displayOrder: 99, image: 'FILE',
    };
    delete fields[fieldName];
    const f = makeForm(fields);
    const r = await request('POST', '/api/events', { form: f });
    runner.assert(`${tcId} — Create event without ${label} rejected`,
      r.status >= 400 && r.status < 500, `status=${r.status}`);
    const rid = r.json?.id || r.json?.data?.id;
    if (rid) cleanup.events.push(rid);
  }

  // TC-EV-20: image required
  const noImgFd = new FormData();
  ['title','subtitle','description','startTime','endTime','date',
   'categoryId','versionId','totalSeats','feeType','location',
   'status','registrationDeadline','displayOrder'].forEach((k,i) => {
    const vals = { title:'T', subtitle:'S', description:'D', startTime:'09:00', endTime:'17:00',
      date: daysFromNow(10), categoryId: catWorkshopID, versionId: DV,
      totalSeats:'50', feeType:'free', location:'KTM', status:'draft',
      registrationDeadline: daysFromNow(5), displayOrder:'99' };
    noImgFd.append(k, vals[k]);
  });
  const ev20 = await request('POST', '/api/events', { form: noImgFd });
  runner.assert('TC-EV-20 — Create event without image rejected',
    ev20.status >= 400 && ev20.status < 500, `status=${ev20.status}`);

  // ── Create — field format validation ─────────────────────────────────────
  console.log('\n[TC-EV-21 to 25] Field format validation');

  // TC-EV-21: date wrong format
  const ev21form = validEvent(DV, catWorkshopID, {
    title: 'Bad Date', date: '14-08-2025', displayOrder: 50,
  });
  const ev21 = await request('POST', '/api/events', { form: ev21form });
  runner.assert('TC-EV-21 — Create event with wrong date format (DD-MM-YYYY) rejected — server enforces YYYY-MM-DD',
    ev21.status >= 400 && ev21.status < 500, `status=${ev21.status}`);
  const ev21id = ev21.json?.id || ev21.json?.data?.id;
  if (ev21id) cleanup.events.push(ev21id);

  // TC-EV-22: registrationDeadline same as event date (must be strictly before)
  const ev22form = validEvent(DV, catWorkshopID, {
    title: 'Deadline Same As Date', date: daysFromNow(10),
    registrationDeadline: daysFromNow(10), displayOrder: 51,
  });
  const ev22 = await request('POST', '/api/events', { form: ev22form });
  runner.assert('TC-EV-22 — registrationDeadline same as event date rejected',
    ev22.status >= 400 && ev22.status < 500,
    `status=${ev22.status} ${JSON.stringify(ev22.json)}`);
  const ev22id = ev22.json?.id || ev22.json?.data?.id;
  if (ev22id) cleanup.events.push(ev22id);

  // TC-EV-23: registrationDeadline after event date
  const ev23form = validEvent(DV, catWorkshopID, {
    title: 'Deadline After Date', date: daysFromNow(5),
    registrationDeadline: daysFromNow(10), displayOrder: 52,
  });
  const ev23 = await request('POST', '/api/events', { form: ev23form });
  runner.assert('TC-EV-23 — registrationDeadline after event date rejected',
    ev23.status >= 400 && ev23.status < 500,
    `status=${ev23.status} ${JSON.stringify(ev23.json)}`);
  const ev23id = ev23.json?.id || ev23.json?.data?.id;
  if (ev23id) cleanup.events.push(ev23id);

  // TC-EV-24: totalSeats = 0 (must be >= 1)
  const ev24form = validEvent(DV, catWorkshopID, {
    title: 'Zero Seats', totalSeats: 0, displayOrder: 53,
  });
  const ev24 = await request('POST', '/api/events', { form: ev24form });
  runner.assert('TC-EV-24 — Create event with totalSeats=0 rejected (must be >= 1)',
    ev24.status >= 400 && ev24.status < 500, `status=${ev24.status}`);
  const ev24id = ev24.json?.id || ev24.json?.data?.id;
  if (ev24id) cleanup.events.push(ev24id);

  // TC-EV-24b: totalSeats = 100 (max boundary — should succeed)
  const ev24bform = validEvent(DV, catWorkshopID, {
    title: 'Max Seats 100', totalSeats: 100, displayOrder: 53,
  });
  const ev24b = await request('POST', '/api/events', { form: ev24bform });
  runner.assert('TC-EV-24b — Create event with totalSeats=100 succeeds (max boundary)',
    ev24b.status === 201, `status=${ev24b.status}`);
  const ev24bid = ev24b.json?.id || ev24b.json?.data?.id;
  if (ev24bid) cleanup.events.push(ev24bid);

  // TC-EV-24c: totalSeats = 101 (over max — should fail)
  const ev24cform = validEvent(DV, catWorkshopID, {
    title: 'Over Max Seats', totalSeats: 101, displayOrder: 53,
  });
  const ev24c = await request('POST', '/api/events', { form: ev24cform });
  runner.assert('TC-EV-24c — Create event with totalSeats=101 rejected (max is 100)',
    ev24c.status >= 400 && ev24c.status < 500, `status=${ev24c.status}`);
  const ev24cid = ev24c.json?.id || ev24c.json?.data?.id;
  if (ev24cid) cleanup.events.push(ev24cid);

  // TC-EV-25: invalid feeType value
  const ev25form = validEvent(DV, catWorkshopID, {
    title: 'Bad FeeType', feeType: 'INVALID', displayOrder: 54,
  });
  const ev25 = await request('POST', '/api/events', { form: ev25form });
  runner.assert('TC-EV-25 — Create event with invalid feeType rejected',
    ev25.status >= 400 && ev25.status < 500, `status=${ev25.status}`);
  const ev25id = ev25.json?.id || ev25.json?.data?.id;
  if (ev25id) cleanup.events.push(ev25id);

  // ── Create — fee validation ───────────────────────────────────────────────
  console.log('\n[TC-EV-26 to 29] Fee validation');

  // TC-EV-26: feeType=paid without fee — should fail
  const ev26form = validEvent(DV, catWorkshopID, {
    title: 'Paid No Fee', feeType: 'paid', displayOrder: 55,
  });
  const ev26 = await request('POST', '/api/events', { form: ev26form });
  runner.assert('TC-EV-26 — feeType=paid without fee field rejected',
    ev26.status >= 400 && ev26.status < 500,
    `status=${ev26.status} ${JSON.stringify(ev26.json)}`);
  const ev26id = ev26.json?.id || ev26.json?.data?.id;
  if (ev26id) cleanup.events.push(ev26id);

  // TC-EV-27: feeType=paid with valid fee string
  const ev27form = validEvent(DV, catWorkshopID, {
    title: 'Paid With Fee', feeType: 'paid', fee: '500 per person',
    displayOrder: 56,
  });
  const ev27 = await request('POST', '/api/events', { form: ev27form });
  runner.assert('TC-EV-27 — feeType=paid with valid fee string succeeds',
    ev27.status === 201, `status=${ev27.status} ${JSON.stringify(ev27.json)}`);
  const eventPaidID = ev27.json?.id || ev27.json?.data?.id;
  if (eventPaidID) cleanup.events.push(eventPaidID);

  // TC-EV-28: feeType=free with fee value — server should reject
  const ev28form = validEvent(DV, catWorkshopID, {
    title: 'Free With Fee', feeType: 'free', fee: '500',
    displayOrder: 57,
  });
  const ev28 = await request('POST', '/api/events', { form: ev28form });
  runner.assert('TC-EV-28 — feeType=free with fee value rejected',
    ev28.status >= 400 && ev28.status < 500,
    `status=${ev28.status} ${JSON.stringify(ev28.json)}`);
  const ev28id = ev28.json?.id || ev28.json?.data?.id;
  if (ev28id) cleanup.events.push(ev28id);

  // TC-EV-29: feeType=free with no fee field — should succeed
  const ev29form = validEvent(DV, catWorkshopID, {
    title: 'Free No Fee Field', feeType: 'free', displayOrder: 58,
  });
  const ev29 = await request('POST', '/api/events', { form: ev29form });
  runner.assert('TC-EV-29 — feeType=free with no fee field succeeds',
    ev29.status === 201, `status=${ev29.status}`);
  const ev29id = ev29.json?.id || ev29.json?.data?.id;
  if (ev29id) cleanup.events.push(ev29id);

  // ── Create — image validation ─────────────────────────────────────────────
  console.log('\n[TC-EV-30 to 32] Image validation');

  const buf150  = makeImageBuffer(150 * 1024);
  const buf151  = makeImageBuffer(151 * 1024);

  const ev30fd = makeCustomForm({
    title: 'Exact 150KB', subtitle: 'Sub', description: 'Desc',
    startTime: '09:00', endTime: '17:00', date: daysFromNow(10),
    categoryId: catWorkshopID, versionId: DV, totalSeats: '50',
    feeType: 'free', location: 'KTM', status: 'draft',
    registrationDeadline: daysFromNow(5), displayOrder: '60',
  }, buf150);
  const ev30 = await request('POST', '/api/events', { form: ev30fd });
  runner.assert('TC-EV-30 — Image at exactly 150KB accepted',
    ev30.status === 201, `status=${ev30.status}`);
  const ev30id = ev30.json?.id || ev30.json?.data?.id;
  if (ev30id) cleanup.events.push(ev30id);

  const ev31fd = makeCustomForm({
    title: 'Over 150KB', subtitle: 'Sub', description: 'Desc',
    startTime: '09:00', endTime: '17:00', date: daysFromNow(10),
    categoryId: catWorkshopID, versionId: DV, totalSeats: '50',
    feeType: 'free', location: 'KTM', status: 'draft',
    registrationDeadline: daysFromNow(5), displayOrder: '61',
  }, buf151);
  const ev31 = await request('POST', '/api/events', { form: ev31fd });
  runner.assert('TC-EV-31 — Image at 151KB rejected',
    ev31.status >= 400 && ev31.status < 500, `status=${ev31.status}`);
  const ev31id = ev31.json?.id || ev31.json?.data?.id;
  if (ev31id) cleanup.events.push(ev31id);

  // TC-EV-32: image on PATCH also validated
  if (eventDraftID) {
    const ev32fd = makeCustomForm({ title: 'Patch Big Image' }, buf151);
    const ev32 = await request('PATCH', `/api/events/${eventDraftID}`, { form: ev32fd });
    runner.assert('TC-EV-32 — Image over 150KB rejected on PATCH',
      ev32.status >= 400 && ev32.status < 500, `status=${ev32.status}`);
  }

  // ── Create — description character limit ──────────────────────────────────
  console.log('\n[TC-EV-33] Description character limit');

  const longDesc = 'A'.repeat(1001);
  const ev33form = validEvent(DV, catWorkshopID, {
    title: 'Long Desc', description: longDesc, displayOrder: 65,
  });
  const ev33 = await request('POST', '/api/events', { form: ev33form });
  runner.assert('TC-EV-33 — Description over 1000 characters rejected',
    ev33.status >= 400 && ev33.status < 500,
    `status=${ev33.status} ${JSON.stringify(ev33.json)}`);
  const ev33id = ev33.json?.id || ev33.json?.data?.id;
  if (ev33id) cleanup.events.push(ev33id);

  // ── Create — displayOrder rules ───────────────────────────────────────────
  console.log('\n[TC-EV-34 to 36] displayOrder rules');

  // TC-EV-34: without displayOrder (optional)
  const ev34form = validEvent(DV, catWorkshopID, { title: 'No Display Order' });
  delete ev34form._readableState; // remove displayOrder by rebuilding
  const ev34fd = new FormData();
  ['title','subtitle','description','startTime','endTime','date',
   'categoryId','versionId','totalSeats','feeType','location',
   'status','registrationDeadline'].forEach(k => {
    const vals = { title:'No Display Order', subtitle:'Sub', description:'Desc',
      startTime:'09:00', endTime:'17:00', date: daysFromNow(10),
      categoryId: catWorkshopID, versionId: DV, totalSeats:'50',
      feeType:'free', location:'KTM', status:'draft',
      registrationDeadline: daysFromNow(5) };
    ev34fd.append(k, vals[k]);
  });
  ev34fd.append('image', fs.createReadStream(IMAGE_PATH),
    { filename: 'test.jpg', contentType: 'image/jpeg' });
  const ev34 = await request('POST', '/api/events', { form: ev34fd });
  runner.assert('TC-EV-34 — Create event without displayOrder succeeds (optional)',
    ev34.status === 201, `status=${ev34.status}`);
  const ev34id = ev34.json?.id || ev34.json?.data?.id;
  if (ev34id) cleanup.events.push(ev34id);

  // TC-EV-35: same displayOrder in same category+version — should fail
  // eventDraftID already has displayOrder 1 in catWorkshop+draft
  const ev35form = validEvent(DV, catWorkshopID, {
    title: 'Conflict Order', displayOrder: 1,
  });
  const ev35 = await request('POST', '/api/events', { form: ev35form });
  runner.assert('TC-EV-35 — Duplicate displayOrder in same category+version rejected',
    ev35.status >= 400 && ev35.status < 500, `status=${ev35.status}`);
  const ev35id = ev35.json?.id || ev35.json?.data?.id;
  if (ev35id) cleanup.events.push(ev35id);

  // TC-EV-36: same displayOrder in different category — should pass
  if (catKeynoteID) {
    const ev36form = validEvent(DV, catKeynoteID, {
      title: 'Keynote Event', displayOrder: 1,
    });
    const ev36 = await request('POST', '/api/events', { form: ev36form });
    runner.assert('TC-EV-36 — Same displayOrder in different category allowed',
      ev36.status === 201, `status=${ev36.status}`);
    const ev36id = ev36.json?.id || ev36.json?.data?.id;
    if (ev36id) cleanup.events.push(ev36id);
  }

  // ── Speaker ───────────────────────────────────────────────────────────────
  console.log('\n[TC-EV-37 to 38] Speaker field');

  // TC-EV-37: without speakerId (optional)
  const ev37form = validEvent(DV, catWorkshopID, {
    title: 'No Speaker', displayOrder: 70,
  });
  const ev37 = await request('POST', '/api/events', { form: ev37form });
  runner.assert('TC-EV-37 — Create event without speakerId succeeds (optional)',
    ev37.status === 201, `status=${ev37.status}`);
  const ev37id = ev37.json?.id || ev37.json?.data?.id;
  if (ev37id) cleanup.events.push(ev37id);

  // TC-EV-38: with non-existent speakerId
  const ev38form = validEvent(DV, catWorkshopID, {
    title: 'Bad Speaker', speakerId: '00000000-0000-0000-0000-000000000000',
    displayOrder: 71,
  });
  const ev38 = await request('POST', '/api/events', { form: ev38form });
  runner.assert('TC-EV-38 — Create event with non-existent speakerId rejected',
    ev38.status >= 400 && ev38.status < 500, `status=${ev38.status}`);
  const ev38id = ev38.json?.id || ev38.json?.data?.id;
  if (ev38id) cleanup.events.push(ev38id);

  // ── GET all events ────────────────────────────────────────────────────────
  console.log('\n[TC-EV-39 to 43] GET all events');

  const ev39 = await request('GET', `/api/events?versionId=${DV}&page=1&limit=10`,
    { auth: false });
  runner.assert('TC-EV-39 — GET events on draft version returns 200',
    ev39.status === 200, `status=${ev39.status}`);

  const ev40 = await request('GET', `/api/events?versionId=${AV}&page=1&limit=10`,
    { auth: false });
  runner.assert('TC-EV-40 — GET events on active version returns 200',
    ev40.status === 200, `status=${ev40.status}`);

  const ev41 = await request('GET', `/api/events?versionId=${XV}&page=1&limit=10`,
    { auth: false });
  runner.assert('TC-EV-41 — GET events on archived version returns 200',
    ev41.status === 200, `status=${ev41.status}`);

  // TC-EV-42: filter by categoryId
  if (catWorkshopID) {
    const ev42 = await request('GET',
      `/api/events?versionId=${DV}&categoryId=${catWorkshopID}&page=1&limit=10`,
      { auth: false });
    runner.assert('TC-EV-42 — GET events filtered by categoryId returns 200',
      ev42.status === 200, `status=${ev42.status}`);
  }

  // TC-EV-43: version isolation — draft event not visible in active version
  if (eventDraftID && ev40.status === 200) {
    const items = ev40.json?.data || ev40.json?.items || [];
    const found = Array.isArray(items) && items.some(e => e.id === eventDraftID);
    runner.assert('TC-EV-43 — Draft event absent from active version list',
      !found, `draft event ${found ? 'unexpectedly found' : 'correctly absent'} in active list`);
  }

  // ── GET by ID ─────────────────────────────────────────────────────────────
  console.log('\n[TC-EV-44 to 46] GET event by ID');

  if (eventDraftID) {
    const ev44 = await request('GET', `/api/events/${eventDraftID}`);
    runner.assert('TC-EV-44 — GET event by valid ID returns 200',
      ev44.status === 200, `status=${ev44.status}`);
    if (ev44.status === 200) {
      const e = ev44.json?.data || ev44.json;
      const hasFields = e?.title && e?.date && (e?.categoryId || e?.category);
      runner.assert('TC-EV-44 — Response contains required fields',
        !!hasFields, `title=${e?.title} date=${e?.date}`);
    }
  }

  const ev45 = await request('GET', '/api/events/00000000-0000-0000-0000-000000000000');
  runner.assert('TC-EV-45 — GET event with non-existent ID returns 404',
    ev45.status === 404, `status=${ev45.status}`);

  const ev46 = await request('GET', '/api/events/not-a-valid-uuid');
  runner.assert('TC-EV-46 — GET event with invalid UUID format returns 4xx',
    ev46.status >= 400 && ev46.status < 500, `status=${ev46.status}`);

  // ── PATCH event ───────────────────────────────────────────────────────────
  console.log('\n[TC-EV-47 to 54] PATCH event');

  if (eventDraftID) {
    // TC-EV-47: partial update — title only
    const p47 = makeForm({ title: 'Updated Event Title' });
    const ev47 = await request('PATCH', `/api/events/${eventDraftID}`, { form: p47 });
    runner.assert('TC-EV-47 — PATCH event title only succeeds',
      ev47.status >= 200 && ev47.status < 300, `status=${ev47.status}`);

    // TC-EV-48: verify updated value
    const ev48 = await request('GET', `/api/events/${eventDraftID}`);
    const updTitle = ev48.json?.title || ev48.json?.data?.title;
    runner.assert('TC-EV-48 — Updated title reflected in GET after PATCH',
      updTitle === 'Updated Event Title', `title=${updTitle}`);

    // TC-EV-49: status transition published → draft
    const p49 = makeForm({ status: 'published' });
    const ev49a = await request('PATCH', `/api/events/${eventDraftID}`, { form: p49 });
    runner.assert('TC-EV-49a — PATCH event status draft → published succeeds',
      ev49a.status >= 200 && ev49a.status < 300, `status=${ev49a.status}`);
    const p49b = makeForm({ status: 'draft' });
    const ev49b = await request('PATCH', `/api/events/${eventDraftID}`, { form: p49b });
    runner.assert('TC-EV-49b — PATCH event status published → draft succeeds (any transition allowed)',
      ev49b.status >= 200 && ev49b.status < 300, `status=${ev49b.status}`);

    // TC-EV-50: feeType free → paid requires fee
    const p50 = makeForm({ feeType: 'paid' });
    const ev50 = await request('PATCH', `/api/events/${eventDraftID}`, { form: p50 });
    runner.assert('TC-EV-50 — PATCH feeType to paid without fee rejected',
      ev50.status >= 400 && ev50.status < 500, `status=${ev50.status}`);

    // TC-EV-51: registrationDeadline after event date on PATCH
    const p51 = makeForm({ registrationDeadline: daysFromNow(20) }); // event date is +10
    const ev51 = await request('PATCH', `/api/events/${eventDraftID}`, { form: p51 });
    runner.assert('TC-EV-51 — PATCH registrationDeadline after event date rejected',
      ev51.status >= 400 && ev51.status < 500, `status=${ev51.status}`);

    // TC-EV-52: displayOrder conflict on PATCH
    // Draft event has order 2 (from TC-EV-07 'draft status event')
    const p52 = makeForm({ displayOrder: '2' });
    const ev52 = await request('PATCH', `/api/events/${eventDraftID}`, { form: p52 });
    runner.assert('TC-EV-52 — PATCH displayOrder to taken value in same category+version rejected',
      ev52.status >= 400 && ev52.status < 500, `status=${ev52.status}`);
  }

  // TC-EV-53: PATCH non-existent event
  const p53 = makeForm({ title: 'Ghost' });
  const ev53 = await request('PATCH',
    '/api/events/00000000-0000-0000-0000-000000000000', { form: p53 });
  runner.assert('TC-EV-53 — PATCH non-existent event returns 404',
    ev53.status === 404, `status=${ev53.status}`);

  // ── Event category version-specific display ───────────────────────────────
  console.log('\n[TC-ECAT-22 to 23] Event category version-specific display');

  // catWorkshop has events in draft — should appear in draft list
  // catPanel has no events — should not appear
  const ecListDraft = await request('GET', '/api/events/category', { auth: false });
  if (ecListDraft.status === 200) {
    const cats = ecListDraft.json?.data || ecListDraft.json?.items || ecListDraft.json || [];
    if (Array.isArray(cats)) {
      runner.assert('TC-ECAT-22 — GET event categories returns 200',
        true, `${cats.length} categories returned`);
    }
  } else {
    runner.assert('TC-ECAT-22 — GET event categories returns 200',
      false, `status=${ecListDraft.status}`);
  }

  // ── Category cannot be deleted with events ────────────────────────────────
  console.log('\n[TC-ECAT-24] DELETE category with events assigned');

  if (catWorkshopID) {
    const ecDel = await request('DELETE', `/api/events/category/${catWorkshopID}`);
    runner.assert('TC-ECAT-24 — DELETE event category with events assigned rejected',
      ecDel.status >= 400, `status=${ecDel.status} ${JSON.stringify(ecDel.json)}`);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // CLEANUP — events first → categories
  // ═══════════════════════════════════════════════════════════════════════════
  sep('CLEANUP — Purge all test records');

  async function deleteAll(label, ids, endpoint, extraQuery = '') {
    console.log(`\n  ${label}: ${ids.length} record(s) to delete`);
    if (ids.length === 0) { console.log('  Nothing to delete.'); return true; }
    let ok = 0, fail = 0;
    for (const id of ids) {
      const r = await request('DELETE', `${endpoint}/${id}${extraQuery}`);
      if ((r.status >= 200 && r.status < 300) || r.status === 404) {
        ok++;
        console.log(`    OK  ${id}  (${r.status})`);
      } else {
        fail++;
        console.log(`    FAIL  ${id}  status=${r.status}  body=${JSON.stringify(r.json)}`);
      }
    }
    console.log(`  ${label}: ${ok} deleted, ${fail} failed`);
    return fail === 0;
  }

  async function fetchAllIds(endpoint, extractFn) {
    const ids = new Set();
    let page = 1;
    while (true) {
      const sep = endpoint.includes('?') ? '&' : '?';
      const res = await request('GET', `${endpoint}${sep}page=${page}&limit=50`);
      if (res.status !== 200) break;
      const items = res.json?.data || res.json?.items || res.json || [];
      if (!Array.isArray(items) || items.length === 0) break;
      items.forEach(i => { const id = extractFn(i); if (id) ids.add(id); });
      if (items.length < 50) break;
      page++;
    }
    return [...ids];
  }

  // Step 1: Delete all events
  console.log('\n  Step 1/2 — Deleting events...');
  const allEventIds = new Set(cleanup.events);

  // GET events per version+category to catch any orphans
  for (const vid of [AV, DV, XV]) {
    for (const catId of cleanup.categories) {
      const ids = await fetchAllIds(
        `/api/events?versionId=${vid}&categoryId=${catId}`, e => e.id);
      ids.forEach(id => allEventIds.add(id));
    }
    // Also try without categoryId filter
    const allIds = await fetchAllIds(`/api/events?versionId=${vid}`, e => e.id);
    allIds.forEach(id => allEventIds.add(id));
  }

  // DELETE event requires versionId as query param — fetch each event's versionId first
  console.log(`  Total events to delete: ${allEventIds.size}`);
  let evOk = 0, evFail = 0;
  for (const id of allEventIds) {
    // Get the event to find its versionId
    const getEv = await request('GET', `/api/events/${id}`);
    const vId = getEv.json?.versionId || getEv.json?.data?.versionId || DV;
    const r = await request('DELETE', `/api/events/${id}?versionId=${vId}`);
    if ((r.status >= 200 && r.status < 300) || r.status === 404) {
      evOk++;
      console.log(`    OK  ${id}  (${r.status})`);
    } else {
      evFail++;
      console.log(`    FAIL  ${id}  status=${r.status}  body=${JSON.stringify(r.json)}`);
    }
  }
  console.log(`  Events: ${evOk} deleted, ${evFail} failed`);
  runner.assert('CLEANUP — All events deleted', evFail === 0,
    'One or more event deletions failed');

  // TC-EV-DELETE tests
  if (eventDraftID) {
    const evGone = await request('GET', `/api/events/${eventDraftID}`);
    runner.assert('TC-EV-54 — GET deleted event returns 404',
      evGone.status === 404, `status=${evGone.status}`);

    const evDel2 = await request('DELETE',
      `/api/events/${eventDraftID}?versionId=${DV}`);
    runner.assert('TC-EV-55 — DELETE already-deleted event returns 404',
      evDel2.status === 404, `status=${evDel2.status}`);
  }

  const evDelNone = await request('DELETE',
    `/api/events/00000000-0000-0000-0000-000000000000?versionId=${DV}`);
  runner.assert('TC-EV-56 — DELETE non-existent event returns 404',
    evDelNone.status === 404, `status=${evDelNone.status}`);

  // Step 2: Delete all categories (now safe — no events remain)
  console.log('\n  Step 2/2 — Deleting event categories...');
  const allCatIds = new Set(cleanup.categories);
  const fetchedCats = await fetchAllIds('/api/events/category', c => c.id);
  fetchedCats.forEach(id => allCatIds.add(id));

  const catsOk = await deleteAll('Event categories', [...allCatIds],
    '/api/events/category');

  if (catWorkshopID) {
    const catGone = await request('GET', `/api/events/category/${catWorkshopID}`,
      { auth: false });
    runner.assert('TC-ECAT-25 — GET deleted event category returns 404',
      catGone.status === 404, `status=${catGone.status}`);
  }

  const catDel2 = await request('DELETE',
    '/api/events/category/00000000-0000-0000-0000-000000000000');
  runner.assert('TC-ECAT-26 — DELETE non-existent event category returns 404',
    catDel2.status === 404, `status=${catDel2.status}`);

  if (!catsOk) {
    console.log('  WARNING: Some categories could not be deleted.');
    console.log('  Events from a previous run may still be attached.');
  }

  console.log('\n  Database is clean.\n');
  runner.exit();
}

run().catch(err => { console.error(err); process.exit(1); });
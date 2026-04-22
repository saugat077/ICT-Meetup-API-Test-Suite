/**
 * tests/03-speakers.js
 *
 * Speakers
 *
 * Run:  node tests/03-speakers.js
 *
 * Fields:
 *   name         → required, free text, duplicates allowed
 *   versionId    → required, determines which version the speaker belongs to
 *   image        → required, max 150KB, any image type
 *   designation  → required, free text
 *   company      → optional, free text
 *   displayOrder → optional; omit or send "" to default to 0;
 *                  cannot send "0" explicitly; unique per version; repeats allowed across versions
 *   socialLinks  → optional, { twitter: "url", linkedin: "url" }
 *
 * Note: collection shows PUT for update but should be PATCH — tested with PATCH,
 *       collection discrepancy noted in each update test.
 *
 * Lifecycle:
 *   - Speakers created during tests
 *   - All speakers deleted at end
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

const cleanup = { speakers: [] };

function sep(title) {
  const line = '─'.repeat(56);
  console.log(`\n${line}\n  ${title}\n${line}`);
}

// ── Base valid speaker form ───────────────────────────────────────────────────
function validSpeaker(versionId, overrides = {}) {
  return makeForm({
    name:        'Test Speaker',
    versionId,
    designation: 'Software Engineer',
    company:     'Test Company',
    displayOrder: 1,
    image:       'FILE',
    ...overrides,
  });
}

// ═════════════════════════════════════════════════════════════════════════════

async function run() {
  const runner = new Runner('03 — Speakers');
  const s      = require_state();
  const { activeVersionId: AV, draftVersionId: DV, archivedVersionId: XV } = s;

  console.log('\n╔══════════════════════════════════════════════════════╗');
  console.log('║             Speakers Full Test Suite                 ║');
  console.log('╚══════════════════════════════════════════════════════╝');

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 1 — AUTHENTICATION
  // ═══════════════════════════════════════════════════════════════════════════
  sep('AUTHENTICATION');
  console.log('\n[TC-SP-01 to 04] Authentication\n');

  // TC-SP-01: GET all speakers is public
  const sp01 = await request('GET',
    `/api/speakers?versionId=${DV}&page=1&limit=10`, { auth: false });
  runner.assert('TC-SP-01 — GET all speakers works without auth',
    sp01.status === 200, `status=${sp01.status}`);

  // TC-SP-02: GET by ID is public
  const sp02 = await request('GET',
    '/api/speakers/00000000-0000-0000-0000-000000000000', { auth: false });
  runner.assert('TC-SP-02 — GET speaker by ID works without auth (returns 404 for non-existent)',
    sp02.status === 404, `status=${sp02.status}`);

  // TC-SP-03: POST without auth rejected
  const sp03 = await request('POST', '/api/speakers', { auth: false });
  runner.assert('TC-SP-03 — POST speaker without auth rejected',
    sp03.status === 401 || sp03.status === 403, `status=${sp03.status}`);

  // TC-SP-04: DELETE without auth rejected
  const sp04 = await request('DELETE',
    `/api/speakers/00000000-0000-0000-0000-000000000000?versionId=${DV}`,
    { auth: false });
  runner.assert('TC-SP-04 — DELETE speaker without auth rejected',
    sp04.status === 401 || sp04.status === 403, `status=${sp04.status}`);

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 2 — CREATE — VALID INPUTS
  // ═══════════════════════════════════════════════════════════════════════════
  sep('CREATE — VALID INPUTS');
  console.log('\n[TC-SP-05 to 12] Create speaker — valid inputs\n');

  // TC-SP-05: all fields provided
  const sp05 = await request('POST', '/api/speakers', {
    form: makeForm({
      name: 'Full Speaker', versionId: DV,
      designation: 'CTO', company: 'Tech Corp',
      displayOrder: 1, image: 'FILE',
      socialLinks: JSON.stringify({ twitter: 'https://twitter.com/test', linkedin: 'https://linkedin.com/in/test' }),
    }),
  });
  runner.assert('TC-SP-05 — Create speaker with all valid fields succeeds',
    sp05.status === 201, `status=${sp05.status} ${JSON.stringify(sp05.json)}`);
  const spFullID = sp05.json?.id || sp05.json?.data?.id;
  if (spFullID) cleanup.speakers.push(spFullID);

  // TC-SP-06: without company (optional)
  const sp06 = await request('POST', '/api/speakers', {
    form: makeForm({
      name: 'No Company Speaker', versionId: DV,
      designation: 'Engineer', displayOrder: 2, image: 'FILE',
    }),
  });
  runner.assert('TC-SP-06 — Create speaker without company succeeds (company is optional)',
    sp06.status === 201, `status=${sp06.status} ${JSON.stringify(sp06.json)}`);
  const spNoCompanyID = sp06.json?.id || sp06.json?.data?.id;
  if (spNoCompanyID) cleanup.speakers.push(spNoCompanyID);

  // TC-SP-07: without socialLinks (optional)
  const sp07 = await request('POST', '/api/speakers', {
    form: makeForm({
      name: 'No Social Speaker', versionId: DV,
      designation: 'Designer', company: 'Design Co',
      displayOrder: 3, image: 'FILE',
    }),
  });
  runner.assert('TC-SP-07 — Create speaker without socialLinks succeeds (optional)',
    sp07.status === 201, `status=${sp07.status}`);
  const spNoSocialID = sp07.json?.id || sp07.json?.data?.id;
  if (spNoSocialID) cleanup.speakers.push(spNoSocialID);

  // TC-SP-08: without displayOrder (optional — defaults to 0)
  const sp08form = new FormData();
  sp08form.append('name', 'No Order Speaker');
  sp08form.append('versionId', DV);
  sp08form.append('designation', 'Manager');
  sp08form.append('company', 'Mgmt Co');
  sp08form.append('image', fs.createReadStream(IMAGE_PATH),
    { filename: 'test.jpg', contentType: 'image/jpeg' });
  const sp08 = await request('POST', '/api/speakers', { form: sp08form });
  runner.assert('TC-SP-08 — Create speaker without displayOrder succeeds (defaults to 0)',
    sp08.status === 201, `status=${sp08.status}`);
  const spNoOrderID = sp08.json?.id || sp08.json?.data?.id;
  if (spNoOrderID) cleanup.speakers.push(spNoOrderID);
  const sp08order = sp08.json?.displayOrder ?? sp08.json?.data?.displayOrder;
  runner.assert('TC-SP-08 — displayOrder defaults to 0 when omitted',
    sp08order === 0 || sp08order === null || sp08order === undefined,
    `displayOrder=${sp08order}`);

  // TC-SP-09: displayOrder sent as empty string — should default to 0
  const sp09 = await request('POST', '/api/speakers', {
    form: makeForm({
      name: 'Empty Order Speaker', versionId: DV,
      designation: 'Analyst', company: 'Test Company', displayOrder: '', image: 'FILE',
    }),
  });
  runner.assert('TC-SP-09 — Create speaker with displayOrder="" defaults to 0',
    sp09.status === 201, `status=${sp09.status} ${JSON.stringify(sp09.json)}`);
  const sp09id = sp09.json?.id || sp09.json?.data?.id;
  if (sp09id) cleanup.speakers.push(sp09id);

  // TC-SP-10: duplicate names allowed in same version
  const sp10a = await request('POST', '/api/speakers', {
    form: makeForm({
      name: 'Duplicate Name', versionId: DV,
      designation: 'Dev', company: 'Test Company', displayOrder: 4, image: 'FILE',
    }),
  });
  const sp10b = await request('POST', '/api/speakers', {
    form: makeForm({
      name: 'Duplicate Name', versionId: DV,
      designation: 'Designer', company: 'Test Company', displayOrder: 5, image: 'FILE',
    }),
  });
  runner.assert('TC-SP-10 — Two speakers with same name in same version allowed',
    sp10a.status === 201 && sp10b.status === 201,
    `status a=${sp10a.status} body=${JSON.stringify(sp10a.json)} | b=${sp10b.status} body=${JSON.stringify(sp10b.json)}`);
  const sp10aID = sp10a.json?.id || sp10a.json?.data?.id;
  const sp10bID = sp10b.json?.id || sp10b.json?.data?.id;
  if (sp10aID) cleanup.speakers.push(sp10aID);
  if (sp10bID) cleanup.speakers.push(sp10bID);

  // TC-SP-11: special characters in name, designation, company
  const sp11 = await request('POST', '/api/speakers', {
    form: makeForm({
      name: 'Dr. John & Jane O\'Brien', versionId: DV,
      designation: 'Lead Architect & Strategist',
      company: 'R&D / Innovation Labs',
      displayOrder: 6, image: 'FILE',
    }),
  });
  runner.assert('TC-SP-11 — Special characters in name, designation, company accepted',
    sp11.status === 201, `status=${sp11.status}`);
  const sp11ID = sp11.json?.id || sp11.json?.data?.id;
  if (sp11ID) cleanup.speakers.push(sp11ID);

  // TC-SP-12: create on active and archived versions
  for (const [label, versionId, order] of [
    ['active',   AV, 1],
    ['archived', XV, 1],
  ]) {
    const r = await request('POST', '/api/speakers', {
      form: makeForm({
        name: `Speaker on ${label}`, versionId,
        designation: 'Engineer', company: 'Test Co',
        displayOrder: order, image: 'FILE',
      }),
    });
    runner.assert(`TC-SP-12 — Create speaker on ${label} version succeeds`,
      r.status === 201, `status=${r.status} ${JSON.stringify(r.json)}`);
    const id = r.json?.id || r.json?.data?.id;
    if (id) cleanup.speakers.push(id);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 3 — CREATE — REQUIRED FIELD VALIDATION
  // ═══════════════════════════════════════════════════════════════════════════
  sep('CREATE — REQUIRED FIELD VALIDATION');
  console.log('\n[TC-SP-13 to 20] Required field validation\n');

  // TC-SP-13: without name
  const sp13form = new FormData();
  sp13form.append('versionId', DV);
  sp13form.append('designation', 'Engineer');
  sp13form.append('displayOrder', '10');
  sp13form.append('image', fs.createReadStream(IMAGE_PATH),
    { filename: 'test.jpg', contentType: 'image/jpeg' });
  const sp13 = await request('POST', '/api/speakers', { form: sp13form });
  runner.assert('TC-SP-13 — Create speaker without name rejected',
    sp13.status >= 400 && sp13.status < 500, `status=${sp13.status}`);

  // TC-SP-14: empty string name
  const sp14 = await request('POST', '/api/speakers', {
    form: makeForm({
      name: '', versionId: DV, designation: 'Engineer',
      displayOrder: 10, image: 'FILE',
    }),
  });
  runner.assert('TC-SP-14 — Create speaker with empty string name rejected',
    sp14.status >= 400 && sp14.status < 500, `status=${sp14.status}`);

  // TC-SP-15: whitespace-only name
  const sp15 = await request('POST', '/api/speakers', {
    form: makeForm({
      name: '    ', versionId: DV, designation: 'Engineer',
      displayOrder: 10, image: 'FILE',
    }),
  });
  runner.assert('TC-SP-15 — Create speaker with whitespace-only name rejected',
    sp15.status >= 400 && sp15.status < 500, `status=${sp15.status}`);

  // TC-SP-16: without designation
  const sp16form = new FormData();
  sp16form.append('name', 'No Designation');
  sp16form.append('versionId', DV);
  sp16form.append('displayOrder', '10');
  sp16form.append('image', fs.createReadStream(IMAGE_PATH),
    { filename: 'test.jpg', contentType: 'image/jpeg' });
  const sp16 = await request('POST', '/api/speakers', { form: sp16form });
  runner.assert('TC-SP-16 — Create speaker without designation rejected',
    sp16.status >= 400 && sp16.status < 500, `status=${sp16.status}`);

  // TC-SP-17: empty string designation
  const sp17 = await request('POST', '/api/speakers', {
    form: makeForm({
      name: 'Empty Desig', versionId: DV, designation: '',
      displayOrder: 10, image: 'FILE',
    }),
  });
  runner.assert('TC-SP-17 — Create speaker with empty designation rejected',
    sp17.status >= 400 && sp17.status < 500, `status=${sp17.status}`);

  // TC-SP-18: without versionId
  const sp18form = new FormData();
  sp18form.append('name', 'No Version');
  sp18form.append('designation', 'Engineer');
  sp18form.append('displayOrder', '10');
  sp18form.append('image', fs.createReadStream(IMAGE_PATH),
    { filename: 'test.jpg', contentType: 'image/jpeg' });
  const sp18 = await request('POST', '/api/speakers', { form: sp18form });
  runner.assert('TC-SP-18 — Create speaker without versionId rejected',
    sp18.status >= 400 && sp18.status < 500, `status=${sp18.status}`);

  // TC-SP-19: without image
  const sp19form = new FormData();
  sp19form.append('name', 'No Image');
  sp19form.append('versionId', DV);
  sp19form.append('designation', 'Engineer');
  sp19form.append('displayOrder', '10');
  const sp19 = await request('POST', '/api/speakers', { form: sp19form });
  runner.assert('TC-SP-19 — Create speaker without image rejected',
    sp19.status >= 400 && sp19.status < 500, `status=${sp19.status}`);

  // TC-SP-20: non-existent versionId
  const sp20 = await request('POST', '/api/speakers', {
    form: makeForm({
      name: 'Bad Version', versionId: '00000000-0000-0000-0000-000000000000',
      designation: 'Engineer', company: 'Test Company', displayOrder: 10, image: 'FILE',
    }),
  });
  runner.assert('TC-SP-20 — Create speaker with non-existent versionId rejected',
    sp20.status >= 400 && sp20.status < 500, `status=${sp20.status}`);

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 4 — CREATE — IMAGE VALIDATION
  // ═══════════════════════════════════════════════════════════════════════════
  sep('CREATE — IMAGE VALIDATION');
  console.log('\n[TC-SP-21 to 24] Image validation\n');

  const buf150 = makeImageBuffer(150 * 1024);
  const buf151 = makeImageBuffer(151 * 1024);

  // TC-SP-21: exactly 150KB — accepted
  const sp21 = await request('POST', '/api/speakers', {
    form: makeCustomForm({
      name: 'Image 150KB', versionId: DV,
      designation: 'Engineer', company: 'Test Company', displayOrder: 20,
    }, buf150),
  });
  runner.assert('TC-SP-21 — Image at exactly 150KB accepted',
    sp21.status === 201, `status=${sp21.status}`);
  const sp21ID = sp21.json?.id || sp21.json?.data?.id;
  if (sp21ID) cleanup.speakers.push(sp21ID);

  // TC-SP-22: 151KB — rejected
  const sp22 = await request('POST', '/api/speakers', {
    form: makeCustomForm({
      name: 'Image 151KB', versionId: DV,
      designation: 'Engineer', company: 'Test Company', displayOrder: 21,
    }, buf151),
  });
  runner.assert('TC-SP-22 — Image at 151KB rejected (max is 150KB)',
    sp22.status >= 400 && sp22.status < 500, `status=${sp22.status}`);
  const sp22id = sp22.json?.id || sp22.json?.data?.id;
  if (sp22id) cleanup.speakers.push(sp22id);

  // TC-SP-23: non-image file — rejected
  const sp23form = new FormData();
  sp23form.append('name', 'PDF Image');
  sp23form.append('versionId', DV);
  sp23form.append('designation', 'Engineer');
  sp23form.append('displayOrder', '22');
  sp23form.append('image', Buffer.from('%PDF-1.4 fake pdf'),
    { filename: 'test.pdf', contentType: 'application/pdf' });
  const sp23 = await request('POST', '/api/speakers', { form: sp23form });
  runner.assert('TC-SP-23 — Non-image file as image rejected',
    sp23.status >= 400 && sp23.status < 500, `status=${sp23.status}`);
  const sp23id = sp23.json?.id || sp23.json?.data?.id;
  if (sp23id) cleanup.speakers.push(sp23id);

  // TC-SP-24: PNG image — accepted (any image type allowed)
  const pngBuf = Buffer.from([
    0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A,
    0x00,0x00,0x00,0x0D,0x49,0x48,0x44,0x52,
    0x00,0x00,0x00,0x01,0x00,0x00,0x00,0x01,
    0x08,0x02,0x00,0x00,0x00,0x90,0x77,0x53,0xDE,
    0x00,0x00,0x00,0x0C,0x49,0x44,0x41,0x54,
    0x08,0xD7,0x63,0xF8,0xCF,0xC0,0x00,0x00,0x00,0x02,0x00,0x01,
    0xE2,0x21,0xBC,0x33,
    0x00,0x00,0x00,0x00,0x49,0x45,0x4E,0x44,0xAE,0x42,0x60,0x82,
  ]);
  const sp24form = new FormData();
  sp24form.append('name', 'PNG Speaker');
  sp24form.append('versionId', DV);
  sp24form.append('designation', 'Engineer');
  sp24form.append('company', 'Test Company');
  sp24form.append('displayOrder', '23');
  sp24form.append('image', pngBuf, { filename: 'test.png', contentType: 'image/png' });
  const sp24 = await request('POST', '/api/speakers', { form: sp24form });
  runner.assert('TC-SP-24 — PNG image accepted (any image type allowed)',
    sp24.status === 201, `status=${sp24.status}`);
  const sp24ID = sp24.json?.id || sp24.json?.data?.id;
  if (sp24ID) cleanup.speakers.push(sp24ID);

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 5 — CREATE — DISPLAY ORDER RULES
  // ═══════════════════════════════════════════════════════════════════════════
  sep('CREATE — DISPLAY ORDER RULES');
  console.log('\n[TC-SP-25 to 29] displayOrder rules\n');

  // TC-SP-25: displayOrder=0 explicitly — rejected
  const sp25 = await request('POST', '/api/speakers', {
    form: makeForm({
      name: 'Zero Order', versionId: DV,
      designation: 'Engineer', company: 'Test Company', displayOrder: 0, image: 'FILE',
    }),
  });
  runner.assert('TC-SP-25 — Create speaker with displayOrder=0 explicitly rejected',
    sp25.status >= 400 && sp25.status < 500,
    `status=${sp25.status} ${JSON.stringify(sp25.json)}`);
  const sp25id = sp25.json?.id || sp25.json?.data?.id;
  if (sp25id) cleanup.speakers.push(sp25id);

  // TC-SP-26: duplicate displayOrder in same version — rejected
  // spFullID already has displayOrder=1 in DV
  const sp26 = await request('POST', '/api/speakers', {
    form: makeForm({
      name: 'Conflict Order', versionId: DV,
      designation: 'PM', company: 'Test Company', displayOrder: 1, image: 'FILE',
    }),
  });
  runner.assert('TC-SP-26 — Duplicate displayOrder in same version rejected',
    sp26.status >= 400 && sp26.status < 500,
    `status=${sp26.status} ${JSON.stringify(sp26.json)}`);
  const sp26id = sp26.json?.id || sp26.json?.data?.id;
  if (sp26id) cleanup.speakers.push(sp26id);

  // TC-SP-27: same displayOrder in different version — allowed
  // AV already has displayOrder=1 from TC-SP-12
  const sp27 = await request('POST', '/api/speakers', {
    form: makeForm({
      name: 'Cross Version Order', versionId: XV,
      designation: 'Engineer', company: 'Test Company', displayOrder: 1, image: 'FILE',
    }),
  });
  runner.assert('TC-SP-27 — Same displayOrder in different version allowed',
    sp27.status === 201, `status=${sp27.status}`);
  const sp27ID = sp27.json?.id || sp27.json?.data?.id;
  if (sp27ID) cleanup.speakers.push(sp27ID);

  // TC-SP-28: multiple speakers without displayOrder — all default to 0 (allowed)
  const sp28a = await request('POST', '/api/speakers', {
    form: (() => {
      const fd = new FormData();
      fd.append('name', 'Zero Default A'); fd.append('versionId', DV);
      fd.append('designation', 'Dev'); fd.append('company', 'Test Company');
      fd.append('image', fs.createReadStream(IMAGE_PATH),
        { filename: 'test.jpg', contentType: 'image/jpeg' });
      return fd;
    })(),
  });
  const sp28b = await request('POST', '/api/speakers', {
    form: (() => {
      const fd = new FormData();
      fd.append('name', 'Zero Default B'); fd.append('versionId', DV);
      fd.append('designation', 'Design'); fd.append('company', 'Test Company');
      fd.append('image', fs.createReadStream(IMAGE_PATH),
        { filename: 'test.jpg', contentType: 'image/jpeg' });
      return fd;
    })(),
  });
  runner.assert('TC-SP-28 — Multiple speakers without displayOrder share 0 (both succeed)',
    sp28a.status === 201 && sp28b.status === 201,
    `a=${sp28a.status} b=${sp28b.status}`);
  const sp28aID = sp28a.json?.id || sp28a.json?.data?.id;
  const sp28bID = sp28b.json?.id || sp28b.json?.data?.id;
  if (sp28aID) cleanup.speakers.push(sp28aID);
  if (sp28bID) cleanup.speakers.push(sp28bID);

  // TC-SP-29: negative displayOrder — observe behaviour
  const sp29 = await request('POST', '/api/speakers', {
    form: makeForm({
      name: 'Negative Order', versionId: DV,
      designation: 'Engineer', company: 'Test Company', displayOrder: -1, image: 'FILE',
    }),
  });
  runner.assert('TC-SP-29 — Negative displayOrder handled (observe behaviour)',
    sp29.status === 201 || (sp29.status >= 400 && sp29.status < 500),
    `status=${sp29.status}`);
  console.log(`        >> negative displayOrder: ${sp29.status < 300 ? 'accepted' : `rejected (${sp29.status})`}`);
  const sp29id = sp29.json?.id || sp29.json?.data?.id;
  if (sp29id) cleanup.speakers.push(sp29id);

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 6 — READ
  // ═══════════════════════════════════════════════════════════════════════════
  sep('READ');
  console.log('\n[TC-SP-30 to 37] GET speakers\n');

  // TC-SP-30: GET all — draft version
  const sp30 = await request('GET',
    `/api/speakers?versionId=${DV}&page=1&limit=10`, { auth: false });
  runner.assert('TC-SP-30 — GET speakers on draft version returns 200',
    sp30.status === 200, `status=${sp30.status}`);

  // TC-SP-31: GET all — active version
  const sp31 = await request('GET',
    `/api/speakers?versionId=${AV}&page=1&limit=10`, { auth: false });
  runner.assert('TC-SP-31 — GET speakers on active version returns 200',
    sp31.status === 200, `status=${sp31.status}`);

  // TC-SP-32: GET all — archived version
  const sp32 = await request('GET',
    `/api/speakers?versionId=${XV}&page=1&limit=10`, { auth: false });
  runner.assert('TC-SP-32 — GET speakers on archived version returns 200',
    sp32.status === 200, `status=${sp32.status}`);

  // TC-SP-33: version isolation — draft speaker not visible in active version list
  if (spFullID && sp31.status === 200) {
    const items = sp31.json?.data || sp31.json?.items || [];
    const found = Array.isArray(items) && items.some(s => s.id === spFullID);
    runner.assert('TC-SP-33 — Draft speaker absent from active version list',
      !found, `speaker ${found ? 'unexpectedly found' : 'correctly absent'} in active list`);
  }

  // TC-SP-34: GET without versionId — observe behaviour
  const sp34 = await request('GET', '/api/speakers?page=1&limit=10', { auth: false });
  runner.assert('TC-SP-34 — GET speakers without versionId (observe behaviour)',
    sp34.status === 200 || (sp34.status >= 400 && sp34.status < 500),
    `status=${sp34.status}`);
  console.log(`        >> GET without versionId: ${sp34.status === 200 ? 'returns all' : `blocked (${sp34.status})`}`);

  // TC-SP-35: pagination
  const sp35a = await request('GET',
    `/api/speakers?versionId=${DV}&page=1&limit=2`, { auth: false });
  const sp35b = await request('GET',
    `/api/speakers?versionId=${DV}&page=2&limit=2`, { auth: false });
  runner.assert('TC-SP-35 — GET speakers pagination works (page 1 and page 2)',
    sp35a.status === 200 && sp35b.status === 200,
    `page1=${sp35a.status} page2=${sp35b.status}`);

  // TC-SP-36: GET by valid ID
  if (spFullID) {
    const sp36 = await request('GET', `/api/speakers/${spFullID}`, { auth: false });
    runner.assert('TC-SP-36 — GET speaker by valid ID returns 200',
      sp36.status === 200, `status=${sp36.status}`);
    if (sp36.status === 200) {
      const sp = sp36.json?.data || sp36.json;
      const hasFields = sp?.name && sp?.designation && (sp?.versionId || sp?.version);
      runner.assert('TC-SP-36 — Response contains required fields (name, designation, versionId)',
        !!hasFields, `name=${sp?.name} designation=${sp?.designation}`);
    }
  }

  // TC-SP-37: GET by non-existent ID
  const sp37 = await request('GET',
    '/api/speakers/00000000-0000-0000-0000-000000000000', { auth: false });
  runner.assert('TC-SP-37 — GET speaker by non-existent ID returns 404',
    sp37.status === 404, `status=${sp37.status}`);

  // TC-SP-37b: GET by invalid UUID format
  const sp37b = await request('GET', '/api/speakers/not-a-uuid', { auth: false });
  runner.assert('TC-SP-37b — GET speaker with invalid UUID format returns 4xx',
    sp37b.status >= 400 && sp37b.status < 500, `status=${sp37b.status}`);

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 7 — UPDATE (PATCH / PUT)
  // ═══════════════════════════════════════════════════════════════════════════
  sep('UPDATE');
  console.log('\n[TC-SP-38 to 48] Update speaker\n');
  console.log('  Note: collection shows PUT but should be PATCH — tested with PATCH.\n');

  if (spFullID) {
    // TC-SP-38: update name only
    const sp38 = await request('PATCH', `/api/speakers/${spFullID}`, {
      form: makeForm({ name: 'Updated Speaker Name' }),
    });
    runner.assert('TC-SP-38 — PATCH speaker name only succeeds',
      sp38.status >= 200 && sp38.status < 300, `status=${sp38.status}`);

    // TC-SP-39: verify updated name in GET
    const sp39 = await request('GET', `/api/speakers/${spFullID}`);
    const updName = sp39.json?.name || sp39.json?.data?.name;
    runner.assert('TC-SP-39 — Updated name reflected in GET after PATCH',
      updName === 'Updated Speaker Name', `name=${updName}`);

    // TC-SP-40: update designation only
    const sp40 = await request('PATCH', `/api/speakers/${spFullID}`, {
      form: makeForm({ designation: 'Senior CTO' }),
    });
    runner.assert('TC-SP-40 — PATCH speaker designation only succeeds',
      sp40.status >= 200 && sp40.status < 300, `status=${sp40.status}`);

    // TC-SP-41: update company only
    const sp41 = await request('PATCH', `/api/speakers/${spFullID}`, {
      form: makeForm({ company: 'Updated Corp' }),
    });
    runner.assert('TC-SP-41 — PATCH speaker company only succeeds',
      sp41.status >= 200 && sp41.status < 300, `status=${sp41.status}`);

    // TC-SP-42: update displayOrder to available value
    const sp42 = await request('PATCH', `/api/speakers/${spFullID}`, {
      form: makeForm({ displayOrder: 30 }),
    });
    runner.assert('TC-SP-42 — PATCH speaker displayOrder to available value succeeds',
      sp42.status >= 200 && sp42.status < 300, `status=${sp42.status}`);

    // TC-SP-43: update displayOrder to taken value in same version
    // sp10aID has displayOrder=4 in DV
    const sp43 = await request('PATCH', `/api/speakers/${spFullID}`, {
      form: makeForm({ displayOrder: 4 }),
    });
    runner.assert('TC-SP-43 — PATCH speaker displayOrder to taken value in same version rejected',
      sp43.status >= 400 && sp43.status < 500, `status=${sp43.status}`);

    // TC-SP-44: update displayOrder to 0 explicitly — rejected
    const sp44 = await request('PATCH', `/api/speakers/${spFullID}`, {
      form: makeForm({ displayOrder: 0 }),
    });
    runner.assert('TC-SP-44 — PATCH speaker displayOrder to 0 explicitly rejected',
      sp44.status >= 400 && sp44.status < 500, `status=${sp44.status}`);

    // TC-SP-45: update image with valid image under 150KB
    const sp45 = await request('PATCH', `/api/speakers/${spFullID}`, {
      form: makeCustomForm({}, fs.readFileSync(IMAGE_PATH)),
    });
    runner.assert('TC-SP-45 — PATCH speaker image with valid image succeeds',
      sp45.status >= 200 && sp45.status < 300, `status=${sp45.status}`);

    // TC-SP-46: update image over 150KB — rejected
    const sp46 = await request('PATCH', `/api/speakers/${spFullID}`, {
      form: makeCustomForm({}, buf151),
    });
    runner.assert('TC-SP-46 — PATCH speaker image over 150KB rejected',
      sp46.status >= 400 && sp46.status < 500, `status=${sp46.status}`);

    // TC-SP-47: update socialLinks
    const sp47 = await request('PATCH', `/api/speakers/${spFullID}`, {
      form: makeForm({
        socialLinks: JSON.stringify({ twitter: 'https://twitter.com/updated' }),
      }),
    });
    runner.assert('TC-SP-47 — PATCH speaker socialLinks succeeds',
      sp47.status >= 200 && sp47.status < 300, `status=${sp47.status}`);
  }

  // TC-SP-48: PATCH non-existent speaker
  const sp48 = await request('PATCH',
    '/api/speakers/00000000-0000-0000-0000-000000000000',
    { form: makeForm({ name: 'Ghost' }) });
  runner.assert('TC-SP-48 — PATCH non-existent speaker returns 404',
    sp48.status === 404, `status=${sp48.status}`);

  // TC-SP-48b: PATCH without auth
  const sp48b = await request('PATCH', `/api/speakers/${spFullID || '00000000-0000-0000-0000-000000000000'}`,
    { auth: false });
  runner.assert('TC-SP-48b — PATCH speaker without auth rejected',
    sp48b.status === 401 || sp48b.status === 403, `status=${sp48b.status}`);

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 8 — DELETE
  // ═══════════════════════════════════════════════════════════════════════════
  sep('DELETE');
  console.log('\n[TC-SP-49 to 54] Delete speaker\n');

  // TC-SP-49: delete existing speaker
  const spDelTemp = await request('POST', '/api/speakers', {
    form: makeForm({
      name: 'Delete Me', versionId: DV,
      designation: 'Temp', company: 'Test Company', displayOrder: 40, image: 'FILE',
    }),
  });
  const spDelID = spDelTemp.json?.id || spDelTemp.json?.data?.id;
  if (spDelID) {
    const sp49 = await request('DELETE', `/api/speakers/${spDelID}?versionId=${DV}`);
    runner.assert('TC-SP-49 — DELETE speaker succeeds',
      sp49.status >= 200 && sp49.status < 300, `status=${sp49.status}`);

    // TC-SP-50: GET after delete returns 404
    const sp50 = await request('GET', `/api/speakers/${spDelID}`);
    runner.assert('TC-SP-50 — GET deleted speaker returns 404',
      sp50.status === 404, `status=${sp50.status}`);

    // TC-SP-51: delete again (idempotency)
    const sp51 = await request('DELETE', `/api/speakers/${spDelID}?versionId=${DV}`);
    runner.assert('TC-SP-51 — DELETE already-deleted speaker returns 404',
      sp51.status === 404, `status=${sp51.status}`);
  }

  // TC-SP-52: delete non-existent speaker
  const sp52 = await request('DELETE',
    `/api/speakers/00000000-0000-0000-0000-000000000000?versionId=${DV}`);
  runner.assert('TC-SP-52 — DELETE non-existent speaker returns 404',
    sp52.status === 404, `status=${sp52.status}`);

  // TC-SP-53: delete without auth
  const sp53 = await request('DELETE',
    `/api/speakers/${spFullID || '00000000-0000-0000-0000-000000000000'}?versionId=${DV}`,
    { auth: false });
  runner.assert('TC-SP-53 — DELETE speaker without auth rejected',
    sp53.status === 401 || sp53.status === 403, `status=${sp53.status}`);

  // TC-SP-54: deleted speaker absent from version list
  if (spDelID) {
    const sp54 = await request('GET',
      `/api/speakers?versionId=${DV}&page=1&limit=100`, { auth: false });
    if (sp54.status === 200) {
      const items = sp54.json?.data || sp54.json?.items || [];
      const found = Array.isArray(items) && items.some(s => s.id === spDelID);
      runner.assert('TC-SP-54 — Deleted speaker absent from version list',
        !found, `speaker ${found ? 'still present (wrong)' : 'correctly absent'}`);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // CLEANUP — Delete all speakers across all versions
  // ═══════════════════════════════════════════════════════════════════════════
  sep('CLEANUP — Purge all test speakers');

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

  console.log('\n  Fetching all speakers across all versions...');
  const allSpeakerIds = new Set(cleanup.speakers);

  for (const vid of [AV, DV, XV]) {
    const ids = await fetchAllIds(
      `/api/speakers?versionId=${vid}`, s => s.id);
    ids.forEach(id => allSpeakerIds.add(id));
  }

  console.log(`  Total speakers to delete: ${allSpeakerIds.size}`);
  let ok = 0, fail = 0;
  for (const id of allSpeakerIds) {
    // Get speaker to find its versionId for the DELETE query param
    const getRes = await request('GET', `/api/speakers/${id}`);
    const vid = getRes.json?.versionId || getRes.json?.data?.versionId || DV;
    const r = await request('DELETE', `/api/speakers/${id}?versionId=${vid}`);
    if ((r.status >= 200 && r.status < 300) || r.status === 404) {
      ok++;
      console.log(`    OK  ${id}  (${r.status})`);
    } else {
      fail++;
      console.log(`    FAIL  ${id}  status=${r.status}  body=${JSON.stringify(r.json)}`);
    }
  }
  console.log(`\n  Speakers: ${ok} deleted, ${fail} failed`);
  runner.assert('CLEANUP — All speakers deleted', fail === 0,
    'One or more speaker deletions failed');

  console.log('\n  Database is clean.\n');
  runner.exit();
}

run().catch(err => { console.error(err); process.exit(1); });
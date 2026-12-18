/* PetNest business module: local-first pet care log + BYOK AI care tips.
   Flow: add pets -> log care records (feeding, vaccination, weight, care notes) -> due-soon
   reminders from the next-due date -> AI care tips from your own records.
   Free: 1 pet profile, unlimited records and reminders, up to ~20 AI tips per month (soft limit).
   Pro: unlimited pets + unlimited AI tips + CSV export. PetNest is a pet care logging and
   reminder tool, not a veterinary service. v1 excludes a pet marketplace, pet sitting or
   boarding bookings, veterinary records sync, a pet insurance add-on, and a mobile native app.
   Factory module contract: MODULE = { id, title, order, init(ctx), render(el) }. */
import { makeLimit } from './limit.js';

export const MODULE = {
  id: 'petnest',
  title: 'Pets',
  order: 70,
  async init(ctx) {
    const api = makePetnest(ctx.config, ctx);
    ctx.petnest = api;
    return api;
  },
  render(el) { el.__api.render(el); }
};

function makeMonthLimit(prefix, max) {
  function monthKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }
  function getUsage() {
    try { return parseInt(window.localStorage.getItem(prefix + monthKey()) || '0', 10) || 0; }
    catch (e) { return 0; }
  }
  function remaining() { return Math.max(0, max - getUsage()); }
  function recordUsage() { try { window.localStorage.setItem(prefix + monthKey(), String(getUsage() + 1)); } catch (e) {} }
  return { max, getUsage, remaining, recordUsage };
}

export function makePetnest(config, ctx) {
  const cfg = config || {};
  const pc = cfg.petnest || {};
  const maxFreePets = pc.maxFreePets || 1;
  const dueDays = pc.dueDays || 7;
  const aiLimit = (ctx && ctx.limit) || makeLimit({ prefix: 'petnest_ai_', max: 20 });
  const isPro = () => Boolean(ctx && ctx.pro && ctx.pro.isPro && ctx.pro.isPro());
  const SPECIES = ['Dog', 'Cat', 'Rabbit', 'Bird', 'Fish', 'Other'];
  const TYPES = ['feeding', 'vaccine', 'weight', 'care'];
  const DAY = 86400000;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function isoDay(d) { const x = d ? new Date(d) : new Date(); return x.toISOString().slice(0, 10); }
  function todayISO() { return isoDay(new Date()); }
  function addDaysISO(iso, n) { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }

  /* ---------- data ---------- */
  async function listPets() {
    return (await ctx.db.getAll('pets')).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }
  async function addPet(rec) {
    const name = String(rec.name || '').trim();
    if (!name) return { ok: false, error: 'Enter a pet name.' };
    if (!isPro()) {
      const count = (await listPets()).length;
      if (count >= maxFreePets) return { ok: false, error: 'Free plan keeps one pet profile. Pro unlocks unlimited pets.' };
    }
    const id = await ctx.db.add('pets', {
      name,
      species: SPECIES.includes(rec.species) ? rec.species : 'Dog',
      breed: String(rec.breed || '').trim(),
      birthDate: String(rec.birthDate || '').trim(),
      colour: String(rec.colour || '').trim(),
      notes: String(rec.notes || '').trim(),
      createdAt: new Date().toISOString()
    });
    return { ok: true, id };
  }
  async function removePet(id) {
    await ctx.db.remove('pets', id);
    const all = await ctx.db.getAll('records');
    await Promise.all(all.filter((r) => String(r.petId) === String(id)).map((r) => ctx.db.remove('records', r.id)));
    return { ok: true };
  }
  async function allRecords() { return ctx.db.getAll('records'); }
  async function petRecords(petId) {
    return (await allRecords()).filter((r) => String(r.petId) === String(petId)).sort((a, b) => String(b.dateISO).localeCompare(String(a.dateISO)));
  }
  async function addRecord(rec) {
    const petId = String(rec.petId || '');
    if (!petId) return { ok: false, error: 'Choose a pet.' };
    const type = TYPES.includes(rec.type) ? rec.type : 'feeding';
    const value = String(rec.value || '').trim();
    if (!value) return { ok: false, error: 'Enter a ' + type + ' value or name.' };
    let dueISO = String(rec.dueISO || '').trim();
    if (dueISO && !/^\d{4}-\d{2}-\d{2}$/.test(dueISO)) dueISO = '';
    const id = await ctx.db.add('records', {
      petId, type,
      dateISO: /^\d{4}-\d{2}-\d{2}$/.test(String(rec.dateISO || '')) ? rec.dateISO : todayISO(),
      value,
      note: String(rec.note || '').trim(),
      dueISO,
      createdAt: new Date().toISOString()
    });
    return { ok: true, id };
  }
  async function removeRecord(id) { await ctx.db.remove('records', id); return { ok: true }; }

  /* ---------- due soon ---------- */
  async function dueSoon() {
    const today = todayISO();
    const horizon = addDaysISO(today, dueDays);
    const rows = [];
    for (const r of await allRecords()) {
      if (!r.dueISO) continue;
      if (r.dueISO >= today && r.dueISO <= horizon) rows.push({ record: r, daysLeft: Math.round((Date.parse(r.dueISO) - Date.parse(today)) / DAY) });
    }
    return rows.sort((a, b) => String(a.record.dueISO).localeCompare(String(b.record.dueISO)));
  }
  async function weightTrend(petId) {
    return (await petRecords(petId)).filter((r) => r.type === 'weight').slice().sort((a, b) => String(a.dateISO).localeCompare(String(b.dateISO)));
  }

  /* ---------- AI care tips (BYOK, no proxy) ---------- */
  function recentText(pets, records) {
    const byPet = {};
    for (const p of pets) byPet[String(p.id)] = p;
    const lines = pets.map((p) => {
      const recs = records.filter((r) => String(r.petId) === String(p.id)).sort((a, b) => String(b.dateISO).localeCompare(String(a.dateISO))).slice(0, 12);
      const rl = recs.map((r) => (r.dateISO || '') + ' ' + r.type + (r.value ? '=' + r.value : '') + (r.dueISO ? ' due=' + r.dueISO : '') + (r.note ? ' (' + r.note + ')' : '')).join(' | ');
      return p.name + ' (' + p.species + (p.breed ? ', ' + p.breed : '') + (p.birthDate ? ', born ' + p.birthDate : '') + '): ' + (rl || 'no records yet');
    });
    return 'Pet profiles and care records (most recent first):\n' + (lines.join('\n') || 'no pets yet');
  }
  async function generateTips(opts) {
    opts = opts || {};
    if (!isPro() && aiLimit.remaining() === 0) {
      return { ok: false, error: 'Free plan AI care tips are used up this month (up to ~' + aiLimit.max + '). Pro removes the limit.' };
    }
    const pets = await listPets();
    const records = await allRecords();
    const input = recentText(pets, records);
    const apiKey = (ctx.settings && ctx.settings.getKey()) || '';
    const r = await ctx.gemini.extract(input, { mock: !!opts.mock, apiKey, provider: 'gemini' });
    if (!r.ok) return { ok: false, error: r.error || 'AI request failed.' };
    if (!isPro()) aiLimit.recordUsage();
    return { ok: true, data: r.data };
  }

  /* ---------- CSV export (Pro) ---------- */
  async function csvExport() {
    if (!isPro()) return { ok: false, error: 'CSV export is a Pro feature. Upgrade to Pro to export your care log.' };
    const pets = await listPets();
    const nameOf = {};
    pets.forEach((p) => { nameOf[String(p.id)] = p.name; });
    const lines = ['pet,type,date,value,due,note'];
    for (const r of (await allRecords()).slice().sort((a, b) => String(a.dateISO).localeCompare(String(b.dateISO)))) {
      lines.push([nameOf[String(r.petId)] || String(r.petId), r.type, r.dateISO || '', r.value || '', r.dueISO || '', r.note || ''].map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'petnest-care-log.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return { ok: true, count: (await allRecords()).length, file: 'petnest-care-log.csv' };
  }

  /* ---------- UI ---------- */
  async function render(el) {
    const api = el.__api;
    const pets = await listPets();
    const monthLeft = aiLimit.remaining();
    const petSel = pets.length
      ? pets.map((p) => '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>').join('')
      : '<option value="">No pets yet</option>';
    const today = todayISO();

    el.innerHTML =
      '<div class="panel"><h2>Add a pet</h2>' +
      '<div class="grid">' +
      '<label><span>Name</span><input data-x="name" maxlength="40" placeholder="Max" /></label>' +
      '<label><span>Species</span><select data-x="species">' + SPECIES.map((s) => '<option value="' + s + '">' + s + '</option>').join('') + '</select></label>' +
      '<label><span>Breed</span><input data-x="breed" maxlength="40" placeholder="Labrador" /></label>' +
      '<label><span>Birth date</span><input data-x="birthDate" type="date" /></label>' +
      '<label><span>Colour</span><input data-x="colour" maxlength="20" placeholder="Golden" /></label>' +
      '<label><span>Notes</span><input data-x="notes" maxlength="120" placeholder="Anything to remember" /></label>' +
      '</div>' +
      '<div class="row"><button class="primary" data-x="add">Add pet</button>' +
      '<button class="ghost" data-x="exp">Export CSV (Pro)</button></div>' +
      '<p class="muted small" data-x="notice"></p>' +
      '</div>' +
      '<div class="panel"><h2>Your pets</h2><div class="list" data-x="pets"></div>' +
      '<p class="muted small">Free plan: one pet profile, unlimited records and reminders, plus up to ~' + aiLimit.max + ' AI care tips per month. Pro unlocks unlimited pets and CSV export.</p>' +
      '</div>' +
      '<div class="panel"><h2>Log a care record</h2>' +
      '<div class="grid">' +
      '<label><span>Pet</span><select data-x="pet">' + petSel + '</select></label>' +
      '<label><span>Type</span><select data-x="type">' + TYPES.map((t) => '<option value="' + t + '">' + t + '</option>').join('') + '</select></label>' +
      '<label><span>Value / name</span><input data-x="value" maxlength="60" placeholder="e.g. 12.4 kg or Rabies" /></label>' +
      '<label><span>Date</span><input data-x="date" type="date" value="' + today + '" /></label>' +
      '<label><span>Next due (optional)</span><input data-x="due" type="date" /></label>' +
      '<label><span>Note</span><input data-x="note" maxlength="120" placeholder="Optional note" /></label>' +
      '</div>' +
      '<div class="row"><button class="primary" data-x="addrec">Add record</button></div>' +
      '<p class="muted small" data-x="notice2"></p>' +
      '<div class="list" data-x="recs"></div>' +
      '</div>' +
      '<div class="panel"><h2>Due soon</h2><div class="list" data-x="due"></div>' +
      '<p class="muted small">Next-due dates you set on records, within the next ' + dueDays + ' days.</p>' +
      '</div>' +
      '<div class="panel"><h2>AI care tips</h2>' +
      '<p class="muted small">Uses your own Gemini key, sent directly from your browser to the provider. We are not in the middle. ' + (isPro() ? 'Pro: unlimited tips.' : 'Free: up to ~' + aiLimit.max + ' per month, ' + monthLeft + ' left.') + '</p>' +
      '<div class="row"><button class="ghost" data-x="tips">Generate tips</button>' +
      '<button class="ghost" data-x="tipsmock">Preview (offline demo)</button></div>' +
      '<div data-x="tipsout" class="small"></div>' +
      '<p class="muted small">Tips are informational only and are not veterinary advice. If your pet seems unwell, contact your vet.</p>' +
      '</div>';

    function q(s) { return el.querySelector(s); }

    async function renderPets() {
      const list = await listPets();
      const box = q('[data-x="pets"]');
      if (!list.length) { box.innerHTML = '<p class="muted">No pets yet. Add one above to start your care log.</p>'; return; }
      box.innerHTML = list.map((p) =>
        '<div class="item"><b>' + esc(p.name) + '</b> <span class="muted small">(' + esc(p.species) + (p.breed ? ', ' + esc(p.breed) : '') + (p.birthDate ? ', born ' + esc(p.birthDate) : '') + ')</span>' +
        '<span class="grow"></span><button class="ghost" data-del="' + esc(p.id) + '">Delete</button></div>').join('');
      box.querySelectorAll('[data-del]').forEach((b) => {
        b.addEventListener('click', async () => {
          const p = (await listPets()).find((x) => String(x.id) === String(b.dataset.del));
          if (p && window.confirm('Delete the pet "' + p.name + '" and all of its records?')) { await api.removePet(p.id); await render(el); }
        });
      });
    }
    async function renderRecs() {
      const box = q('[data-x="recs"]');
      const petSelEl = q('[data-x="pet"]');
      const pid = petSelEl.value;
      if (!pid) { box.innerHTML = '<p class="muted">Add a pet to log records.</p>'; return; }
      const recs = await petRecords(pid);
      if (!recs.length) { box.innerHTML = '<p class="muted">No records for this pet yet.</p>'; return; }
      box.innerHTML = recs.map((r) =>
        '<div class="item"><b>' + esc(r.type) + '</b> <span class="muted small">' + esc(r.dateISO || '') + (r.value ? ' - ' + esc(r.value) : '') + (r.dueISO ? ' (due ' + esc(r.dueISO) + ')' : '') + (r.note ? ' - ' + esc(r.note) : '') + '</span>' +
        '<span class="grow"></span><button class="ghost" data-delr="' + esc(r.id) + '">Delete</button></div>').join('');
      box.querySelectorAll('[data-delr]').forEach((b) => {
        b.addEventListener('click', async () => { await api.removeRecord(Number(b.dataset.delr)); await render(el); });
      });
    }
    async function renderDue() {
      const box = q('[data-x="due"]');
      const due = await dueSoon();
      if (!due.length) { box.innerHTML = '<p class="muted">Nothing due in the next ' + dueDays + ' days. Set a next-due date on a record to see it here.</p>'; return; }
      const pName = {};
      (await listPets()).forEach((p) => { pName[String(p.id)] = p.name; });
      box.innerHTML = due.map((d) => '<div class="item"><b>' + esc(pName[String(d.record.petId)] || '?') + '</b> <span class="muted small">' + esc(d.record.type) + ' ' + esc(d.record.value) + ' due ' + esc(d.record.dueISO) + ' (' + (d.daysLeft === 0 ? 'today' : 'in ' + d.daysLeft + 'd') + ')</span></div>').join('');
    }
    function renderTips(data) {
      q('[data-x="tipsout"]').innerHTML =
        '<p><b>' + esc(data.summary || '') + '</b></p>' +
        (data.watchFor && data.watchFor.length ? '<p><b>Watch for:</b></p><ul>' + data.watchFor.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ul>' : '') +
        (data.tips && data.tips.length ? '<p><b>Tips:</b></p><ul>' + data.tips.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ul>' : '') +
        '<p class="muted small">Informational only - not veterinary advice. Contact your vet for any health concern.</p>';
    }

    q('[data-x="add"]').addEventListener('click', async () => {
      const r = await api.addPet({ name: q('[data-x="name"]').value, species: q('[data-x="species"]').value, breed: q('[data-x="breed"]').value, birthDate: q('[data-x="birthDate"]').value, colour: q('[data-x="colour"]').value, notes: q('[data-x="notes"]').value });
      q('[data-x="notice"]').textContent = r.ok ? 'Pet added.' : r.error;
      if (r.ok) { q('[data-x="name"]').value = ''; q('[data-x="breed"]').value = ''; q('[data-x="colour"]').value = ''; }
      await render(el);
    });
    q('[data-x="addrec"]').addEventListener('click', async () => {
      const r = await api.addRecord({ petId: q('[data-x="pet"]').value, type: q('[data-x="type"]').value, value: q('[data-x="value"]').value, dateISO: q('[data-x="date"]').value, dueISO: q('[data-x="due"]').value, note: q('[data-x="note"]').value });
      q('[data-x="notice2"]').textContent = r.ok ? 'Record added.' : r.error;
      if (r.ok) { q('[data-x="value"]').value = ''; q('[data-x="note"]').value = ''; q('[data-x="due"]').value = ''; }
      await render(el);
    });
    q('[data-x="tips"]').addEventListener('click', async () => {
      const r = await api.generateTips({});
      if (r.ok) renderTips(r.data);
      else q('[data-x="tipsout"]').innerHTML = '<p class="muted small">' + esc(r.error || 'Tips failed.') + '</p>';
    });
    q('[data-x="tipsmock"]').addEventListener('click', async () => {
      const r = await api.generateTips({ mock: true });
      if (r.ok) renderTips(r.data);
      else q('[data-x="tipsout"]').innerHTML = '<p class="muted small">' + esc(r.error || 'Tips failed.') + '</p>';
    });
    q('[data-x="exp"]').addEventListener('click', async () => {
      const r = await api.csvExport();
      q('[data-x="notice"]').textContent = r.ok ? 'Exported ' + r.count + ' records to ' + r.file + '.' : r.error;
    });

    await renderPets();
    await renderRecs();
    await renderDue();
  }

  return {
    listPets, addPet, removePet, allRecords, petRecords, addRecord, removeRecord,
    dueSoon, weightTrend, generateTips, csvExport, render
  };
}

const VIEWS = {};
const $ = s => document.querySelector(s);
const cfg = window.CONFIG;
const sb = cfg.url && window.supabase ? supabase.createClient(cfg.url, cfg.key) : null;
let uid, db, session, tab = 'home', syncing = false, again = false;

const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids); return n;
};
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const openDB = name => {
  const r = indexedDB.open('nakshatra-' + name, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id' });
  return req(r);
};
const store = (mode, d = db) => d.transaction('items', mode).objectStore('items');
const all = (d = db) => req(store('readonly', d).getAll());
const put = (item, d = db) => req(store('readwrite', d).put(item));

async function save(item) {
  await put({ ...item, updated_at: new Date().toISOString(), dirty: true });
  await render(); sync();
}
const status = t => $('#status').textContent = t;

async function sync() {
  if (!sb) return status('Saved on this device only. Add Supabase keys to sync.');
  if (!session) return status('Saved on this device. Sign in to sync.');
  if (!navigator.onLine) return status('Offline. Changes will sync later.');
  if (syncing) { again = true; return; }
  syncing = true; status('Syncing…');
  try {
    // push
    const dirty = (await all()).filter(i => i.dirty);
    if (dirty.length) {
      const { error } = await sb.from('items').upsert(
        dirty.map(({ dirty, server_at, ...i }) => ({ ...i, user_id: uid })),
        { onConflict: 'user_id,id' });
      if (error) throw error;
      for (const sent of dirty) {
        const now = await req(store('readonly').get(sent.id));
        if (now.updated_at === sent.updated_at) await put({ ...now, dirty: false });
      }
    }
    // pull, with a 1 minute overlap so nothing slips through
    const key = 'cursor-' + uid;
    let cursor = localStorage.getItem(key) || '1970-01-01T00:00:00Z';
    const since = new Date(Math.max(0, Date.parse(cursor) - 60000)).toISOString();
    for (let from = 0; ; from += 500) {
      const { data, error } = await sb.from('items').select('*')
        .gte('server_at', since).order('server_at').order('id').range(from, from + 499);
      if (error) throw error;
      for (const { user_id, ...r } of data) {
        const mine = await req(store('readonly').get(r.id));
        if (!mine || Date.parse(r.updated_at) >= Date.parse(mine.updated_at)) await put({ ...r, dirty: false });
        cursor = r.server_at;
      }
      if (data.length < 500) break;
    }
    localStorage.setItem(key, cursor);
    status('All synced');
    await render();
  } catch (e) {
    status('Sync failed, your changes are safe here: ' + e.message);
  } finally {
    syncing = false;
    if (again) { again = false; sync(); }
  }
}

const day = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const make = (type, data, id = crypto.randomUUID()) => save({ id, type, data, deleted: false });
const rupees = n => '₹' + n.toLocaleString('en-IN');
const field = (id, placeholder, props = {}) => el('input', { id, className: 'draft', placeholder, ariaLabel: placeholder, ...props });
const del = item => el('button', { textContent: '✕', ariaLabel: 'Delete', onclick: () => save({ ...item, deleted: true }) });
const row = (...kids) => el('div', { className: 'row' }, ...kids);
const btn = (textContent, onclick, className = '') => el('button', { textContent, onclick, className });
function onEnter(input, fn) {
  input.onkeydown = e => { if (e.key === 'Enter') fn(); };
}
function streak(days) {
  const d = new Date(); let n = 0;
  if (!days.includes(day(d))) d.setDate(d.getDate() - 1);
  while (days.includes(day(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

let healthQueue = Promise.resolve();
let openQ = null, shown = null, cafeDate = null;
const LABEL = { astronomy: 'Astronomy', report: 'PDF report', interview: 'Interview bank', certs: 'Certifications', resumes: 'Resume versions', cafe: 'Sajay’s Café', sap: 'SAP SD', cards: 'Flashcards', jobs: 'Job applications' };
const BUDGET = '00000000-0000-4000-8002-000000000000';
const MORE = ['focus', 'cafe', 'planet', 'reading', 'cards', 'sap', 'jobs', 'journal', 'goals', 'calendar', 'trackers', 'settings'];
const cap = t => t[0].toUpperCase() + t.slice(1);
const pick = (id, options) => el('select', { id, className: 'draft', ariaLabel: id }, ...options.map(o => el('option', { value: o, textContent: cap(o) })));
// next date on or after today for a one-off, monthly or yearly event
function nextDate({ date, repeat }) {
  if (repeat === 'never') return date;
  const [y, m, d] = date.split('-').map(Number), step = repeat === 'monthly' ? 1 : 12;
  for (let k = 0; ; k += step) {
    const last = new Date(y, m + k, 0).getDate();
    const next = day(new Date(y, m - 1 + k, Math.min(d, last)));
    if (next >= day()) return next;
  }
}

const STAGES = ['Barren rock', 'Atmosphere', 'Oceans', 'Vegetation', 'Civilisation', 'Future cities'];
// XP is worked out from your entries, so it syncs with no extra tables
function score(all) {
  const live = all.filter(i => !i.deleted), of = t => live.filter(i => i.type === t);
  const n = {
    tasks: all.filter(i => i.type === 'task' && i.data.done).length,
    habits: of('habit').reduce((a, h) => a + h.data.days.length, 0),
    journal: of('journal').length,
    steps: of('goal').reduce((a, g) => a + g.data.steps.filter(x => x.done).length, 0),
    logs: of('tracker').reduce((a, t) => a + Object.values(t.data.log).filter(Boolean).length, 0),
    water: of('day').filter(d => d.data.water >= 2000).length,
    books: of('book').filter(b => b.data.page >= b.data.total).length,
    reviews: of('card').reduce((a, c) => a + c.data.reviews, 0),
    topics: of('topic').filter(t => t.data.status === 'Confident').length
  };
  const xp = n.tasks * 10 + n.habits * 5 + n.journal * 10 + n.steps * 20 + n.logs * 5 + n.water * 10 + n.books * 20 + n.reviews * 2 + n.topics * 10 + of('focus').length * 10 + of('workout').length * 10;
  const badges = [
    ['First star: finish a task', n.tasks >= 1], ['Task hero: finish 50 tasks', n.tasks >= 50],
    ['Consistent: 30 habit ticks', n.habits >= 30], ['Reflective: 7 journal entries', n.journal >= 7],
    ['Climber: 10 milestones', n.steps >= 10], ['Hydrated: 2 L on 7 days', n.water >= 7]
  ];
  return { xp, level: Math.floor(xp / 100) + 1, badges };
}
// drawn from fixed numbers only, never from typed text
function planet(level) {
  const has = n => level >= n ? '' : 'display:none';
  const box = el('div', { className: 'planet' });
  box.innerHTML = `<svg viewBox="0 0 120 120" role="img" aria-label="Your planet at level ${level}">
    <circle cx="60" cy="60" r="52" fill="#7fd4ff" opacity=".25" style="${has(2)}"/>
    <circle cx="60" cy="60" r="42" fill="${level >= 3 ? '#2477c9' : '#8b7d73'}"/>
    <g fill="#6f625a" style="${level >= 3 ? 'display:none' : ''}"><circle cx="45" cy="48" r="8"/><circle cx="74" cy="72" r="11"/></g>
    <path d="M32 40q20-18 34-4t-8 22q-24 8-26-18zM66 72q22-12 28 2-10 24-28 22z" fill="${level >= 4 ? '#43a867' : '#b59a72'}" style="${has(3)}"/>
    <g fill="#ffd966" style="${has(5)}"><path d="M44 42h4v10h-4zM50 36h5v16h-5zM74 78h4v10h-4zM80 74h5v14h-5z"/></g>
    <ellipse cx="60" cy="60" rx="58" ry="16" fill="none" stroke="#ffc857" stroke-width="2" transform="rotate(-18 60 60)" style="${has(6)}"/>
  </svg>`;
  return box;
}

// brings back missing or deleted entries; newer edits are kept
async function restore(file) {
  try {
    const list = JSON.parse(await file.text());
    if (!Array.isArray(list) || !list.every(i => i && typeof i.id === 'string' && typeof i.type === 'string' && i.data && typeof i.data === 'object'))
      throw new Error('not a Nakshatra backup');
    let n = 0;
    for (const { id, type, data, updated_at } of list) {
      const mine = await req(store('readonly').get(id));
      if (mine && !mine.deleted && !(Date.parse(updated_at) > Date.parse(mine.updated_at))) continue;
      await put({ id, type, data, deleted: false, dirty: true, updated_at: new Date().toISOString() });
      n++;
    }
    await render(); await sync();
    status(`Restored ${n} entries`);
  } catch (e) { status('Restore failed: ' + e.message); }
}

const clock = end => {
  const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
// the end time is stored, so the timer survives switching tabs or reloading
setInterval(() => {
  const end = localStorage.getItem('focusEnd');
  if (!end || !db) return;
  if (Date.now() < end) { const c = $('#clock'); if (c) c.textContent = clock(end); return; }
  localStorage.removeItem('focusEnd');
  make('focus', { date: day(), minutes: 25, at: Date.now() });
  status('Focus session done. Take a break!');
}, 1000);

const PREFS = '00000000-0000-4000-8003-000000000000';
const SECTIONS = ['tasks', 'habits', 'health', 'money', 'cafe', 'planet', 'focus', 'reading', 'cards', 'sap', 'jobs', 'journal', 'goals', 'calendar', 'trackers', 'notes', 'shopping', 'travel', 'projects', 'review', 'interview', 'resumes', 'certs', 'watchlist', 'vehicles', 'astronomy', 'photography', 'report'];
const THEMES = ['cosmic', 'aurora', 'sakura', 'amoled', 'paper', 'forest', 'ocean', 'monsoon', 'coffee', 'cyberpunk', 'sunset', 'midnight'];
const COLORS = { bg: 'Background', card: 'Cards', ink: 'Text', accent: 'Accent' };
let prefsQueue = Promise.resolve();
const savePrefs = change => prefsQueue = prefsQueue.then(async () => {
  const old = (await req(store('readonly').get(PREFS)))?.data || {};
  await make('prefs', { ...old, ...change, at: 0 }, PREFS);
});
function applyLook(p) {
  const root = document.documentElement, custom = p.theme === 'custom' && p.colors;
  setTheme(p.theme || localStorage.getItem('theme') || 'cosmic');
  for (const k of [...Object.keys(COLORS), 'mute']) root.style.removeProperty('--' + k);
  if (custom) for (const k of [...Object.keys(COLORS), 'mute']) root.style.setProperty('--' + k, p.colors[k === 'mute' ? 'ink' : k]);
  root.style.setProperty('--radius', p.corners === 'square' ? '2px' : p.corners === 'pill' ? '28px' : '12px');
  document.body.style.fontFamily = { serif: 'Georgia, serif', mono: 'ui-monospace, monospace' }[p.font] || '';
}

async function render() {
  // keep half-typed text when a background sync redraws
  const everything = await all(), items = everything.filter(i => !i.deleted);
  const { xp, level, badges } = score(everything);
  const stage = STAGES[Math.min(level, STAGES.length) - 1];
  const of = type => items.filter(i => i.type === type).sort((a, b) => a.data.at - b.data.at);
  const tasks = of('task'), habits = of('habit'), today = day();
  const dayId = '00000000-0000-4000-8000-0000' + today.replaceAll('-', '');
  const health = items.find(i => i.id === dayId)?.data || { water: 0, steps: 0, sleep: 0, mood: '', at: Date.now() };
  const setHealth = change => healthQueue = healthQueue.then(async () => {
    // read the latest saved values, so quick taps don't overwrite each other
    const saved = await req(store('readonly').get(dayId));
    const now = saved && !saved.deleted ? saved.data : health;
    await make('day', { ...now, ...(typeof change === 'function' ? change(now) : change) }, dayId);
  });
  const money = of('money').filter(m => m.data.date.startsWith(today.slice(0, 7)));
  const sum = kind => money.filter(m => m.data.kind === kind).reduce((n, m) => n + m.data.amount, 0);
  const view = $('#view'), out = [];
  const upcoming = of('event').map(e => ({ e, on: nextDate(e.data) })).filter(x => x.on >= today).sort((a, b) => a.on.localeCompare(b.on));
  const title = t => out.push(el('h1', { textContent: t }));
  const adder = (input, add) => { onEnter(input, add); out.push(row(input, btn('Add', add, 'primary'))); };
  const text = (input, fn) => () => { const v = input.value.trim(); if (v) { input.value = ''; fn(v); } };
  const prefs = items.find(i => i.id === PREFS)?.data || {};
  applyLook(prefs);
  // saved order first, then any section added by a later update
  const order = [...(prefs.order || []).filter(x => SECTIONS.includes(x)), ...SECTIONS.filter(x => !(prefs.order || []).includes(x))];
  const hidden = prefs.hidden || [], shownSections = order.filter(x => !hidden.includes(x));
  const bar = ['home', ...shownSections.slice(0, 4), 'more'];
  $('nav').replaceChildren(...bar.map(t => btn(LABEL[t] || cap(t), () => { tab = t; render(); },
    t === tab || (t === 'more' && !bar.includes(tab)) ? 'on' : '')));

  const show = VIEWS[tab] || VIEWS.settings;
  show({ items, everything, xp, level, badges, stage, of, tasks, habits, today, dayId, health, setHealth, money, sum, upcoming, prefs, order, hidden, shownSections, out, title, adder, text });
  const drafts = [...document.querySelectorAll('.draft')].map(i => [i.id, i.value]);
  const focused = document.activeElement?.id;
  view.replaceChildren(...out);
  for (const [id, v] of drafts) { const i = document.getElementById(id); if (i && (v || id === focused)) i.value = v; }
  if (focused) document.getElementById(focused)?.focus();
  $('#quick')?.oninput?.();
}
const setTheme = n => { document.documentElement.dataset.theme = n; localStorage.setItem('theme', n); };


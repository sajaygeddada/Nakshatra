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
const MORE = ['planet', 'journal', 'goals', 'calendar', 'trackers', 'settings'];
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
    water: of('day').filter(d => d.data.water >= 2000).length
  };
  const xp = n.tasks * 10 + n.habits * 5 + n.journal * 10 + n.steps * 20 + n.logs * 5 + n.water * 10;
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
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === (MORE.includes(tab) ? 'more' : tab)));

  if (tab === 'home') {
    const stars = [...tasks.map(t => t.data.done), ...habits.map(h => h.data.days.includes(today))];
    const sky = el('div', { className: 'sky' });
    stars.slice(-27).forEach((lit, i) => {
      const s = el('span', { className: 'star' + (lit ? ' lit' : '') });
      s.style.left = (i * 37 + 8) % 92 + '%'; s.style.top = (i * 53 + 20) % 85 + '%';
      sky.append(s);
    });
    title('Your sky');
    if (sb && !session) out.push(btn('Sign in with Google', () =>
      sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } }), 'primary'));
    sky.append(planet(level));
    out.push(sky, el('p', {}, el('strong', { textContent: `Level ${level}: ${stage}, ${xp} XP` })),
      el('progress', { max: 100, value: xp % 100 }), el('p', { textContent: stars.length ? `${stars.filter(Boolean).length} of ${stars.length} stars lit` : 'Add a task or habit to place your first star.' }),
      el('p', { textContent: `Water ${health.water} ml, steps ${health.steps}, spent this month ${rupees(sum('expense'))}` }));
    upcoming.slice(0, 3).forEach(({ e, on }) => out.push(el('p', { textContent: `${on}: ${e.data.text}` })));
  } else if (tab === 'tasks') {
    title('Tasks');
    const i = field('new-task', 'New task');
    adder(i, text(i, v => make('task', { text: v, done: false, at: Date.now() })));
    tasks.forEach(t => out.push(el('div', { className: 'row' + (t.data.done ? ' done' : '') },
      btn((t.data.done ? '★ ' : '☆ ') + t.data.text, () => save({ ...t, data: { ...t.data, done: !t.data.done } }), 'text'), del(t))));
  } else if (tab === 'habits') {
    title('Habits');
    const i = field('new-habit', 'New habit');
    adder(i, text(i, v => make('habit', { text: v, days: [], at: Date.now() })));
    habits.forEach(h => {
      const done = h.data.days.includes(today);
      const days = done ? h.data.days.filter(d => d !== today) : [...h.data.days, today];
      out.push(row(btn(`${done ? '★' : '☆'} ${h.data.text} (streak ${streak(h.data.days)})`,
        () => save({ ...h, data: { ...h.data, days } }), 'text'), del(h)));
    });
  } else if (tab === 'health') {
    title('Health today');
    out.push(el('p', { textContent: `Water: ${health.water} ml` }),
      row(btn('−250', () => setHealth(h => ({ water: Math.max(0, h.water - 250) }))),
        btn('+250 ml', () => setHealth(h => ({ water: h.water + 250 })), 'primary')));
    for (const [key, label] of [['steps', 'Steps'], ['sleep', 'Sleep hours']]) {
      const i = field(key, label, { type: 'number', min: 0, value: health[key] || '' });
      const set = () => setHealth({ [key]: Math.max(0, Number(i.value) || 0) });
      onEnter(i, set);
      out.push(el('p', { textContent: label }), row(i, btn('Save', set)));
    }
    out.push(el('p', { textContent: 'Mood' }), row(...['😣', '🙁', '😐', '🙂', '😄'].map(m =>
      btn(m, () => setHealth({ mood: m }), health.mood === m ? 'primary' : ''))));
  } else if (tab === 'money') {
    title('Money this month');
    out.push(el('p', { textContent: `Income ${rupees(sum('income'))}, spent ${rupees(sum('expense'))}, left ${rupees(sum('income') - sum('expense'))}` }));
    const amount = field('amount', 'Amount', { type: 'number', min: 0 });
    const note = field('note', 'What for?');
    const add = kind => () => {
      const n = Number(amount.value); if (!(n > 0)) return;
      const data = { kind, amount: n, text: note.value.trim() || kind, date: today, at: Date.now() };
      amount.value = note.value = ''; make('money', data);
    };
    out.push(row(amount), row(note), row(btn('Add expense', add('expense'), 'primary'), btn('Add income', add('income'))));
    money.reverse().forEach(m => out.push(row(el('span', { className: 'text',
      textContent: `${m.data.text}: ${m.data.kind === 'income' ? '+' : '−'}${rupees(m.data.amount)}` }), del(m))));
  } else if (tab === 'journal') {
    title('Journal');
    const i = field('entry', 'Something about today');
    adder(i, text(i, v => make('journal', { text: v, date: today, at: Date.now() })));
    of('journal').reverse().forEach(j => out.push(row(el('span', { className: 'text', textContent: `${j.data.date}: ${j.data.text}` }), del(j))));
  } else if (tab === 'planet') {
    title('My planet');
    out.push(el('div', { className: 'sky' }, planet(level)),
      el('p', { textContent: `Level ${level}: ${stage}. ${100 - xp % 100} XP to level ${level + 1}.` }),
      el('progress', { max: 100, value: xp % 100 }),
      el('p', { textContent: 'Task 10 XP, habit 5, journal 10, milestone 20, tracker log 5, 2 L water 10.' }),
      ...badges.map(([name, got]) => el('p', { textContent: (got ? '🏆 ' : '🔒 ') + name })));
  } else if (tab === 'more') {
    title('More');
    out.push(...MORE.map(t => row(btn(cap(t), () => { tab = t; render(); }, 'text'))));
  } else if (tab === 'goals') {
    title('Goals');
    const i = field('new-goal', 'New goal');
    adder(i, text(i, v => make('goal', { text: v, steps: [], at: Date.now() })));
    of('goal').forEach(g => {
      const steps = g.data.steps, pct = steps.length ? Math.round(100 * steps.filter(x => x.done).length / steps.length) : 0;
      const update = next => save({ ...g, data: { ...g.data, steps: next } });
      out.push(row(el('strong', { className: 'text', textContent: `${g.data.text}: ${pct}%` }), del(g)),
        el('progress', { max: 100, value: pct }));
      steps.forEach((x, n) => out.push(row(btn((x.done ? '★ ' : '☆ ') + x.text,
        () => update(steps.map((y, k) => k === n ? { ...y, done: !y.done } : y)), 'text'))));
      const m = field('step-' + g.id, 'Add a milestone');
      adder(m, text(m, v => update([...steps, { text: v, done: false }])));
    });
  } else if (tab === 'calendar') {
    title('Calendar');
    const name = field('event-name', 'Event, bill or birthday');
    const date = field('event-date', 'Date', { type: 'date', value: today });
    const repeat = pick('repeat', ['never', 'monthly', 'yearly']);
    const add = () => {
      const v = name.value.trim(); if (!v || !date.value) return;
      name.value = '';
      make('event', { text: v, date: date.value, repeat: repeat.value, at: Date.now() });
    };
    onEnter(name, add);
    out.push(row(name), row(date, repeat), row(btn('Add', add, 'primary')));
    upcoming.forEach(({ e, on }) => out.push(row(el('span', { className: 'text', textContent: `${on}: ${e.data.text}` }), del(e))));
  } else if (tab === 'trackers') {
    title('My trackers');
    const name = field('tracker-name', 'Track anything, e.g. Pages read');
    const kind = pick('kind', ['number', 'check', 'text']);
    const add = text(name, v => make('tracker', { text: v, kind: kind.value, log: {}, at: Date.now() }));
    onEnter(name, add);
    out.push(row(name), row(kind, btn('Create', add, 'primary')));
    of('tracker').forEach(t => {
      const { log, kind } = t.data, now = log[today];
      const set = v => save({ ...t, data: { ...t.data, log: { ...log, [today]: v } } });
      out.push(row(el('strong', { className: 'text', textContent: t.data.text }), del(t)));
      if (kind === 'check') out.push(row(btn(now ? '★ Done today' : '☆ Mark done', () => set(!now), 'text')));
      else {
        const i = field('log-' + t.id, 'Today', { type: kind, value: now ?? '' });
        const keep = () => { if (i.value !== '') set(kind === 'number' ? Number(i.value) : i.value); };
        onEnter(i, keep);
        out.push(row(i, btn('Save', keep)));
      }
      const past = Object.keys(log).filter(d => d < today).sort().slice(-5);
      if (past.length) out.push(el('p', { textContent: past.map(d => `${d.slice(5)}: ${log[d]}`).join(', ') }));
    });
  } else {
    title('Settings');
    out.push(el('div', { className: 'themes' }, ...['cosmic', 'aurora', 'sakura', 'amoled', 'paper'].map(n =>
      btn(n[0].toUpperCase() + n.slice(1), () => setTheme(n)))),
      el('p', {}, btn('Export backup', () => el('a', { download: 'nakshatra-backup.json',
        href: URL.createObjectURL(new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' })) }).click())));
    if (sb) out.push(btn(session ? 'Sign out' : 'Sign in with Google', async () => {
      if (!session) return sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } });
      if ((await all()).some(i => i.dirty)) return status('Sync your changes before signing out.');
      await sb.auth.signOut(); localStorage.removeItem('uid'); location.reload();
    }, 'primary'));
  }
  const drafts = [...document.querySelectorAll('.draft')].map(i => [i.id, i.value]);
  const focused = document.activeElement?.id;
  view.replaceChildren(...out);
  for (const [id, v] of drafts) { const i = document.getElementById(id); if (i && (v || id === focused)) i.value = v; }
  if (focused) document.getElementById(focused)?.focus();
}
const setTheme = n => { document.documentElement.dataset.theme = n; localStorage.setItem('theme', n); };

(async () => {
  setTheme(localStorage.getItem('theme') || 'cosmic');
  if (sb) session = (await sb.auth.getSession()).data.session;
  uid = session?.user.id || localStorage.getItem('uid') || 'local';
  db = await openDB(uid);
  if (session) {
    localStorage.setItem('uid', uid);
    // move anything made before signing in into this account
    const guest = await openDB('local');
    for (const i of await all(guest)) {
      await put({ ...i, dirty: true });
      await req(store('readwrite', guest).delete(i.id));
    }
  }
  document.querySelectorAll('nav button').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(); });
  await render(); sync();
  addEventListener('online', sync);
  addEventListener('offline', sync);
  document.addEventListener('visibilitychange', () => document.hidden || sync());
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();

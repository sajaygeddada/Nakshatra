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

async function render() {
  // keep what you're typing when a background sync redraws
  const typed = $('#new')?.value, focused = document.activeElement?.id === 'new';
  const items = (await all()).filter(i => !i.deleted);
  const tasks = items.filter(i => i.type === 'task').sort((a, b) => a.data.at - b.data.at);
  const view = $('#view'); view.replaceChildren();
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  if (tab === 'home') {
    const done = tasks.filter(t => t.data.done).length;
    const sky = el('div', { className: 'sky' });
    tasks.slice(0, 27).forEach((t, i) => {
      const s = el('span', { className: 'star' + (t.data.done ? ' lit' : '') });
      s.style.left = (i * 37 + 8) % 92 + '%'; s.style.top = (i * 53 + 20) % 85 + '%';
      sky.append(s);
    });
    view.append(el('h1', { textContent: 'Your sky' }), sky,
      el('p', { textContent: tasks.length ? `${done} of ${tasks.length} stars lit` : 'Add a task to place your first star.' }));
  } else if (tab === 'tasks') {
    const input = el('input', { id: 'new', placeholder: 'New task', ariaLabel: 'New task', value: typed || '' });
    const add = () => {
      const text = input.value.trim(); if (!text) return;
      input.value = '';
      save({ id: crypto.randomUUID(), type: 'task', data: { text, done: false, at: Date.now() }, deleted: false });
    };
    input.onkeydown = e => e.key === 'Enter' && add();
    view.append(el('h1', { textContent: 'Tasks' }),
      el('div', { className: 'row' }, input, el('button', { className: 'primary', textContent: 'Add', onclick: add })));
    tasks.forEach(t => view.append(el('div', { className: 'row' + (t.data.done ? ' done' : '') },
      el('button', { className: 'text', textContent: (t.data.done ? '★ ' : '☆ ') + t.data.text,
        onclick: () => save({ ...t, data: { ...t.data, done: !t.data.done } }) }),
      el('button', { textContent: '✕', ariaLabel: 'Delete task', onclick: () => save({ ...t, deleted: true }) }))));
    if (focused) input.focus();
  } else {
    const themes = el('div', { className: 'themes' }, ...['cosmic', 'aurora', 'sakura', 'amoled', 'paper'].map(n =>
      el('button', { textContent: n[0].toUpperCase() + n.slice(1), onclick: () => setTheme(n) })));
    view.append(el('h1', { textContent: 'Settings' }), themes,
      el('p', {}, el('button', { textContent: 'Export backup', onclick: () => {
        const a = el('a', { download: 'nakshatra-backup.json',
          href: URL.createObjectURL(new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' })) });
        a.click();
      } })));
    if (sb) view.append(el('button', { className: 'primary', textContent: session ? 'Sign out' : 'Sign in with Google',
      onclick: async () => {
        if (!session) return sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } });
        if ((await all()).some(i => i.dirty)) return status('Sync your changes before signing out.');
        await sb.auth.signOut(); localStorage.removeItem('uid'); location.reload();
      } }));
  }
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

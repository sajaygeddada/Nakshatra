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
  await render(); sync();
  addEventListener('online', sync);
  addEventListener('offline', sync);
  document.addEventListener('visibilitychange', () => document.hidden || sync());
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();

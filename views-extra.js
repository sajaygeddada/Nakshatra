const WIDGETS = { quick: 'Quick add and search', bills: 'Bill alerts', sky: 'Sky and planet', xp: 'Level and stars', summary: 'Daily summary', stock: 'Low stock', upcoming: 'Upcoming events' };
const widgetOrder = p => [...(p.widgets || []).filter(k => WIDGETS[k]), ...Object.keys(WIDGETS).filter(k => !(p.widgets || []).includes(k))];

VIEWS.vehicles = ctx => {
  const { of, out, title, adder, text, today } = ctx;
  title('Vehicles');
  const i = field('vehicle', 'Vehicle name');
  adder(i, text(i, v => make('vehicle', { text: v, renews: '', log: [], at: Date.now() })));
  of('vehicle').forEach(x => {
    const { log, renews } = x.data, update = change => save({ ...x, data: { ...x.data, ...change } });
    const date = field('renews-' + x.id, 'Insurance renewal', { type: 'date', value: renews });
    date.onchange = () => update({ renews: date.value });
    const note = field('vnote-' + x.id, 'Fuel, service, repair, km'), cost = field('vcost-' + x.id, '₹', { type: 'number', min: 0 });
    const soon = renews && (Date.parse(renews) - Date.parse(today)) / 86400000 <= 30;
    out.push(row(el('h2', { className: 'text', textContent: x.data.text }), del(x)),
      el('p', { textContent: `Insurance renewal${soon ? ' (due soon)' : ''}. Total spent: ${rupees(log.reduce((a, l) => a + l.cost, 0))}` }), row(date), row(note),
      row(cost, btn('Log', () => {
        const n = note.value.trim(); if (!n) return;
        const entry = { date: today, note: n, cost: Number(cost.value) || 0 };
        note.value = cost.value = ''; update({ log: [...log, entry] });
      })));
    log.slice(-5).reverse().forEach(l => out.push(el('p', { textContent: `${l.date}: ${l.note}, ${rupees(l.cost)}` })));
  });
};

VIEWS.astronomy = ctx => {
  const { of, out, title, today } = ctx;
  title('Astronomy log');
  const what = field('obs', 'What did you see? e.g. Jupiter'), notes = field('obs-notes', 'Telescope, sky, notes');
  out.push(row(what), row(notes, btn('Log', () => {
    const v = what.value.trim(); if (!v) return;
    const n = notes.value.trim(); what.value = notes.value = '';
    make('obs', { text: v, notes: n, date: today, at: Date.now() });
  }, 'primary')));
  of('obs').reverse().forEach(x => out.push(row(el('span', { className: 'text', textContent: `${x.data.date}: ${x.data.text}. ${x.data.notes}` }), del(x))));
};

VIEWS.photography = ctx => {
  const { of, out, title, adder, text } = ctx;
  title('Photography');
  const i = field('shoot', 'Shoot idea or gear');
  adder(i, text(i, v => make('shoot', { text: v, status: 'Planned', at: Date.now() })));
  const states = ['Planned', 'Shot', 'Edited', 'Gear'];
  of('shoot').reverse().forEach(x => out.push(row(btn(`${x.data.text}: ${x.data.status}`,
    () => save({ ...x, data: { ...x.data, status: states[(states.indexOf(x.data.status) + 1) % 4] } }), 'text'), del(x))));
};

let reportMonth = null;
VIEWS.report = ctx => {
  const { of, out, title, today } = ctx;
  const month = reportMonth || today.slice(0, 7), within = x => x.data.date?.startsWith(month);
  const add = (list, f) => list.reduce((a, x) => a + f(x.data), 0);
  title('Report: ' + month);
  const picker = el('input', { type: 'month', value: month, ariaLabel: 'Month' });
  picker.onchange = () => { reportMonth = picker.value; render(); };
  const money = of('money').filter(within), sales = of('sale').filter(within), costs = of('cost').filter(within);
  const sold = add(sales, d => d.cash + d.upi), spent = add(costs, d => d.amount);
  const lines = [
    ['Income', rupees(add(money.filter(m => m.data.kind === 'income'), d => d.amount))],
    ['Personal spending', rupees(add(money.filter(m => m.data.kind === 'expense'), d => d.amount))],
    ['Café sales', rupees(sold)], ['Café expenses', rupees(spent)], ['Café profit', rupees(sold - spent)],
    ['Habit ticks', of('habit').reduce((a, h) => a + h.data.days.filter(d => d.startsWith(month)).length, 0)],
    ['Workouts', of('workout').filter(within).length], ['Focus sessions', of('focus').filter(within).length]
  ];
  out.push(row(picker), el('table', {}, ...lines.map(([a, b]) => el('tr', {}, el('td', { textContent: a }), el('td', { textContent: b })))),
    row(btn('Print or save as PDF', () => print(), 'primary')));
};

// settings: home widgets, reminders, app lock
const baseSettings = VIEWS.settings;
VIEWS.settings = ctx => {
  baseSettings(ctx);
  const { out, prefs } = ctx, off = prefs.widgetsOff || [], order = widgetOrder(prefs);
  out.push(el('h2', { textContent: 'Home widgets' }));
  order.forEach((k, n) => out.push(row(el('span', { className: 'text', textContent: WIDGETS[k] }),
    el('button', { textContent: '↑', ariaLabel: 'Raise ' + k, disabled: !n, onclick: () => {
      const next = [...order]; [next[n - 1], next[n]] = [next[n], next[n - 1]]; savePrefs({ widgets: next });
    } }),
    btn(off.includes(k) ? 'Show' : 'Hide', () => savePrefs({ widgetsOff: off.includes(k) ? off.filter(x => x !== k) : [...off, k] })))));
  const on = localStorage.getItem('remind') === '1';
  out.push(el('h2', { textContent: 'Reminders' }), el('p', { textContent: 'Once a day, for today’s events and due bills. Works only while the app is open.' }),
    row(btn(on ? 'Turn reminders off' : 'Turn reminders on', async () => {
      if (on) localStorage.removeItem('remind');
      else if (!window.Notification || await Notification.requestPermission() !== 'granted') return status('Notifications are not allowed on this browser.');
      else localStorage.setItem('remind', '1');
      await render(); remind();
    })));
  const locked = localStorage.getItem('pin');
  const pin = field('pin', locked ? 'Current PIN' : 'New PIN, 4+ digits', { type: 'password', inputMode: 'numeric', autocomplete: 'off' });
  out.push(el('h2', { textContent: 'App lock' }), el('p', { textContent: 'Keeps casual eyes out on this device. It does not encrypt your data.' }),
    row(pin, btn(locked ? 'Remove lock' : 'Set PIN', async () => {
      const v = pin.value; pin.value = '';
      if (locked) { if (await hash(v) !== locked) return status('Wrong PIN'); localStorage.removeItem('pin'); }
      else { if (!/^\d{4,}$/.test(v)) return status('Use at least 4 digits'); localStorage.setItem('pin', await hash(v)); }
      render();
    })));
};

async function remind() {
  if (!db || localStorage.getItem('remind') !== '1' || window.Notification?.permission !== 'granted' || localStorage.getItem('reminded') === day()) return;
  const items = (await all()).filter(i => !i.deleted), today = day();
  const lines = [
    ...items.filter(i => i.type === 'event' && nextDate(i.data) === today).map(i => i.data.text),
    ...items.filter(i => i.type === 'bill' && i.data.paid !== today.slice(0, 7) && i.data.due <= Number(today.slice(8))).map(i => i.data.text + ' bill due')
  ];
  if (!lines.length) return;
  localStorage.setItem('reminded', today);
  (await navigator.serviceWorker.ready).showNotification('Nakshatra today', { body: lines.join(', '), icon: 'icon-192.png' });
}
setInterval(remind, 60000);

const hash = async v => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('nakshatra:' + v)))].map(b => b.toString(16).padStart(2, '0')).join('');
function lock() {
  if (!localStorage.getItem('pin') || $('#lock')) return;
  const shell = [$('#status'), $('#view'), $('nav')];
  shell.forEach(n => n.inert = true);
  const input = el('input', { type: 'password', inputMode: 'numeric', placeholder: 'PIN', ariaLabel: 'PIN' });
  const message = el('p', { textContent: 'Enter your PIN' });
  const box = el('div', { id: 'lock' }, message, input);
  input.oninput = async () => {
    if (await hash(input.value) !== localStorage.getItem('pin')) return;
    box.remove(); shell.forEach(n => n.inert = false);
  };
  if (sb) box.append(btn('Forgot PIN: sign out', async () => {
    await sb.auth.signOut(); localStorage.removeItem('pin'); localStorage.removeItem('uid'); location.reload();
  }));
  document.body.append(box); input.focus();
}
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now(); else if (Date.now() - hiddenAt > 60000) lock();
});
lock();

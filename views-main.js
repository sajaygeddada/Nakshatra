VIEWS.home = ctx => {
  const { items, xp, level, stage, of, tasks, habits, today, health, setHealth, money, sum, upcoming, out, title, text, prefs } = ctx;
    const W = {};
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
    const TAB = { task: 'tasks', habit: 'habits', workout: 'health', meal: 'health', money: 'money', saving: 'money', bill: 'money', book: 'reading', card: 'cards', topic: 'sap', job: 'jobs', journal: 'journal', goal: 'goals', event: 'calendar', tracker: 'trackers', stock: 'cafe', note: 'notes', item: 'shopping', trip: 'travel', project: 'projects', question: 'interview', resume: 'resumes', cert: 'certs', watch: 'watchlist', vehicle: 'vehicles', obs: 'astronomy', shoot: 'photography' };
    const quick = field('quick', 'Add or search: spent 120 tea, water 250'), results = el('div');
    const quickAdd = text(quick, v => {
      const spent = v.match(/^spent\s+(\d+(?:\.\d+)?)\s*(.*)$/i), water = v.match(/^water\s+(\d+)$/i);
      results.replaceChildren();
      if (spent && +spent[1] > 0) { make('money', { kind: 'expense', cat: 'other', amount: +spent[1], text: spent[2] || 'expense', date: today, at: Date.now() }); status('Expense added'); }
      else if (water) { setHealth(h => ({ water: h.water + Number(water[1]) })); status('Water added'); }
      else { make('task', { text: v, done: false, at: Date.now() }); status('Task added'); }
    });
    onEnter(quick, quickAdd);
    quick.oninput = () => {
      const q = quick.value.trim().toLowerCase();
      const found = q.length < 2 ? [] : items.filter(i => TAB[i.type] && i.data.text?.toLowerCase().includes(q)).slice(0, 6);
      results.replaceChildren(...found.map(i => row(btn(`${LABEL[TAB[i.type]] || cap(TAB[i.type])}: ${i.data.text}`, () => { tab = TAB[i.type]; render(); }, 'text'))));
    };
    W.quick = [row(quick, btn('Add', quickAdd, 'primary')), results];
    const dueBills = of('bill').filter(x => x.data.paid !== today.slice(0, 7) && x.data.due - Number(today.slice(8)) <= 3);
    if (dueBills.length) W.bills = [el('p', { textContent: 'Bills due or overdue: ' + dueBills.map(x => `${x.data.text} (day ${x.data.due})`).join(', ') })];
    W.sky = [sky];
    W.xp = [el('p', {}, el('strong', { textContent: `Level ${level}: ${stage}, ${xp} XP` })),
      el('progress', { max: 100, value: xp % 100 }), el('p', { textContent: stars.length ? `${stars.filter(Boolean).length} of ${stars.length} stars lit` : 'Add a task or habit to place your first star.' })];
    W.summary = [el('p', { textContent: `Water ${health.water} ml, steps ${health.steps}, spent this month ${rupees(sum('expense'))}` })];
    const low = of('stock').filter(x => x.data.qty <= x.data.min);
    if (low.length) W.stock = [el('p', { textContent: 'Low stock: ' + low.map(x => x.data.text).join(', ') })];
    W.upcoming = upcoming.slice(0, 3).map(({ e, on }) => el('p', { textContent: `${on}: ${e.data.text}` }));
    widgetOrder(prefs).filter(k => !(prefs.widgetsOff || []).includes(k)).forEach(k => out.push(...(W[k] || [])));
};
VIEWS.tasks = ctx => {
  const { tasks, out, title, adder, text } = ctx;
    title('Tasks');
    const i = field('new-task', 'New task');
    adder(i, text(i, v => make('task', { text: v, done: false, at: Date.now() })));
    tasks.forEach(t => out.push(el('div', { className: 'row' + (t.data.done ? ' done' : '') },
      btn((t.data.done ? '★ ' : '☆ ') + t.data.text, () => save({ ...t, data: { ...t.data, done: !t.data.done } }), 'text'), del(t))));
};
VIEWS.habits = ctx => {
  const { habits, today, out, title, adder, text } = ctx;
    title('Habits');
    const i = field('new-habit', 'New habit');
    adder(i, text(i, v => make('habit', { text: v, days: [], at: Date.now() })));
    habits.forEach(h => {
      const done = h.data.days.includes(today);
      const days = done ? h.data.days.filter(d => d !== today) : [...h.data.days, today];
      out.push(row(btn(`${done ? '★' : '☆'} ${h.data.text} (streak ${streak(h.data.days)})`,
        () => save({ ...h, data: { ...h.data, days } }), 'text'), del(h)));
    });
};
VIEWS.health = ctx => {
  const { of, today, health, setHealth, out, title, adder, text } = ctx;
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
    for (const [type, label, hint] of [['workout', 'Workout', 'e.g. Squats 3×10, 20 kg'], ['meal', 'Meals', 'What did you eat?']]) {
      const i = field('new-' + type, hint);
      out.push(el('h2', { textContent: label }));
      adder(i, text(i, v => make(type, { text: v, date: today, at: Date.now() })));
      of(type).filter(x => x.data.date === today).forEach(x => out.push(row(el('span', { className: 'text', textContent: x.data.text }), del(x))));
    }
};
VIEWS.more = ctx => {
  const { shownSections, out, title, text } = ctx;
    title('More');
    out.push(...[...shownSections.slice(4), 'settings'].map(t => row(btn(LABEL[t] || cap(t), () => { tab = t; render(); }, 'text'))));
};
VIEWS.settings = ctx => {
  const { items, of, prefs, order, hidden, out, title, text } = ctx;
    title('Settings');
    out.push(el('h2', { textContent: 'Theme' }), el('div', { className: 'themes' },
      ...THEMES.map(n => btn(cap(n), () => savePrefs({ theme: n }), (prefs.theme || 'cosmic') === n ? 'primary' : ''))));
    const css = getComputedStyle(document.documentElement);
    const hex = c => c.length === 4 ? '#' + [...c.slice(1)].map(x => x + x).join('') : c;
    const inputs = Object.entries(COLORS).map(([k, label]) => [k, el('input', { type: 'color', ariaLabel: label, value: hex(css.getPropertyValue('--' + k).trim()) }), label]);
    out.push(el('h2', { textContent: 'Make your own' }), ...inputs.map(([, input, label]) => row(el('span', { className: 'text', textContent: label }), input)),
      row(btn('Use my colours', () => savePrefs({ theme: 'custom', colors: Object.fromEntries(inputs.map(([k, i]) => [k, i.value])) }), 'primary')));
    for (const [key, label, options] of [['font', 'Font', ['system', 'serif', 'mono']], ['corners', 'Corners', ['rounded', 'square', 'pill']]]) {
      const choice = pick(key + '-choice', options);
      choice.className = ''; choice.value = prefs[key] || options[0];
      choice.onchange = () => savePrefs({ [key]: choice.value });
      out.push(row(el('span', { className: 'text', textContent: label }), choice));
    }
    out.push(el('h2', { textContent: 'Sections' }), el('p', { textContent: 'The first four shown sections sit in the menu bar. The rest are under More.' }));
    order.forEach((t, n) => {
      const move = () => { const next = [...order]; [next[n - 1], next[n]] = [next[n], next[n - 1]]; savePrefs({ order: next }); };
      out.push(row(el('span', { className: 'text', textContent: LABEL[t] || cap(t) }),
        el('button', { textContent: '↑', ariaLabel: 'Move up ' + t, disabled: !n, onclick: move }),
        btn(hidden.includes(t) ? 'Show' : 'Hide', () => savePrefs({ hidden: hidden.includes(t) ? hidden.filter(x => x !== t) : [...hidden, t] }))));
    });
    out.push(
      el('p', {}, btn('Export backup', () => el('a', { download: 'nakshatra-backup.json',
        href: URL.createObjectURL(new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' })) }).click())));
    const pickFile = el('input', { type: 'file', accept: '.json' });
    pickFile.onchange = () => pickFile.files[0] && restore(pickFile.files[0]);
    out.push(el('p', { textContent: 'Restore from a backup file' }), row(pickFile));
    if (sb) out.push(btn(session ? 'Sign out' : 'Sign in with Google', async () => {
      if (!session) return sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } });
      if ((await all()).some(i => i.dirty)) return status('Sync your changes before signing out.');
      await sb.auth.signOut(); localStorage.removeItem('uid'); location.reload();
    }, 'primary'));
};

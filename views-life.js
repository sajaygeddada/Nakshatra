VIEWS.journal = ctx => {
  const { of, today, out, title, adder, text } = ctx;
    title('Journal');
    const i = field('entry', 'Something about today');
    adder(i, text(i, v => make('journal', { text: v, date: today, at: Date.now() })));
    of('journal').reverse().forEach(j => out.push(row(el('span', { className: 'text', textContent: `${j.data.date}: ${j.data.text}` }), del(j))));
};
VIEWS.planet = ctx => {
  const { xp, level, badges, stage, out, title } = ctx;
    title('My planet');
    out.push(el('div', { className: 'sky' }, planet(level)),
      el('p', { textContent: `Level ${level}: ${stage}. ${100 - xp % 100} XP to level ${level + 1}.` }),
      el('progress', { max: 100, value: xp % 100 }),
      el('p', { textContent: 'Task 10 XP, habit 5, journal 10, milestone 20, tracker log 5, 2 L water 10, book 20, card review 2, confident SAP topic 10, focus session 10, workout 10.' }),
      ...badges.map(([name, got]) => el('p', { textContent: (got ? '🏆 ' : '🔒 ') + name })));
};
VIEWS.goals = ctx => {
  const { of, out, title, adder, text } = ctx;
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
};
VIEWS.calendar = ctx => {
  const { today, upcoming, out, title, text } = ctx;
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
};
VIEWS.trackers = ctx => {
  const { of, today, out, title, text } = ctx;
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
};
VIEWS.notes = ctx => {
  const { of, out, title, text } = ctx;
    title('Notes');
    const head = field('note-title', 'Title');
    const body = el('textarea', { id: 'note-body', className: 'draft', placeholder: 'Write your note', ariaLabel: 'Note', rows: 4 });
    out.push(row(head), row(body), row(btn('Save note', () => {
      const t = head.value.trim(), b = body.value.trim(); if (!t && !b) return;
      head.value = body.value = ''; make('note', { text: t || 'Note', body: b, at: Date.now() });
    }, 'primary')));
    of('note').reverse().forEach(x => out.push(row(el('strong', { className: 'text', textContent: x.data.text }), del(x)),
      el('p', { className: 'body', textContent: x.data.body })));
};
VIEWS.shopping = ctx => {
  const { items, of, out, title, adder, text } = ctx;
    title('Shopping list');
    const i = field('new-item', 'Item');
    adder(i, text(i, v => make('item', { text: v, done: false, at: Date.now() })));
    of('item').forEach(x => out.push(el('div', { className: 'row' + (x.data.done ? ' done' : '') },
      btn((x.data.done ? '★ ' : '☆ ') + x.data.text, () => save({ ...x, data: { ...x.data, done: !x.data.done } }), 'text'), del(x))));
    if (of('item').some(x => x.data.done)) out.push(btn('Clear bought items', async () => {
      for (const x of of('item').filter(y => y.data.done)) await save({ ...x, deleted: true });
    }));
};
VIEWS.travel = ctx => {
  const { of, out, title, text } = ctx;
    title('Travel');
    const place = field('trip-name', 'Where to?'), when = field('trip-date', 'Start date', { type: 'date' });
    const budget = field('trip-budget', 'Budget ₹', { type: 'number', min: 0 });
    out.push(row(place), row(when), row(budget, btn('Add trip', () => {
      const v = place.value.trim(); if (!v) return;
      const data = { text: v, date: when.value, budget: Number(budget.value) || 0, spent: 0, at: Date.now() };
      place.value = when.value = budget.value = ''; make('trip', data);
    }, 'primary')));
    of('trip').forEach(x => {
      const i = field('trip-spend-' + x.id, 'Spent ₹', { type: 'number' });
      out.push(row(el('span', { className: 'text', textContent: `${x.data.text} ${x.data.date}: spent ${rupees(x.data.spent)} of ${rupees(x.data.budget)}` }), del(x)),
        row(i, btn('Add spend', () => {
          const n = Number(i.value); if (!n) return;
          i.value = ''; save({ ...x, data: { ...x.data, spent: Math.max(0, x.data.spent + n) } });
        })));
    });
};
VIEWS.projects = ctx => {
  const { of, out, title, adder, text } = ctx;
    title('Projects');
    const i = field('new-project', 'New project');
    adder(i, text(i, v => make('project', { text: v, cards: [], at: Date.now() })));
    const cols = ['To do', 'Doing', 'Done'];
    of('project').forEach(p => {
      const cards = p.data.cards, update = next => save({ ...p, data: { ...p.data, cards: next } });
      out.push(row(el('h2', { className: 'text', textContent: p.data.text }), del(p)));
      cols.forEach((col, c) => {
        out.push(el('p', {}, el('strong', { textContent: col })));
        cards.forEach((card, n) => { if (card.col === c) out.push(row(btn(card.t, () => update(cards.map((y, k) => k === n ? { ...y, col: (c + 1) % 3 } : y)), 'text'),
          el('button', { textContent: '✕', ariaLabel: 'Delete card', onclick: () => update(cards.filter((_, k) => k !== n)) }))); });
      });
      const add = field('card-' + p.id, 'Add a task, then tap it to move it');
      adder(add, text(add, v => update([...cards, { t: v, col: 0 }])));
    });
};
VIEWS.review = ctx => {
  const { of, habits, today, money, out, title, adder, text } = ctx;
    title('Review');
    for (const [label, n] of [['Last 7 days', 7], ['Last 30 days', 30]]) {
      const start = new Date(); start.setDate(start.getDate() - n + 1);
      const from = day(start), within = d => d >= from && d <= today;
      const ticks = habits.reduce((a, h) => a + h.data.days.filter(within).length, 0);
      const spent = of('money').filter(m => m.data.kind === 'expense' && within(m.data.date)).reduce((a, m) => a + m.data.amount, 0);
      out.push(el('h2', { textContent: label }), el('p', { textContent: `Habit ticks: ${ticks}. Workouts: ${of('workout').filter(x => within(x.data.date)).length}. Focus sessions: ${of('focus').filter(x => within(x.data.date)).length}. Spent: ${rupees(spent)}.` }));
    }
    const i = field('review-text', 'What went well? What to change?');
    out.push(el('h2', { textContent: 'Your reflection' }));
    adder(i, text(i, v => make('review', { text: v, date: today, at: Date.now() })));
    of('review').reverse().forEach(x => out.push(row(el('span', { className: 'text', textContent: `${x.data.date}: ${x.data.text}` }), del(x))));
};

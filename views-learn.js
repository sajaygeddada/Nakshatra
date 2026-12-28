VIEWS.interview = ctx => {
  const { of, out, title, text } = ctx;
    title('Interview bank');
    const q = field('iq', 'Question'), a = el('textarea', { id: 'ia', className: 'draft', placeholder: 'Your answer', ariaLabel: 'Answer', rows: 4 });
    out.push(row(q), row(a), row(btn('Save question', () => {
      const x = q.value.trim(); if (!x) return;
      const answer = a.value.trim(); q.value = a.value = '';
      make('question', { text: x, answer, at: Date.now() });
    }, 'primary')));
    of('question').forEach(x => {
      out.push(row(btn(x.data.text, () => { openQ = openQ === x.id ? null : x.id; render(); }, 'text'), del(x)));
      if (openQ === x.id) out.push(el('p', { className: 'body', textContent: x.data.answer || 'No answer yet.' }));
    });
};
VIEWS.resumes = ctx => {
  const { of, today, out, title, adder, text } = ctx;
    const [heading, type, hint, states] = {
      resumes: ['Resume versions', 'resume', 'Version, e.g. SD S/4HANA v2', ['Draft', 'Current', 'Old']],
      certs: ['Certifications', 'cert', 'Certification name', ['Planned', 'Studying', 'Earned']],
      watchlist: ['Watchlist', 'watch', 'Movie, series or anime', ['To watch', 'Watching', 'Watched']]
    }[tab];
    title(heading);
    const i = field('new-' + type, hint);
    adder(i, text(i, v => make(type, { text: v, status: states[0], date: today, at: Date.now() })));
    out.push(el('p', { textContent: 'Tap an entry to change its status.' }));
    of(type).reverse().forEach(x => out.push(row(btn(`${x.data.text}: ${x.data.status}`,
      () => save({ ...x, data: { ...x.data, status: states[(states.indexOf(x.data.status) + 1) % 3] } }), 'text'), del(x))));
};
VIEWS.certs = VIEWS.resumes;
VIEWS.watchlist = VIEWS.resumes;
VIEWS.reading = ctx => {
  const { of, out, title, text } = ctx;
    title('Reading');
    const name = field('book-name', 'Book title');
    const total = field('book-pages', 'Total pages', { type: 'number', min: 1 });
    const add = () => {
      const v = name.value.trim(), n = Number(total.value); if (!v || !(n > 0)) return;
      name.value = total.value = '';
      make('book', { text: v, page: 0, total: n, at: Date.now() });
    };
    onEnter(total, add);
    out.push(row(name), row(total, btn('Add', add, 'primary')));
    of('book').forEach(b => {
      const i = field('page-' + b.id, 'Page', { type: 'number', min: 0, value: b.data.page || '' });
      const keep = () => save({ ...b, data: { ...b.data, page: Math.min(b.data.total, Math.max(0, Number(i.value) || 0)) } });
      onEnter(i, keep);
      out.push(row(el('strong', { className: 'text', textContent: `${b.data.text}: ${b.data.page} of ${b.data.total}` }), del(b)),
        el('progress', { max: b.data.total, value: b.data.page }), row(i, btn('Save page', keep)));
    });
};
VIEWS.cards = ctx => {
  const { of, today, out, title, text } = ctx;
    title('Flashcards');
    const q = field('card-q', 'Question'), a = field('card-a', 'Answer');
    const add = () => {
      const x = q.value.trim(), y = a.value.trim(); if (!x || !y) return;
      q.value = a.value = '';
      make('card', { text: x, answer: y, box: 0, due: today, reviews: 0, at: Date.now() });
    };
    onEnter(a, add);
    const cards = of('card'), due = cards.filter(c => c.data.due <= today), c = due[0];
    out.push(el('p', { textContent: `${due.length} due today, ${cards.length} in total` }));
    if (c) {
      const answer = good => () => {
        const box = good ? Math.min(c.data.box + 1, 5) : 0, next = new Date();
        next.setDate(next.getDate() + (good ? [1, 2, 4, 8, 16][box - 1] : 0));
        shown = null;
        save({ ...c, data: { ...c.data, box, due: day(next), reviews: c.data.reviews + 1 } });
      };
      out.push(el('h2', { textContent: c.data.text }));
      if (shown === c.id) out.push(el('p', { textContent: c.data.answer }), row(btn('Again', answer(false)), btn('Got it', answer(true), 'primary')));
      else out.push(row(btn('Show answer', () => { shown = c.id; render(); }, 'primary')));
    }
    out.push(el('h2', { textContent: 'New card' }), row(q), row(a, btn('Add', add, 'primary')));
    cards.forEach(x => out.push(row(el('span', { className: 'text', textContent: x.data.text }), del(x))));
};
VIEWS.sap = ctx => {
  const { of, out, title, adder, text } = ctx;
    title('SAP SD prep');
    const i = field('topic', 'New topic');
    adder(i, text(i, v => make('topic', { text: v, status: 'To do', at: Date.now() })));
    const topics = of('topic'), states = ['To do', 'Learning', 'Confident'];
    if (!topics.length) out.push(btn('Add starter topics', async () => {
      const list = ['Enterprise structure', 'Business partner master', 'Order to cash flow', 'Pricing procedure', 'Account determination', 'Copy control', 'Availability check', 'Credit management', 'Shipping and delivery', 'Billing', 'IDocs and interfaces', 'SD in S/4HANA'];
      for (const [n, v] of list.entries()) await make('topic', { text: v, status: 'To do', at: Date.now() + n });
    }));
    else out.push(el('p', { textContent: `${topics.filter(t => t.data.status === 'Confident').length} of ${topics.length} confident. Tap a topic to change its status.` }));
    topics.forEach(t => out.push(row(btn(`${t.data.text}: ${t.data.status}`,
      () => save({ ...t, data: { ...t.data, status: states[(states.indexOf(t.data.status) + 1) % 3] } }), 'text'), del(t))));
};
VIEWS.jobs = ctx => {
  const { of, today, out, title, adder, text } = ctx;
    title('Job applications');
    const i = field('job', 'Company and role');
    adder(i, text(i, v => make('job', { text: v, status: 'Applied', date: today, at: Date.now() })));
    of('job').reverse().forEach(j => {
      const status = el('select', { ariaLabel: 'Status' }, ...['Applied', 'Interview', 'Offer', 'Rejected'].map(o => el('option', { textContent: o })));
      status.value = j.data.status;
      status.onchange = () => save({ ...j, data: { ...j.data, status: status.value } });
      out.push(row(el('span', { className: 'text', textContent: `${j.data.text} (${j.data.date})` }), del(j)), row(status));
    });
};

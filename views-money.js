VIEWS.money = ctx => {
  const { items, of, today, health, money, sum, out, title, text } = ctx;
    title('Money this month');
    out.push(el('p', { textContent: `Income ${rupees(sum('income'))}, spent ${rupees(sum('expense'))}, left ${rupees(sum('income') - sum('expense'))}` }));
    const amount = field('amount', 'Amount', { type: 'number', min: 0 });
    const note = field('note', 'What for?');
    const add = kind => () => {
      const n = Number(amount.value); if (!(n > 0)) return;
      const data = { cat: kind === 'expense' ? cat.value : 'income', kind, amount: n, text: note.value.trim() || kind, date: today, at: Date.now() };
      amount.value = note.value = ''; make('money', data);
    };
    const cat = pick('cat', ['food', 'travel', 'bills', 'shopping', 'health', 'fun', 'other']);
    out.push(row(amount), row(cat, note), row(btn('Add expense', add('expense'), 'primary'), btn('Add income', add('income'))));
    money.reverse().forEach(m => out.push(row(el('span', { className: 'text',
      textContent: `${m.data.text}: ${m.data.kind === 'income' ? '+' : '−'}${rupees(m.data.amount)}` }), del(m))));
    const spent = sum('expense'), limit = items.find(i => i.id === BUDGET)?.data.limit || 0;
    out.push(el('h2', { textContent: 'Monthly budget' }));
    if (limit) out.push(el('p', { textContent: spent > limit ? `Over by ${rupees(spent - limit)}` : `${rupees(limit - spent)} left of ${rupees(limit)}` }),
      el('progress', { max: limit, value: Math.min(spent, limit) }));
    const bud = field('budget', 'Monthly limit', { type: 'number', min: 0, value: limit || '' });
    out.push(row(bud, btn('Set', () => make('budget', { limit: Math.max(0, Number(bud.value) || 0), at: 0 }, BUDGET))));
    const cats = {};
    money.filter(m => m.data.kind === 'expense').forEach(m => cats[m.data.cat || 'other'] = (cats[m.data.cat || 'other'] || 0) + m.data.amount);
    Object.entries(cats).sort((a, b) => b[1] - a[1]).forEach(([c, n]) =>
      out.push(el('p', { textContent: `${cap(c)}: ${rupees(n)}` }), el('progress', { max: spent, value: n })));
    out.push(el('h2', { textContent: 'Savings goals' }));
    const gName = field('save-name', 'Saving for'), gTarget = field('save-target', 'Target ₹', { type: 'number', min: 1 });
    out.push(row(gName), row(gTarget, btn('Add goal', () => {
      const v = gName.value.trim(), n = Number(gTarget.value); if (!v || !(n > 0)) return;
      gName.value = gTarget.value = ''; make('saving', { text: v, target: n, saved: 0, at: Date.now() });
    })));
    of('saving').forEach(g => {
      const i = field('put-' + g.id, 'Add ₹', { type: 'number' });
      out.push(row(el('span', { className: 'text', textContent: `${g.data.text}: ${rupees(g.data.saved)} of ${rupees(g.data.target)}` }), del(g)),
        el('progress', { max: g.data.target, value: g.data.saved }), row(i, btn('Save', () => {
          const n = Number(i.value); if (!n) return;
          i.value = ''; save({ ...g, data: { ...g.data, saved: Math.max(0, g.data.saved + n) } });
        })));
    });
    out.push(el('h2', { textContent: 'EMIs and subscriptions' }));
    const bName = field('bill-name', 'Name'), bAmount = field('bill-amount', 'Monthly ₹', { type: 'number', min: 1 });
    const bDay = field('bill-day', 'Due day (1-31)', { type: 'number', min: 1, max: 31 });
    out.push(row(bName), row(bAmount), row(bDay, btn('Add', () => {
      const v = bName.value.trim(), n = Number(bAmount.value), d = Number(bDay.value);
      if (!v || !(n > 0) || !(d >= 1 && d <= 31)) return;
      bName.value = bAmount.value = bDay.value = ''; make('bill', { text: v, amount: n, due: d, paid: '', at: Date.now() });
    })));
    const month = today.slice(0, 7);
    of('bill').forEach(x => {
      const done = x.data.paid === month;
      out.push(row(el('span', { className: 'text', textContent: `${x.data.text}: ${rupees(x.data.amount)}, day ${x.data.due}` }),
        done ? el('span', { textContent: 'Paid ✓' }) : btn('Mark paid', async () => {
          await save({ ...x, data: { ...x.data, paid: month } });
          await make('money', { kind: 'expense', cat: 'bills', amount: x.data.amount, text: x.data.text, date: today, at: Date.now() });
        }), del(x)));
    });
};
VIEWS.focus = ctx => {
  const { of, today, out, title } = ctx;
    title('Focus timer');
    const running = localStorage.getItem('focusEnd');
    const count = of('focus').filter(f => f.data.date === today).length;
    out.push(el('h2', { id: 'clock', textContent: running ? clock(running) : '25:00' }),
      row(running ? btn('Cancel', () => { localStorage.removeItem('focusEnd'); render(); })
        : btn('Start 25 minutes', () => { localStorage.setItem('focusEnd', Date.now() + 25 * 60000); render(); }, 'primary')),
      el('p', { textContent: `Sessions today: ${count}` }));
};
VIEWS.cafe = ctx => {
  const { of, today, out, title, text } = ctx;
    title('Sajay’s Café');
    const date = cafeDate || today, month = date.slice(0, 7);
    const picker = el('input', { type: 'date', value: date, ariaLabel: 'Date' });
    picker.onchange = () => { cafeDate = picker.value; render(); };
    const sales = of('sale').filter(x => x.data.date.startsWith(month)), costs = of('cost').filter(x => x.data.date.startsWith(month));
    const total = (list, f, only) => list.filter(x => !only || x.data.date === only).reduce((n, x) => n + f(x.data), 0);
    const sold = only => total(sales, d => d.cash + d.upi, only), spent = only => total(costs, d => d.amount, only);
    out.push(row(picker),
      el('p', {}, el('strong', { textContent: `This day: sales ${rupees(sold(date))}, expenses ${rupees(spent(date))}, profit ${rupees(sold(date) - spent(date))}` })),
      el('p', { textContent: `${month}: sales ${rupees(sold())}, expenses ${rupees(spent())}, profit ${rupees(sold() - spent())}` }));
    const saved = sales.find(x => x.data.date === date)?.data;
    const cash = field('cash-' + date, 'Cash sales', { type: 'number', min: 0, value: saved?.cash ?? '' });
    const upi = field('upi-' + date, 'UPI sales', { type: 'number', min: 0, value: saved?.upi ?? '' });
    out.push(el('h2', { textContent: 'Closing sales' }), row(cash), row(upi), row(btn('Save sales', () =>
      make('sale', { date, cash: Math.max(0, Number(cash.value) || 0), upi: Math.max(0, Number(upi.value) || 0), at: Date.now() },
        '00000000-0000-4000-8001-0000' + date.replaceAll('-', '')), 'primary')));
    const amount = field('cost', 'Amount', { type: 'number', min: 0 });
    const what = pick('category', ['milk', 'supplies', 'snacks', 'staff', 'rent', 'electricity', 'gas', 'other']);
    const addCost = () => {
      const n = Number(amount.value); if (!(n > 0)) return;
      amount.value = '';
      make('cost', { date, amount: n, text: cap(what.value), at: Date.now() });
    };
    onEnter(amount, addCost);
    out.push(el('h2', { textContent: 'Expense' }), row(what, amount), row(btn('Add expense', addCost, 'primary')));
    costs.filter(x => x.data.date === date).forEach(x => out.push(row(el('span', { className: 'text', textContent: `${x.data.text}: ${rupees(x.data.amount)}` }), del(x))));
    const name = field('stock-name', 'Item, e.g. Milk packets');
    const min = field('stock-min', 'Alert at', { type: 'number', min: 0 });
    const addStock = () => {
      const v = name.value.trim(); if (!v) return;
      const low = Math.max(0, Number(min.value) || 0);
      name.value = min.value = '';
      make('stock', { text: v, qty: 0, min: low, at: Date.now() });
    };
    onEnter(min, addStock);
    out.push(el('h2', { textContent: 'Stock' }), row(name), row(min, btn('Add item', addStock)));
    of('stock').forEach(x => {
      const { text: label, qty, min } = x.data, set = n => () => save({ ...x, data: { ...x.data, qty: Math.max(0, n) } });
      out.push(row(el('span', { className: 'text', textContent: `${label}: ${qty}${qty <= min ? ' (low)' : ''}` }),
        btn('−', set(qty - 1)), btn('+', set(qty + 1)), btn('+10', set(qty + 10)), del(x)));
    });
    out.push(el('p', {}, btn('Export month as CSV', () => {
      const days = [...new Set([...sales, ...costs].map(x => x.data.date))].sort();
      const lines = ['Date,Cash,UPI,Expenses,Profit', ...days.map(d => {
        const c = total(sales, v => v.cash, d), u = total(sales, v => v.upi, d);
        return [d, c, u, spent(d), c + u - spent(d)].join(',');
      })];
      el('a', { download: `cafe-${month}.csv`, href: URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })) }).click();
    })));
};

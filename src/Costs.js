/**
 * Cost rules for the Costs tab and the Dashboard cost block. Pure functions
 * without any Google services, so they are tested with Node (tests/costs.test.js).
 * Rules and decisions are in docs/developer/dashboard.md ("Costs tab").
 *
 * Money: every entry has its own currency, the main currency it was saved
 * against and a frozen rate to that main currency. To show an amount in the
 * display currency, it is first converted with its frozen rate, and then,
 * if the display currency is not that main currency, with today's live
 * rates (approximate). An entry that can't be converted is left out and
 * counted, so the totals never contain a made-up number.
 *
 * Dates are day numbers (see Status.js).
 */

/** Flight cost columns: key in the input, label in the blocks. */
const FLIGHT_COST_CATEGORIES_ = [
  ['rental', 'Rental'],
  ['fuel', 'Fuel'],
  ['instructor', 'Instructor'],
  ['fees', 'Fees'],
  ['other', 'Other flight costs'],
];

function costsRound_(x) {
  return Math.round(x * 100) / 100;
}

/** Empty for 0, so blocks don't fill up with zeros. */
function costsAmount_(x) {
  return x === 0 ? '' : costsRound_(x);
}

/**
 * Factor that turns an amount into the display currency: the frozen rate
 * (or 1 when the entry is in its own main currency) times the live rate from
 * that main currency to the display currency. Returns { factor } or
 * { missing: 'USD' } when a rate is not available.
 */
function costsFactor_(currency, entryMain, rate, input) {
  const code = String(currency || '').trim().toUpperCase();
  const main = String(entryMain || '').trim().toUpperCase() || input.currentMain;
  let toMain;
  if (typeof rate === 'number' && rate > 0) toMain = rate;
  else if (code === '' || code === main) toMain = 1;
  else return { missing: code };
  const toDisplay = exchangeRate_(main, input.display, input.currentMain, input.live);
  if (toDisplay === null) return { missing: main };
  return { factor: toMain * toDisplay };
}

/**
 * Everything the blocks need for a date range (from and to may be null).
 *
 * @param {Object} input
 *   display      display currency in capitals
 *   currentMain  main currency of the Settings tab, in capitals
 *   live         { CODE: rate to currentMain }
 *   flights      [{ id, date, registration, type, hours, rental, fuel, instructor,
 *                   fees, other, currency, mainCurrency, rate }]
 *   expenses     [{ id, date, category, amount, currency, mainCurrency, rate, flightId }]
 */
function costsCompute_(input, from, to) {
  const inRange = function (d) {
    return d !== null && (from === null || d >= from) && (to === null || d <= to);
  };
  const missing = [];
  const flights = [];
  const byId = {};

  input.flights.forEach(function (f) {
    if (!inRange(f.date)) return;
    const record = {
      id: String(f.id), date: f.date, registration: f.registration, type: f.type, hours: f.hours,
      amounts: {}, flightCost: 0, linked: 0,
    };
    const raw = FLIGHT_COST_CATEGORIES_.reduce(function (s, c) { return s + (f[c[0]] || 0); }, 0);
    if (raw > 0) {
      const converted = costsFactor_(f.currency, f.mainCurrency, f.rate, input);
      if (converted.missing) {
        missing.push(converted.missing);
      } else {
        FLIGHT_COST_CATEGORIES_.forEach(function (c) {
          record.amounts[c[0]] = (f[c[0]] || 0) * converted.factor;
          record.flightCost += record.amounts[c[0]];
        });
      }
    }
    flights.push(record);
    if (f.id !== '' && f.id !== null && f.id !== undefined) byId[record.id] = record;
  });

  const expenses = [];
  input.expenses.forEach(function (e) {
    const converted = costsFactor_(e.currency, e.mainCurrency, e.rate, input);
    const linked = e.flightId !== '' && e.flightId !== null && e.flightId !== undefined ? byId[String(e.flightId)] : null;
    if (!(e.amount > 0)) return;
    if (converted.missing) {
      if (inRange(e.date)) missing.push(converted.missing);
      return;
    }
    const amount = e.amount * converted.factor;
    // A linked expense belongs to its flight, whatever its own date.
    if (linked) linked.linked += amount;
    if (inRange(e.date)) expenses.push({ date: e.date, category: e.category, amount: amount });
  });

  return { flights: flights, expenses: expenses, missing: missing };
}

/** The sums behind the Totals block and the Dashboard. */
function costsTotals_(r) {
  const flightCosts = r.flights.reduce(function (s, f) { return s + f.flightCost; }, 0);
  const otherExpenses = r.expenses.reduce(function (s, e) { return s + e.amount; }, 0);
  const hours = r.flights.reduce(function (s, f) { return s + f.hours; }, 0);
  // Flights with a cost: their own costs plus expenses linked to them. Rows without flight
  // time (for example ground school) have no hours, so they stay out of the cost per hour;
  // their cost still counts in the totals and the categories.
  const withCost = r.flights.filter(function (f) { return f.flightCost + f.linked > 0 && f.hours > 0; });
  const costOfThose = withCost.reduce(function (s, f) { return s + f.flightCost + f.linked; }, 0);
  const hoursOfThose = withCost.reduce(function (s, f) { return s + f.hours; }, 0);
  return {
    flightCosts: flightCosts,
    otherExpenses: otherExpenses,
    overall: flightCosts + otherExpenses,
    hours: hours,
    flightsWithCost: withCost.length,
    perHour: hoursOfThose > 0 ? costOfThose / hoursOfThose : '',
    allInPerHour: hours > 0 ? (flightCosts + otherExpenses) / hours : '',
  };
}

/** Rows of one block of the Costs tab. */
function costsBlock_(name, r) {
  const cell = function (x) { return x === '' ? '' : costsRound_(x); };
  switch (name) {
    case 'totals': {
      const t = costsTotals_(r);
      const currencies = r.missing.filter(function (c, i, all) { return all.indexOf(c) === i; }).sort();
      return [
        ['Flight costs', costsRound_(t.flightCosts)],
        ['Other expenses', costsRound_(t.otherExpenses)],
        ['Overall', costsRound_(t.overall)],
        ['Flight hours', Math.round(t.hours * 10) / 10],
        ['Flights with a cost', t.flightsWithCost],
        ['Cost per flight hour (flights with a cost)', cell(t.perHour)],
        ['All-in cost per flight hour', cell(t.allInPerHour)],
        ['Not counted: no exchange rate', r.missing.length ? r.missing.length + ' entries (' + currencies.join(', ') + ')' : ''],
      ];
    }
    case 'categories': {
      const rows = FLIGHT_COST_CATEGORIES_.map(function (c) {
        return [c[1], costsAmount_(r.flights.reduce(function (s, f) { return s + (f.amounts[c[0]] || 0); }, 0))];
      });
      const known = LISTS.filter(function (l) { return l.key === 'expenseCategories'; })[0].values;
      const names = known.slice();
      r.expenses.forEach(function (e) {
        const n = String(e.category || '').trim() || 'Uncategorised';
        if (names.indexOf(n) === -1) names.push(n);
      });
      names.forEach(function (n) {
        const sum = r.expenses
          .filter(function (e) { return (String(e.category || '').trim() || 'Uncategorised') === n; })
          .reduce(function (s, e) { return s + e.amount; }, 0);
        rows.push([n, costsAmount_(sum)]);
      });
      return rows;
    }
    case 'months': {
      const months = {};
      const month = function (d) { return dayText_(d).slice(0, 7); };
      const at = function (d) { return months[month(d)] || (months[month(d)] = { flights: 0, expenses: 0, hours: 0 }); };
      r.flights.forEach(function (f) { const m = at(f.date); m.flights += f.flightCost + f.linked; m.hours += f.hours; });
      r.expenses.forEach(function (e) { at(e.date).expenses += e.amount; });
      return Object.keys(months).sort().map(function (k) {
        const m = months[k];
        return [k, costsAmount_(m.flights), costsAmount_(m.expenses), costsAmount_(m.flights + m.expenses), m.hours ? Math.round(m.hours * 10) / 10 : ''];
      });
    }
    case 'aircraft':
    case 'types': {
      const byAircraft = name === 'aircraft';
      const groups = {};
      r.flights.forEach(function (f) {
        const total = f.flightCost + f.linked;
        if (!(total > 0)) return;
        const key = String((byAircraft ? f.registration : f.type) || '').trim() || '(none)';
        const g = groups[key] || (groups[key] = { type: f.type, flights: 0, hours: 0, cost: 0 });
        g.flights++;
        g.hours += f.hours;
        g.cost += total;
        if (!g.type && f.type) g.type = f.type;
      });
      return Object.keys(groups)
        .sort(function (a, b) { return groups[b].cost - groups[a].cost || (a < b ? -1 : 1); })
        .map(function (k) {
          const g = groups[k];
          const row = [k];
          if (byAircraft) row.push(g.type || '');
          row.push(g.flights, Math.round(g.hours * 10) / 10, costsRound_(g.cost), g.hours > 0 ? costsRound_(g.cost / g.hours) : '');
          return row;
        });
    }
    case 'flights': {
      return r.flights
        .filter(function (f) { return f.flightCost + f.linked > 0; })
        .sort(function (a, b) { return b.date - a.date || (a.id < b.id ? 1 : -1); })
        .map(function (f) {
          const total = f.flightCost + f.linked;
          return [
            f.date, f.registration, f.type, f.hours || '',
            costsAmount_(f.amounts.rental || 0), costsAmount_(f.amounts.fuel || 0), costsAmount_(f.amounts.instructor || 0),
            costsAmount_(f.amounts.fees || 0), costsAmount_(f.amounts.other || 0), costsAmount_(f.linked),
            costsRound_(total), f.hours > 0 ? costsRound_(total / f.hours) : '',
          ];
        });
    }
    default:
      throw new Error('Unknown cost block "' + name + '".');
  }
}

/** The small cost block of the Dashboard: this year and all time, in the display currency. */
function costsDashboardRows_(input, today) {
  const year = dayParts_(today).year;
  const thisYear = costsTotals_(costsCompute_(input, daySerial_(year, 1, 1), daySerial_(year, 12, 31)));
  const all = costsTotals_(costsCompute_(input, null, null));
  const missing = costsCompute_(input, null, null).missing.length;
  return [
    ['Spent this year', costsRound_(thisYear.overall)],
    ['Spent in total', costsRound_(all.overall)],
    ['Cost per flight hour, this year', thisYear.perHour === '' ? '' : costsRound_(thisYear.perHour)],
    ['Not counted: no exchange rate', missing ? missing + ' entries' : ''],
  ];
}

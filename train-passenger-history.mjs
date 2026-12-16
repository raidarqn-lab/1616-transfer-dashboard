// This view consumes only recorded rides. It never creates schedule or attendance rows.
const folded = value => String(value ?? '').normalize('NFKC').toLowerCase().trim();

export function filterTrips(trips, {passenger, conductor, vip, train, carriage, from, through}) {
  const query = folded(passenger);
  const matches = [], people = new Set();
  let rides = 0;
  for (const trip of trips) {
    if (train && trip.id !== train) continue;
    if (from && trip.date < from || through && trip.date > through) continue;
    if (conductor && trip.ownerUid !== conductor) continue;
    if (vip && (trip.vipUid || 'none') !== vip) continue;
    const riders = trip.riders.filter(person =>
      (!carriage || String(person.carriage) === carriage) &&
      (!query || folded(person.name).includes(query) || person.uid.includes(query)));
    if (!riders.length) continue;
    matches.push({...trip, riders});
    for (const person of riders) people.add(person.uid);
    rides += riders.length;
  }
  return {matches, rides, people: people.size};
}

function namedOptions(trips, id, name) {
  // A renamed conductor can have several different labels on the original reports.
  const names = new Map();
  for (const trip of trips) {
    if (!trip[id]) continue;
    if (!names.has(trip[id])) names.set(trip[id], new Set());
    names.get(trip[id]).add(trip[name] || trip[id]);
  }
  return Array.from(names, ([uid, labels]) => [uid, [...labels].join(' / ')])
    .sort((a,b) => a[1].localeCompare(b[1]));
}

const departure = trip => trip.date + ' · ' + trip.time;

export function showManifest(root, trips, onPlayer, el, onCargo) {
  const filters = el('div', null, 'th-toolbar th-manifest-filters');
  const fields = {};
  function field(key, label, type, options) {
    const wrap = el('label');
    const input = el(options ? 'select' : 'input', null, type === 'search' ? 'th-search' : 'th-filter');
    if (options) {
      for (const [value, caption] of options) {
        const option = el('option', caption);
        option.value = value;
        if (value && value !== 'none') option.translate = false;
        input.append(option);
      }
    } else input.type = type;
    fields[key] = input;
    input.addEventListener(type === 'search' ? 'input' : 'change', render);
    wrap.append(el('span', label), input);
    filters.append(wrap);
    return input;
  }
  const passenger = field('passenger', 'Passenger', 'search');
  passenger.autocomplete = 'off';
  passenger.placeholder = 'Find player by name or player ID';
  field('conductor', 'Conductor', 'select', [['','All conductors'], ...namedOptions(trips, 'ownerUid', 'conductor')]);
  const vips = namedOptions(trips, 'vipUid', 'vip');
  if (trips.some(t => !t.vipUid)) vips.unshift(['none','No VIP']);
  field('vip', 'VIP', 'select', [['','All VIPs'], ...vips]);
  const cars = [...new Set(trips.flatMap(t => t.riders.map(r => r.carriage)))].sort((a,b) => a-b);
  field('carriage', 'Carriage', 'select', [['','All carriages'], ...cars.map(n => [String(n), n])]);
  field('train', 'Train', 'select', [['','All trains'], ...trips.map(t => [t.id, departure(t) + ' · ' + t.conductor])]);
  field('from', 'From', 'date');
  field('through', 'Through', 'date');
  const clear = el('button', 'Clear Filters', 'th-reset');
  clear.type = 'button';
  clear.onclick = () => {
    for (const input of Object.values(fields)) input.value = '';
    render();
    passenger.focus();
  };
  filters.append(clear);
  const totals = el('div', null, 'th-ride-totals');
  totals.setAttribute('role', 'status');
  const results = el('div', null, 'th-results');
  root.replaceChildren(filters, totals, results);

  function labelled(label, value) {
    const pair = el('span'), content = el('bdi', value);
    content.translate = false;
    pair.append(el('span', label), ' ', content);
    return pair;
  }
  function group(trip) {
    const section = el('section', null, 'th-month th-trip');
    const heading = el('div', null, 'th-month-heading');
    const clock = el('time', departure(trip));
    clock.dateTime = trip.date + 'T' + trip.time + ':00-02:00';
    const title = el('h3');
    title.append(clock);
    heading.append(title, el('span','Server time'), labelled('Conductor', trip.conductor));
    if (trip.vip) heading.append(labelled('VIP', trip.vip));
    heading.append(labelled('Passengers', trip.riders.length));
    if (trip.cargo && onCargo) {
      const views=el('div',null,'th-type-tabs');
      for (const [mode,name] of [['pocket','Pocket manifest'],['overhead','Overhead'],['heist','MD Heist'],['breakdown','Breakdown'],['inside','In carriage']]) {
        const button=el('button',name);
        button.type='button';
        button.onclick=()=>onCargo({mode,id:trip.id,trips});
        views.append(button);
      }
      heading.append(views);
    }
    section.append(heading);
    for (const number of cars) {
      const riders = trip.riders.filter(person => person.carriage === number);
      if (!riders.length) continue;
      const row = el('div', null, 'th-rider-row');
      const badge = labelled('Carriage', number);
      badge.className = 'th-carriage';
      const list = el('ul');
      for (const person of riders) {
        const item = el('li');
        const link = person.key && typeof onPlayer === 'function';
        const name = el(link ? 'button' : 'bdi', person.name, link ? 'th-player-link' : 'th-name');
        name.translate = false;
        name.title = person.uid;
        if (link) {
          name.type = 'button';
          name.onclick = () => onPlayer({key: person.key, name: person.name});
        }
        item.append(name);
        list.append(item);
      }
      row.append(badge, list);
      section.append(row);
    }
    return section;
  }
  function render() {
    const values = Object.fromEntries(Object.entries(fields).map(([key, input]) => [key, input.value]));
    const {matches, rides, people} = filterTrips(trips, values);
    totals.replaceChildren(labelled('Passenger rides', rides), labelled('Trains', matches.length),
      labelled('Passengers', people), el('span', 'Latest first', 'th-order'));
    results.replaceChildren(...matches.map(group));
    if (!matches.length) results.append(el('p', trips.length ? 'No matching train records' : 'No results yet.', 'th-empty'));
  }
  render();
}

/* Demo mode's event, which shows every feature of the app. Everyone and everything in it is made up. It is built when the demo opens, on the Classic template's setup, with its first day a Friday one to two weeks off, so what is coming up and what
   is late read as they would in a real event. space.js keeps it in a store of its own, which nothing else reads and leaving the demo empties. */
import { LIST_FIELDS, addDays, blankEntry, isoDate, newPlan } from '../base/model.js';
import { copy } from '../shared/rules.js';

const ID = 'demo-lake-house';
const GTG = 'GTG', DOING = 'In progress', TODO = 'Not started';

const HOUSEHOLDS = [['marlowe', 'Marlowe', 'Julian', 'Hosting'], ['okafor', 'Okafor', 'Ngozi', 'Vegetarian: Zuri'], ['castell', 'Castellanos', 'Rafael', 'Bringing the canoe'],
  ['lindqvist', 'Lindqvist', 'Astrid', 'Nut allergy: Henrik'], ['tran', 'Tran', 'Linh', ''], ['whitaker', 'Whitaker', 'Colette', 'Waiting on time off work']];
const PEOPLE = [      // name, household, age, RSVP, room, arrival, departure, notes
  ['Odette', 'marlowe', 'Adult', 'Yes', 'r1', 'Fri 2 PM', 'Mon 11 AM', 'Guest of honor'], ['Julian', 'marlowe', 'Adult', 'Yes', 'r2', 'Fri 1 PM', 'Mon 11 AM', ''], ['Priya', 'marlowe', 'Adult', 'Yes', 'r2', 'Fri 1 PM', 'Mon 11 AM', ''], ['Theo', 'marlowe', 'Kid', 'Yes', 'r3', 'Fri 1 PM', 'Mon 11 AM', ''],
  ['Ngozi', 'okafor', 'Adult', 'Yes', 'r4', 'Fri 4 PM', 'Mon 10 AM', ''], ['Desmond', 'okafor', 'Adult', 'Yes', 'r4', 'Fri 4 PM', 'Mon 10 AM', ''], ['Zuri', 'okafor', 'Kid', 'Yes', 'r3', 'Fri 4 PM', 'Mon 10 AM', 'Vegetarian'],
  ['Rafael', 'castell', 'Adult', 'Yes', 'r5', 'Fri 5 PM', 'Mon 9 AM', ''], ['Ines', 'castell', 'Adult', 'Yes', 'r5', 'Fri 5 PM', 'Mon 9 AM', ''], ['Nico', 'castell', 'Kid', 'Yes', 'r3', 'Fri 5 PM', 'Mon 9 AM', ''],
  ['Astrid', 'lindqvist', 'Adult', 'Yes', 'r6', 'Sat 9 AM', 'Mon 10 AM', ''], ['Henrik', 'lindqvist', 'Adult', 'Yes', 'r6', 'Sat 9 AM', 'Mon 10 AM', 'Nut allergy'],
  ['Linh', 'tran', 'Adult', 'Yes', 'r7', 'Fri 6 PM', 'Mon 11 AM', ''], ['Owen', 'tran', 'Adult', 'Yes', 'r7', 'Fri 6 PM', 'Mon 11 AM', ''], ['Pip', 'tran', 'Kid', 'Yes', 'r3', 'Fri 6 PM', 'Mon 11 AM', ''], ['Biscuit', 'tran', 'Pet', 'Yes', 'r7', 'Fri 6 PM', 'Mon 11 AM', 'A very good dog'],
  ['Colette', 'whitaker', 'Adult', 'Pending', '', '', '', ''], ['Graham', 'whitaker', 'Adult', 'No', '', '', '', '']];
const TEAMS = [['Dish Dashers', ['Julian', 'Ngozi', 'Rafael', 'Theo']], ['Table Setters', ['Priya', 'Ines', 'Astrid', 'Zuri']], ['Bonfire Crew', ['Desmond', 'Henrik', 'Owen', 'Nico']]];
const ROOMS = [['r1', 'Lake house', 'Primrose Suite', 'King bed, lake view', '#e9d8c4', '#b5654a'], ['r2', 'Lake house', 'Blue Heron Room', 'Queen bed', '#c9dbe6', '#33658a'], ['r3', 'Lake house', 'Bunk Loft', 'Four bunks and a rug fort', '#d9e4cf', '#5b8c5a'],
  ['r4', 'Lake house', 'Juniper Room', 'Queen bed and a cot', '#e3dcec', '#6d5a8d'], ['r5', 'Boathouse', 'Captain’s Cabin', 'Queen bed, up the ladder', '#dbe7e8', '#2a7f86'], ['r6', 'Garden cottage', 'Wisteria Room', 'Two twins', '#efe0ea', '#a8577e'], ['r7', 'Garden cottage', 'Sunroom', 'Sofa bed; dog welcome', '#f4e7c6', '#c98a1b']];
const DAYS = ['Campfire Friday', 'Regatta Saturday', 'Garden Party Sunday', 'Farewell Monday'];
/* The schedule: id, day, kind or meal, what, from, to, who leads, the rest. */
const M = (slot, source, crew) => ({ type: 'Meal', slot, meal: true, source, crew: crew ? [crew] : [] }), A = { type: 'Activity' }, P = { type: 'Schedule' }, V = { type: 'Travel' };
const SCHEDULE = [
  ['arrive', 1, P, 'Guests arrive', '15:00', '18:00', 'Priya', { status: DOING, helpers: ['Julian'], location: 'Lake house porch', notes: 'Keys, room cards and shirts are on the hall table' }],
  ['pizza', 1, M('Dinner', 'Make', 'Dish Dashers'), 'Wood-fired pizza and salad', '18:30', '', ['Rafael', 'Ines'], { status: GTG }],
  ['smores', 1, M('Dessert', 'Bring'), 'S’mores bar', '20:00', '', 'Owen', { status: GTG, helpers: ['Pip', 'Nico'] }],
  ['campfire', 1, A, 'Campfire stories', '20:30', '22:00', 'Desmond', { status: DOING, crew: ['Bonfire Crew'], location: 'Fire pit' }],
  ['pancakes', 2, M('Breakfast', 'Make', 'Table Setters'), 'Pancakes and fruit', '08:30', '', 'Ngozi', { status: GTG }],
  ['regatta', 2, A, 'Paddle-boat regatta', '10:00', '12:00', 'Julian', { status: DOING, helpers: ['Owen'], location: 'Dock', notes: 'Life jackets on before anyone steps on the dock' }],
  ['lunch', 2, M('Lunch', 'Shop locally', 'Dish Dashers'), 'Sandwich board', '12:30', '', 'Astrid', { status: TODO }],
  ['lawn', 2, A, 'Lawn games tournament', '14:00', '16:00', '', { status: TODO, location: 'Back lawn' }],
  ['tacos', 2, M('Dinner', 'Make', 'Bonfire Crew'), 'Taco night', '18:30', '', 'Ines', { status: DOING, helpers: ['Rafael'] }],
  ['talent', 2, A, 'Talent show', '20:00', '21:30', 'Linh', { status: TODO, helpers: ['Zuri'], location: 'Boathouse' }],
  ['brunch', 3, M('Brunch', 'Make', 'Table Setters'), 'Birthday brunch', '10:00', '', 'Priya', { status: DOING }],
  ['photo', 3, P, 'Group photo', '12:00', '12:30', 'Henrik', { status: GTG, location: 'Front steps', notes: 'Everyone in the event shirt' }],
  ['book', 3, A, 'Memory book table', '14:00', '16:00', 'Astrid', { status: DOING }],
  ['party', 3, M('Dinner', 'Catered', 'Dish Dashers'), 'Garden party dinner', '18:00', '', 'Ngozi', { status: GTG, location: 'Garden tent' }],
  ['cake', 3, M('Dessert', 'Deliver'), 'Lemon layer cake', '19:30', '', 'Linh', { status: DOING }],
  ['toasts', 3, A, 'Toasts and slideshow', '20:00', '21:00', 'Julian', { status: TODO, helpers: ['Theo'] }],
  ['togo', 4, M('Breakfast', 'Pick up on arrival', 'Bonfire Crew'), 'Grab-and-go breakfast', '08:00', '', '', { status: TODO }],
  ['packup', 4, P, 'Pack up and clean', '09:00', '', ['Desmond', 'Priya'], { status: TODO }],
  ['shuttle', 4, V, 'Airport shuttle', '09:30', '11:00', 'Owen', { status: GTG, location: 'Regional airport', notes: 'Castellanos and Lindqvist families' }],
  ['checkout', 4, P, 'Check-out', '11:00', '', 'Julian', { status: TODO }]];
/* Supplies: id, what, list, for, who, status, how many, unit, store, cost per, the rest. */
const SUPPLIES = [
  ['dough', 'Pizza dough', 'Shop', ['pizza'], 'Rafael', GTG, 8, 'piece', 'Maple Street Bakery', 3.5, { packed: true }], ['mozz', 'Mozzarella - fresh', 'Shop', ['pizza'], 'Ines', GTG, 4, 'lb', 'Harbor Foods', 7.25], ['greens', 'Salad greens', 'Shop', ['pizza', 'party'], 'Ines', TODO, 2, 'bag', 'Harbor Foods', 4.99, { each: true }],
  ['marsh', 'Marshmallows - jumbo', 'Shop', ['smores'], 'Owen', GTG, 3, 'bag', 'Harbor Foods', 3.79], ['choc', 'Chocolate bars', 'Shop', ['smores'], 'Owen', DOING, 2, 'box', 'Harbor Foods', 11.5, { notes: 'One box nut free' }],
  ['mix', 'Pancake mix', 'Shop', ['pancakes'], 'Ngozi', GTG, 2, 'box', 'Harbor Foods', 5.49], ['berries', 'Berries - mixed', 'Shop', ['pancakes', 'brunch'], 'Ngozi', TODO, 4, 'carton', 'Farm stand', 6, { each: true }], ['bread', 'Sandwich bread', 'Shop', ['lunch'], 'Astrid', TODO, 4, 'loaf', 'Maple Street Bakery', 6.5],
  ['tort', 'Tortillas - corn', 'Shop', ['tacos'], 'Ines', TODO, 5, 'dozen', 'Harbor Foods', 2.75], ['water', 'Sparkling water', 'Shop', ['pizza', 'tacos', 'party'], 'Henrik', DOING, 1, 'case', 'Harbor Foods', 8.99, { each: true }], ['ice', 'Ice', 'Shop', ['regatta', 'party'], '', TODO, 3, 'bag', 'Gas station', 3, { each: true }],
  ['plates', 'Plates - 10"', 'Shop', ['pizza', 'lunch', 'tacos'], 'Priya', GTG, 1, 'pack', 'Paper & Twine', 12, { each: true }], ['cater', 'Catering - garden party', 'Shop', ['party'], 'Ngozi', DOING, 1, '', 'Thyme & Table', 640, { notes: 'Deposit paid; the rest on delivery' }], ['cake', 'Lemon layer cake', 'Shop', ['cake'], 'Linh', DOING, 1, '', 'Maple Street Bakery', 95],
  ['tent', 'Tent - garden', 'Shop', ['party'], 'Desmond', GTG, 1, '', 'Tent rental', 210], ['album', 'Memory book', 'Shop', ['book'], 'Astrid', GTG, 1, '', 'Paper & Twine', 38], ['lights', 'String lights', 'Pack', ['party', 'talent'], 'Desmond', GTG, 6, 'set', '', null, { packed: true }], ['jackets', 'Life jackets - kid', 'Pack', ['regatta'], 'Rafael', TODO, 4, '', '', null],
  ['canoe', 'Canoe', 'Pack', ['regatta'], 'Rafael', TODO, 1, '', '', null], ['speaker', 'Speaker', 'Pack', ['talent', 'toasts'], 'Linh', DOING, 1, '', '', null], ['proj', 'Projector', 'Pack', ['toasts'], 'Julian', TODO, 1, '', '', null], ['pins', 'Colored pencils', 'Pack', ['book'], 'Zuri', GTG, 2, 'box', '', null, { packed: true }],
  ['bag1', 'Sleeping bags', 'Pack', [], ['Owen', 'Desmond'], TODO, 4, '', '', null, { notes: 'For the Bunk Loft' }], ['cooler', 'Cooler', 'Pack', ['regatta', 'lunch'], 'Henrik', TODO, 2, '', '', null], ['kit', 'First aid kit', 'Pack', [], 'Astrid', GTG, 1, '', '', null, { packed: true }], ['bowls', 'Dog bowls', 'Pack', [], 'Linh', TODO, 2, '', '', null]];
/* Tasks: what, who, status, then for the days themselves: stage, days from the first, time, for. */
const TASKS = [
  ['Send the invitations', 'Priya', GTG], ['Order shirts', 'Priya', GTG], ['Assign rooms', ['Julian', 'Priya'], DOING], ['Collect contributions', 'Henrik', DOING], ['Confirm the caterer’s head count', 'Ngozi', TODO, '', null, '', ['party']], ['Gather old photos for the slideshow', 'Theo', DOING, '', null, '', ['toasts']],
  ['Write the toast', 'Julian', TODO, '', null, '', ['toasts']], ['Make the regatta trophy', '', TODO, '', null, '', ['regatta']],
  ['Shop for groceries', 'Ines', TODO, 'Day before', -1, '10:00'], ['Pick up the tent', 'Desmond', TODO, 'Day before', -1, '14:00', ['party']], ['Load the canoe', 'Rafael', TODO, 'Day before', -1, '17:00', ['regatta']],
  ['Pick up the keys', 'Julian', TODO, 'Arrival', 0, '13:00', ['arrive'], 'Lockbox by the side door'], ['Put a name card on every door', ['Theo', 'Zuri'], TODO, 'Arrival', 0, '13:30', ['arrive']], ['Chill the drinks', 'Henrik', TODO, 'Arrival', 0, '14:00'], ['Light the pizza oven', 'Rafael', TODO, 'Arrival', 0, '17:00', ['pizza']],
  ['Pitch the tent', 'Desmond', TODO, 'Party setup', 2, '13:00', ['party']], ['Hang the string lights', ['Owen', 'Nico'], TODO, 'Party setup', 2, '15:00', ['party']], ['Set the tables', 'Table Setters', TODO, 'Party setup', 2, '16:30', ['party'], '- Cloths\n- Plates and cutlery\n- Flowers from the garden'], ['Test the slideshow', 'Theo', TODO, 'Party setup', 2, '17:00', ['toasts']],
  ['Strip the beds', '', TODO, 'Pack-up', 3, '08:30', ['packup']], ['Run the dishwasher', 'Dish Dashers', TODO, 'Pack-up', 3, '09:00', ['packup']], ['Take out the trash', 'Bonfire Crew', TODO, 'Pack-up', 3, '09:30', ['packup']], ['Walk through every room', 'Priya', TODO, 'Check-out', 3, '10:30', ['checkout']], ['Return the keys', 'Julian', TODO, 'Check-out', 3, '11:00', ['checkout']]];
const SHIRTS = [['Odette', 'Adult M'], ['Julian', 'Adult L'], ['Priya', 'Adult S'], ['Theo', 'Youth M'], ['Ngozi', 'Adult M'], ['Desmond', 'Adult XL'], ['Zuri', 'Youth S'], ['Rafael', 'Adult L'], ['Ines', 'Adult S'], ['Nico', 'Youth M'], ['Astrid', 'Adult M'], ['Henrik', 'Adult L'], ['Linh', 'Adult S'], ['Owen', 'Adult M'], ['Pip', 'Youth S']];
const GIVEN = [['Ngozi & Desmond Okafor', 300, GTG, ['party'], []], ['Rafael & Ines Castellanos', 200, GTG, ['pizza', 'tacos'], []], ['Astrid & Henrik Lindqvist', 250, GTG, [], ['tent', 'album']], ['Linh & Owen Tran', 150, DOING, ['cake'], []], ['Julian & Priya Marlowe', 400, GTG, [], []], ['Colette Whitaker', null, TODO, [], []]];
const RECEIPTS = [['Caterer’s deposit', 'Ngozi', 320, 1, 'Thyme & Table', [['Garden party, deposit', 320]]], ['Tent rental', 'Desmond', 210, 1, 'Tent rental', [['Tent, 20 x 20', 180], ['Delivery', 30]]], ['Memory book', 'Astrid', 38, 1, 'Paper & Twine', [['Memory book', 38]]], ['Groceries, first run', 'Ines', 86.4, 1, 'Harbor Foods', [['Mozzarella', 29], ['Marshmallows', 11.37], ['Pancake mix', 10.98], ['Sparkling water', 26.97], ['Lemons', 8.08]]], ['Pizza dough', 'Rafael', 28, 0]];
const IDEAS = [['Four generations on the porch swing', true], ['Everyone in their shirts on the front steps', false], ['The regatta trophy, held up', false], ['Odette blowing out the candles', false], ['Biscuit in a life jacket', false]];
const LOG = [[1, 9, 12, 'Priya', 'Added to Tasks', 'Make the regatta trophy', 'rows', 'task-08'], [1, 20, 41, 'Ngozi', 'Status: In progress → GTG', 'Garden party dinner', 'entries', 'party'], [2, 18, 5, 'Desmond', 'Status: Not started → GTG', 'Tent - garden', 'rows', 'sup-tent'], [2, 12, 30, 'Linh', 'Lead: — → Linh', 'Talent show', 'entries', 'talent'],
  [3, 19, 22, 'Rafael', 'From: 18:00 → 18:30', 'Wood-fired pizza and salad', 'entries', 'pizza'], [4, 8, 47, 'Astrid', 'Added to Receipts', 'Memory book', 'rows', 'rcpt-3'], [5, 21, 3, 'Julian', 'Room: — → Bunk Loft', 'Pip', 'rows', 'who-15'], [6, 10, 15, 'Julian', 'Made the event from Classic', '', '', '']];

/* ---------- the pictures, drawn here ---------- */
const paint = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); return c.toDataURL('image/jpeg', 0.86); };
const roomPicture = (wall, cloth, i) => paint(720, 480, g => {
  const box = (x, y, w, h, fill, r = 0) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  box(0, 0, 720, 330, wall); box(0, 330, 720, 150, '#b98d62');
  for (let x = -40; x < 720; x += 90) { g.strokeStyle = 'rgb(0 0 0 / .08)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 40, 330); g.lineTo(x, 480); g.stroke(); }
  const wx = i % 2 ? 470 : 80, sky = g.createLinearGradient(0, 60, 0, 220); sky.addColorStop(0, '#8ec7ee'); sky.addColorStop(1, '#e8f5fb');
  box(wx - 10, 50, 170, 180, '#fff', 6); box(wx, 60, 150, 160, sky, 3); box(wx, 170, 150, 50, '#6fa77a', 3); box(wx + 72, 60, 6, 160, '#fff');
  const bx = i % 2 ? 70 : 300;
  box(bx, 210, 330, 150, '#8a6141', 14); box(bx + 10, 290, 310, 110, '#fff', 12); box(bx + 10, 325, 310, 90, cloth, 12); box(bx + 30, 268, 120, 50, '#fbfbf8', 16); box(bx + 180, 268, 120, 50, '#fbfbf8', 16);
  const lx = i % 2 ? 420 : 235; box(lx, 300, 46, 90, '#6f4d34', 4); box(lx + 20, 262, 6, 40, '#444'); g.fillStyle = '#ffe9a8'; g.beginPath(); g.moveTo(lx + 8, 264); g.lineTo(lx + 14, 226); g.lineTo(lx + 32, 226); g.lineTo(lx + 38, 264); g.fill();
});
const receiptPicture = (store, lines, total) => paint(480, 620, g => {
  g.fillStyle = '#d9d4cb'; g.fillRect(0, 0, 480, 620); g.fillStyle = '#fdfdfb'; g.fillRect(50, 30, 380, 560); g.fillStyle = '#222'; g.textAlign = 'center';
  g.font = '600 30px ui-monospace, Menlo, monospace'; g.fillText(store, 240, 95); g.font = '20px ui-monospace, Menlo, monospace';
  const line = (a, b, y) => { g.textAlign = 'left'; g.fillText(a, 78, y); g.textAlign = 'right'; g.fillText(b.toFixed(2), 402, y); };
  lines.forEach(([a, b], i) => line(a, b, 165 + i * 42)); g.fillRect(78, 190 + lines.length * 42, 324, 2); g.font = '600 24px ui-monospace, Menlo, monospace'; line('TOTAL', total, 235 + lines.length * 42);
  g.textAlign = 'center'; g.font = '18px ui-monospace, Menlo, monospace'; g.fillText('DEMO, NOT A REAL RECEIPT', 240, 560);
});

/** The demo's event as an import pack. @param {object} classic  the Classic template's setup (meta/config)  @param {Date} [now] */
export function demoPack(classic, now = new Date()) {
  const today = isoDate(now), first = addDays(today, 7 + (12 - now.getDay()) % 7), on = n => n == null ? '' : addDays(first, n);      // the first Friday at least a week off
  const cfg = copy(classic), tbl = id => cfg.tables.find(t => t.id === id), list = v => Array.isArray(v) ? v : v ? [v] : [], docs = [], files = {}, canDraw = typeof document !== 'undefined';
  cfg.sections = cfg.sections.map((s, i) => Object.assign(s, { note: DAYS[i] || '' }));
  tbl('rooms').fields.find(f => f.key === 'building').options = [...new Set(ROOMS.map(r => r[1]))];
  cfg.tables.push({ id: 'photo-ideas', name: 'Photo ideas', list: true, fields: LIST_FIELDS() });
  cfg.tax = { on: true, rate: 8 };
  cfg.boards = { overview: [{ id: 'figures', kind: 'figures', show: ['done', 'led', 'shopped', 'packed', 'todo', 'run', 'budget', 'deficit'] }, { id: 'sections', kind: 'sections', as: 'cards' }, { id: 'slots', kind: 'slots' },
    { id: 'who', kind: 'people', n: 6 }, { id: 'types', kind: 'chart', what: 'rows', by: 'type', as: 'progress', size: 'half' }, { id: 'stores', kind: 'chart', what: 'table:supplies', by: 'field:where', as: 'bars', size: 'half' }] };
  const row = (id, t, i, data) => docs.push({ path: 'rows/' + id, data: Object.assign({ t, seq: (i + 1) * 10 }, data) });
  const picture = (name, url) => { if (!canDraw) return ''; const p = 'files/' + ID + '/' + name; files[p] = url(); return p; };
  SCHEDULE.forEach(([id, day, kind, title, start, end, owner, more], i) => docs.push({ path: 'entries/' + id, data: blankEntry(Object.assign({ sec: 'd' + day, seq: (i + 1) * 10, title, start, end, owner }, kind, more)) }));
  SUPPLIES.forEach(([id, title, kind, to, dri, status, qty, unit, where, costper, more], i) => row('sup-' + id, 'supplies', i, Object.assign({ title, kind, for: to, dri: list(dri), helpers: [], status, packed: false, qty, each: false, unit, where, costper, notes: '' }, more)));
  TASKS.forEach(([title, dri, status, when = '', day = null, at = '', to = [], notes = ''], i) => row('task-' + String(i + 1).padStart(2, '0'), 'tasks', i, { title, kind: 'TODO', when, day: on(day), at, for: to, dri: list(dri), helpers: [], status, notes }));
  HOUSEHOLDS.forEach(([id, household, contact, notes], i) => row('hh-' + id, 'rsvps', i, { household, contact, notes }));
  ROOMS.forEach(([id, building, room, notes, wall, cloth], i) => row('room-' + id, 'rooms', i, { building, room, notes, photo: picture('room-' + (i + 1) + '.jpg', () => roomPicture(wall, cloth, i)) }));
  PEOPLE.forEach(([name, hh, age, rsvp, room, arrival, departure, notes], i) => row('who-' + String(i + 1).padStart(2, '0'), 'people', i, { name, household: 'hh-' + hh, age, rsvp, room: room && 'room-' + room, arrival, departure, notes }));
  SHIRTS.forEach(([person, size], i) => row('shirt-' + (i + 1), 'shirts', i, { person, size, order: 'Priya', ordered: addDays(today, -12), notes: '' }));
  GIVEN.forEach(([name, amount, status, toward, items], i) => row('gift-' + (i + 1), 'contributions', i, { name, amount, status, toward, towarditems: items.map(x => 'sup-' + x), notes: '' }));
  RECEIPTS.forEach(([title, paidby, amount, pic, store, lines], i) => row('rcpt-' + (i + 1), 'receipts', i, { title, paidby, amount, notes: '', photo: pic ? picture('receipt-' + (i + 1) + '.jpg', () => receiptPicture(store, lines, amount)) : '' }));
  IDEAS.forEach(([title, done], i) => row('idea-' + (i + 1), 'photo-ideas', i, { title, done, photo: '' }));
  LOG.forEach(([ago, h, m, by, label, name, rc, rid], i) => { const ms = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ago, h, m).getTime(); docs.push({ path: 'log/' + ms.toString(36) + '-' + i, data: { ms, by, label, row: name, rc, rid, ch: [], big: false, undone: false, undoOf: '' } }); });
  const people = { people: PEOPLE.map(([name], i) => ({ id: 'p' + (i + 1), name, note: '' })), teams: TEAMS.map(([name, members], i) => ({ id: 'g' + (i + 1), name, members, note: '' })) };
  const pack = newPlan({ id: ID, name: 'Odette’s 80th at the Lake', first, days: 4, config: cfg, people, docs, from: 'tpl-classic' });
  pack.plan.venue = 'Willow Bend Lake House';
  return Object.assign(pack, { files });
}

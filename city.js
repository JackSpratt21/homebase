// The impossible city. It starts as three huts on 1 January and gets one new thing every day.
// Each week also has a big build: a hole in the ground on Monday, finished on Sunday, and it's a secret until then.
// Everything is worked out from the date, so there's nothing to save, it grows while the iPad is off, and any day
// of any year can be drawn again. Only what I ask for and what I guess are saved (db.city), and they sync.
'use strict';

const CITY_KEY = 'homebase-city';
const CITY_IDLE = 10 * 60000; // leave the home screen alone this long and the city fills it
const CITY_FROM = 2026; // the first year there is
let cityIdle = navigator.standalone === true; // for this device only. On from the start for the iPad's app
try {
  cityIdle = JSON.parse(localStorage.getItem(CITY_KEY)) ?? cityIdle;
} catch (e) {
  /* first run, or storage is blocked */
}

/* ----- What there is ----- */
// [what it's called, other names for it, what it's called when it's a big build]
const THINGS = {
  // Can be a big build
  teapot: ['teapot', 'tea pot|kettle|pot of tea', 'a giant teapot'],
  coaster: ['rollercoaster', 'roller coaster|coaster|theme park', 'a rollercoaster'],
  whale: ['whale skeleton', 'whale|skeleton|bones|whale bones|fish skeleton', 'a whale skeleton'],
  ufo: ['flying saucer', 'spaceship|space ship|ufo|crashed spaceship|alien ship', 'a crashed spaceship'],
  duck: ['rubber duck', 'duck', 'a giant rubber duck'],
  pawn: ['chess piece', 'pawn|chess|chess pawn', 'a giant chess piece'],
  piano: ['piano', 'grand piano', 'a giant piano'],
  books: ['pile of books', 'books|book|stack of books|library', 'a giant pile of books'],
  cactus: ['cactus', 'cactus plant', 'a giant cactus'],
  octopus: ['octopus', 'squid|kraken', 'a giant octopus'],
  snail: ['snail', 'snail shell', 'a giant snail'],
  mushroom: ['toadstool', 'mushroom', 'a giant toadstool'],
  icecream: ['ice cream', 'icecream|ice cream cone|cone', 'a giant ice cream'],
  cake: ['cake', 'birthday cake|wedding cake', 'a giant birthday cake'],
  umbrella: ['umbrella', 'parasol|beach umbrella', 'a giant umbrella'],
  gramophone: ['gramophone', 'record player|phonograph', 'a giant gramophone'],
  phonebox: ['phone box', 'phonebox|telephone box|phone booth|telephone', 'a giant phone box'],
  anchor: ['anchor', 'ship anchor', 'a giant anchor'],
  crown: ['crown', 'kings crown|queens crown', 'a giant crown'],
  dice: ['pair of dice', 'dice|die', 'a pair of giant dice'],
  cube: ['puzzle cube', 'cube|rubiks cube|rubix cube|rubik cube', 'a giant puzzle cube'],
  trophy: ['trophy', 'cup|gold cup', 'a giant trophy'],
  boot: ['boot', 'shoe|welly', 'a giant boot'],
  hat: ['top hat', 'hat|magic hat|rabbit|magicians hat|rabbit in a hat', 'a giant top hat'],
  volcano: ['volcano', 'mountain', 'a volcano'],
  egg: ['egg', 'dragon egg|dinosaur egg|easter egg', 'a giant egg'],
  robot: ['robot', 'android', 'a giant robot'],
  maze: ['hedge maze', 'maze|labyrinth', 'a hedge maze'],
  submarine: ['submarine', 'sub|yellow submarine', 'a submarine'],
  hand: ['stone hand', 'hand', 'a giant hand coming out of the ground'],
  bulb: ['light bulb', 'bulb|lightbulb|lamp', 'a giant light bulb'],
  hourglass: ['hourglass', 'hour glass|sand timer|egg timer', 'a giant hourglass'],
  kettlebell: ['kettlebell', 'kettle bell|weight|dumbbell', 'a giant kettlebell'],
  burger: ['burger', 'hamburger|cheeseburger', 'a giant burger'],
  doughnut: ['doughnut', 'donut', 'a giant doughnut'],
  pencil: ['pencil', 'pen|crayon', 'a giant pencil'],
  chair: ['chair', 'seat|stool', 'a giant chair'],
  bath: ['bathtub', 'bath|bath tub|tub', 'a giant bathtub'],
  horse: ['horse statue', 'horse|pony|statue of a horse', 'a giant horse statue'],
  snowman: ['snowman', 'snow man', 'a giant snowman'],
  lighthouse: ['lighthouse', 'light house', 'a giant lighthouse'],
  castle: ['castle', 'fort|fortress|palace', 'a castle'],
  pyramid: ['pyramid', 'pyramids', 'a pyramid'],
  wheel: ['big wheel', 'ferris wheel|wheel|london eye', 'a big wheel'],
  windmill: ['windmill', 'wind mill|mill', 'a giant windmill'],
  rocket: ['rocket', 'space rocket|space shuttle|missile', 'a rocket'],
  observatory: ['observatory', 'telescope', 'an observatory'],
  penrose: ['impossible triangle', 'triangle|penrose triangle', 'an impossible triangle'],
  stadium: ['stadium', 'football stadium|arena|football pitch|croke park', 'a stadium'],
  ship: ['pirate ship', 'ship|boat|sailing ship', 'a ship on top of a building'],
  tree: ['treehouse tree', 'giant tree|tree house|treehouse|big tree|tree', 'the biggest tree in the city'],
  waterfall: ['waterfall', 'water fall|waterfall tower', 'a waterfall that runs uphill'],
  fork: ['tuning fork', 'fork', 'a giant tuning fork'],
  moon: ['moon tower', 'moon|the moon', 'a tower that caught the moon'],
  cathedral: ['cathedral', 'church|chapel', 'a cathedral'],
  clock: ['clock tower', 'clock|big ben', 'a clock tower'],
  dome: ['glass garden', 'dome|biodome|glass dome|garden', 'a garden under glass'],
  heap: ['heap of houses', 'houses|pile of houses|stack of houses', 'a heap of houses'],
  // Only ever small
  tall: ['tower', 'skyscraper|tower block|flats|office|tall building'],
  house: ['house', 'home|cottage'],
  leaning: ['leaning tower', 'tower of pisa|crooked tower'],
  upside: ['upside-down house', 'upside down house'],
  stilts: ['house on stilts', 'stilt house'],
  stairs: ['staircase', 'stairs|steps'],
  door: ['door', 'doorway|portal'],
  park: ['park', 'forest|trees|woods|playground'],
  pond: ['pond', 'lake|pool|swimming pool'],
  fountain: ['fountain', 'water fountain'],
  lamps: ['row of lamps', 'street lamps|street lights|lamps|lights'],
  market: ['market', 'shops|shop|stalls'],
  greenhouse: ['greenhouse', 'green house'],
  balloon: ['balloon', 'hot air balloon|air balloon'],
  statue: ['statue', 'monument'],
  bell: ['bell tower', 'bell'],
  pub: ['pub', 'bar'],
  stables: ['stables', 'stable|horses|farm|barn'],
  gym: ['gym', 'weights room'],
  xmas: ['Christmas tree', 'xmas tree|christmas'],
  gate: ['gate', 'arch|archway'],
  stack: ['skyscraper', 'big tower'],
  twist: ['twisted tower', 'twisty tower|spiral tower'],
  needle: ['space needle', 'needle|radio tower|tv tower|the spire|spire'],
  twins: ['pair of towers', 'two towers|towers|bridge|sky bridge'],
  hollow: ['tower with a hole in it', 'hollow tower'],
  flared: ['tower that gets wider', 'upside down tower|upside-down tower'],
  endless: ['endless staircase', 'endless stairs|staircase that never ends']
};
// Something added later needs the first year it can turn up, as in ['kite', 'kites', 'a giant kite', 2028].
// Without it, every city already built would change.
const buildsIn = year => Object.keys(THINGS).filter(k => THINGS[k][2] && !(THINGS[k][3] > year));
// Said without "to the city", these are still clearly for the city and not a job for my list
const CITY_SIZED = 'lighthouse castle pyramid wheel windmill rocket observatory stadium cathedral volcano coaster ufo waterfall tall stack twist needle leaning endless maze statue fountain moon whale snowman robot'.split(' ');

// One a day. The number is how often it turns up.
const DAILY = Object.entries({ house: 9, tall: 9, leaning: 3, upside: 4, stilts: 4, stairs: 3, door: 3, park: 5, pond: 3, fountain: 2, lamps: 2, market: 3, greenhouse: 3, balloon: 4, statue: 2, bell: 2, pub: 2, stables: 2, gym: 1, stack: 1, twist: 1, needle: 1, twins: 1, hollow: 1, flared: 2, endless: 1, gate: 1 });
const ODD_NAMES =
  'crooked|sleepy|borrowed|backwards|quiet|left-handed|copper|midnight|forgetful|velvet|tilted|weightless|lopsided|stubborn|echoing|polite|unfinished|second-hand|shy|wandering|upstairs|haunted|bottomless|impatient|musical|magnetic|homesick|secret|spare|whispering|overdue|clockwork|imaginary|glow-in-the-dark|nearly invisible|suspicious|waterproof|accidental|yawning|runaway|folding|travelling|absent-minded|upholstered|two-sided|curious|reluctant|bashful|rented|misplaced|famous|patient|underground|retired|part-time|lucky'.split('|');
const ODD_LINES = [
  'It wasn’t on the plans.',
  'Nobody saw it arrive.',
  'The neighbours have questions.',
  'It’s bigger on the inside.',
  'It faces a different way every morning.',
  'It hums when it rains.',
  'Please don’t feed it.',
  'It only casts a shadow on Tuesdays.',
  'You can get there, but not back.',
  'It was here yesterday too, it says.',
  'The map refuses to show it.',
  'It leans in when you talk to it.',
  'Somebody has already lost a key in it.',
  'It’s older than the city.',
  'The delivery came with one screw left over.',
  'It’s only there if you look.',
  'The paint is still wet.',
  'It has a very good view of itself.',
  'It was cheaper than fixing the road.',
  'It’s exactly one step too far away.',
  'The council says it’s temporary.',
  'It keeps its own time.',
  'It’s holding up more than you’d think.',
  'Two people have the only key.',
  'It moved a bit when nobody was looking.',
  'The echo answers first.',
  'It’s waiting for somebody.',
  'It smells of toast.',
  'It has never been seen from the back.',
  'There’s a queue already.'
];
const OWN_LINES = {
  stairs: ['They don’t go anywhere yet.', 'Up is the only way down.'],
  door: ['It opens onto the same street.', 'Nobody has tried the handle.'],
  upside: ['The rug is on the ceiling.', 'Mind the light fitting on the way in.'],
  park: ['The trees are all slightly out of tune.', 'Keep off the clouds.'],
  pond: ['It’s deeper than the island.', 'The fish were here first.'],
  balloon: ['It’s tied down, for now.', 'It’s been trying to leave all day.'],
  pub: ['Last orders were yesterday.', 'The quiz is every night, and nobody has won.'],
  stables: ['The horse chose the spot.', 'There’s one stable more than there are horses.'],
  gym: ['The lift is out of order, on purpose.'],
  endless: ['The people on it seem fine.'],
  leaning: ['It’s straight. Everything else is leaning.'],
  bell: ['It rings a minute early.'],
  lamps: ['They light up a street that isn’t there yet.']
};
// Days that always get the same thing
const CITY_DAYS = {
  '01-01': ['camp', 'the first three huts', 'Everything starts here.'],
  '02-14': ['pond', 'the pond for two', 'There’s only one bench.'],
  '02-29': ['door', 'the spare day', 'It’s only open every four years.'],
  '03-17': ['pub', 'the St Patrick’s Day pub', 'It’s very loud for something that small.'],
  '10-31': ['leaning', 'the haunted house', 'The lights go on by themselves.'],
  '12-24': ['ship', 'the ship that’s running late', 'It has a lot of deliveries tonight.'],
  '12-25': ['xmas', 'the Christmas tree', 'Happy Christmas.'],
  '12-31': ['lamps', 'the last lamps of the year', 'Somebody has to leave a light on.']
};
const BUILD_LINES = [
  'There’s a big hole in the ground, and two cranes.',
  'The foundations are in.',
  'It’s starting to come up out of the ground.',
  'It’s about half built.',
  'It’s nearly at the top.',
  'It’s all there under the scaffolding. The lights aren’t on yet.',
  'It’s finished, and the lights are on.'
];

/* ----- Where and when ----- */
const cityLast = year => Math.round((new Date(year, 11, 31) - new Date(year, 0, 1)) / 86400000) + 1;
const cityDate = (year, day) => new Date(year, 0, day);
const cityToday = (d = new Date()) => ({
  year: d.getFullYear(),
  day: Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(d.getFullYear(), 0, 1)) / 86400000) + 1
});
const inShuffle = (list, rand) => {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const cityPlans = {};
// The whole year: the islands, what lands on them and when. Never changes, whatever I ask for or guess.
function cityPlan(year) {
  if (cityPlans[year]) return cityPlans[year];
  const rand = cityDice('city' + year),
    last = cityLast(year),
    blocks = new Map(),
    order = [];
  // Islands are four plots across, with a gap between them
  for (let bx = -6; bx <= 6; bx++)
    for (let by = -6; by <= 6; by++)
      blocks.set(bx + ',' + by, {
        bx,
        by,
        far: Math.sqrt(bx * bx + by * by) + rand() * 1.1,
        z: (bx + by) * -0.55 + rand() * 1.3,
        paint: WALLS[Math.floor(rand() * 4)],
        free: Array.from({ length: 16 }, (_, i) => [i % 4, i >> 2]),
        items: [],
        big: 0,
        from: 0
      });
  const start = blocks.get('0,0');
  start.far = -5;
  const around = b => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => blocks.get(b.bx + x + ',' + (b.by + y))).filter(Boolean);
  const choose = (day, fits, loose) => {
    let best = null,
      least = Infinity;
    for (const b of blocks.values()) {
      if (!(b === start || b.from || around(b).some(n => n.from)) || !fits(b)) continue;
      const cost = b.far + rand() * loose + (b.from ? 0 : 0.9);
      if (cost < least) [best, least] = [b, cost];
    }
    if (!best.from) {
      best.from = day;
      order.push(best);
    }
    return best;
  };
  const put = (b, item, x, y, s) => {
    b.free = b.free.filter(([a, c]) => a < x || a >= x + s || c < y || c >= y + s);
    Object.assign(item, { x: b.bx * 5 + x, y: b.by * 5 + y, z: b.z, s, block: b });
    b.items.push(item);
    return item;
  };

  const builds = [],
    days = [null],
    names = new Set(),
    pool = buildsIn(year),
    queue = inShuffle(pool, rand),
    lines = inShuffle(ODD_LINES, rand),
    adjectives = inShuffle(ODD_NAMES, rand),
    bag = DAILY.flatMap(([k, n]) => Array(n).fill(k)),
    total = bag.length;
  let was = '',
    gap = null; // where something was forgotten, until something new grows there
  for (let day = 1; day <= last; day++) {
    const date = cityDate(year, day);
    if (date.getDay() === 1 && last - day >= 2) {
      const quarter = b => b.big < 2 && [[2, 2], [0, 2], [2, 0], [0, 0]].find(([x, y]) => [[0, 0], [1, 0], [0, 1], [1, 1]].every(([i, j]) => b.free.some(([a, c]) => a === x + i && c === y + j))),
        b = choose(day, quarter, 1.6),
        [x, y] = quarter(b);
      b.big++;
      const thing = queue[builds.length % queue.length];
      builds.push(
        put(b, { big: true, thing, paint: WALLS[Math.floor(rand() * 4)], day, end: Math.min(day + 6, last), key: dayKey(date), name: THINGS[thing][2] }, x, y, 2)
      );
    }
    // The city forgets. About every ten days something small and old is gone, and nobody remembers it.
    // Two days later something new grows in the gap. Big builds always stay.
    if (!gap && day > 45 && rand() < 0.13) {
      const old = days.slice(1, day - 40).filter(i => !i.until && !i.special);
      gap = old[Math.floor(rand() * old.length)];
      gap.until = day;
    }
    const grows = gap && day >= gap.until + 2 ? gap : null;
    if (grows) gap = null;
    const b = grows ? grows.block : choose(day, b => b.free.length, 1.4),
      [x, y] = grows ? [grows.x - b.bx * 5, grows.y - b.by * 5] : b.free[Math.floor(rand() * b.free.length)],
      special = CITY_DAYS[dayKey(date).slice(5)];
    let thing, name;
    // About one in five is something odd, and the rest make it look like a city
    do thing = rand() < 0.22 ? pool[Math.floor(rand() * pool.length)] : bag[Math.floor(rand() * total)];
    while (thing === was || (builds.length && thing === builds[builds.length - 1].thing));
    was = thing;
    do name = `the ${adjectives[Math.floor(rand() * adjectives.length)]} ${THINGS[thing][0]}`;
    while (names.has(name));
    names.add(name);
    const own = OWN_LINES[thing];
    let line = own && rand() < 0.5 ? own[Math.floor(rand() * own.length)] : lines[day % lines.length];
    if (grows) line = `It grew where ${grows.name} used to be.`;
    if (special) [thing, name, line] = special;
    days.push(put(b, { thing, name, line, day, special: !!special, over: grows, paint: rand() < 0.65 ? b.paint : WALLS[Math.floor(rand() * 4)] }, x, y, 1));
  }
  // For the creatures: what each neighbourhood is like
  const homes = order.map(b => ({
    from: b.from,
    hue: PAINT_HUE[b.paint],
    size: 0.7 + rand() * 0.7,
    bx: b.bx,
    by: b.by,
    near(o) {
      return Math.abs(o.bx - b.bx) + Math.abs(o.by - b.by) === 1;
    },
    room: day => Math.min(6, 3 + Math.floor(b.items.filter(i => i.day <= day).length / 3))
  }));
  return (cityPlans[year] = { year, last, order, builds, days, homes });
}
const cityLife = plan => creatureYear(plan.year, plan.homes, plan.last);

/* ----- What I asked for, and what I guessed ----- */
const cityMine = () => {
  const c = db.city && typeof db.city === 'object' ? db.city : {},
    ok = x => (x && typeof x === 'object' ? x : {});
  return { wishes: ok(c.wishes), guesses: ok(c.guesses) };
};
function cityItem(plan, day) {
  const item = plan.days[day],
    wish = cityMine().wishes[dayKey(cityDate(plan.year, day))];
  if (THINGS[wish]) return { ...item, thing: wish, name: `the ${THINGS[wish][0]}`, line: 'You asked for this one.', wish: true };
  // Something I asked for is never forgotten. It gets a new coat of paint instead.
  const under = item.over && cityItem(plan, item.over.day);
  return under && under.wish ? { ...item, thing: under.thing, name: under.name, line: 'It got a new coat of paint.', wish: true } : item;
}
// What has disappeared by a day
const forgotten = (plan, i, day) => i.until <= day && !(cityItem(plan, i.day).wish && !plan.days.some(o => o && o.over === i && o.day <= day));
// 0 is a hole in the ground and 6 is finished. The last week of the year is short, so it goes up faster.
const buildStage = (b, day) => (day >= b.end ? 6 : Math.round(((day - b.day) / (b.end - b.day)) * 6));
const buildOn = (plan, day) => plan.builds.find(b => day >= b.day && day <= b.end);

const plainWords = s =>
  ` ${s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;
const namesOf = thing => [THINGS[thing][0], ...THINGS[thing][1].split('|')];
// "A giant light house" should find the lighthouse
function findThing(said) {
  const s = plainWords(said).replace(/^ (?:a|an|the|another|some|my|one) /, ' ').replace(/ (?:giant|big|huge|massive|large|little|small|tiny|new|crashed) (?!wheel|tower|ben)/g, ' ');
  return Object.keys(THINGS).find(k => namesOf(k).some(n => plainWords(n) === s || plainWords(n + 's') === s)) || '';
}
function guessRight(thing, said) {
  const s = plainWords(said);
  return namesOf(thing).some(n => s.includes(plainWords(n)) || s.includes(plainWords(n + 's')));
}
// What a finished build says about my guess
function guessResult(b) {
  const g = cityMine().guesses[b.key];
  if (!g || typeof g.said !== 'string') return '';
  const right = guessRight(b.thing, g.said);
  return `You said ${g.said} on ${DAYS[fromKey(g.day).getDay()]}. ${right ? 'You were right!' : 'Not this time.'}`;
}
function buildText(plan, day) {
  const b = buildOn(plan, day);
  if (!b) return null;
  const stage = buildStage(b, day),
    done = stage === 6,
    g = cityMine().guesses[b.key];
  return {
    b,
    stage,
    done,
    top: done ? `The big build is ${b.name}` : `Big build, day ${day - b.day + 1} of ${b.end - b.day + 1}`,
    line: done ? guessResult(b) || BUILD_LINES[6] : BUILD_LINES[stage],
    guess: done ? '' : g && g.day <= dayKey(cityDate(plan.year, day)) ? `Your guess: ${g.said}.` : 'What do you think it is?'
  };
}
function cityNews() {
  const { year, day } = cityToday(),
    plan = cityPlan(year),
    item = cityItem(plan, day),
    build = buildText(plan, day),
    life = creaturesOn(cityLife(plan), day);
  return [
    `Today's new thing is ${item.name}. ${item.line}`,
    build && `${build.top}. ${build.line}`,
    life.kinds.length && `${plural(life.here.length, 'creature')} living there, and the commonest is the ${life.kinds[0].name}.`
  ]
    .filter(Boolean)
    .join(' ');
}
function keepCity(change) {
  remember();
  const mine = cityMine();
  change(mine);
  db.city = { wishes: { ...mine.wishes }, guesses: { ...mine.guesses } };
  save();
}
function cityWish(thing) {
  const d = new Date();
  let key;
  // One a day, and not instead of the first huts or the Christmas tree
  do {
    d.setDate(d.getDate() + 1);
    key = dayKey(d);
  } while (cityMine().wishes[key] || ['01-01', '12-25'].includes(key.slice(5)));
  keepCity(m => (m.wishes[key] = thing));
  const n = daysUntil(key),
    name = THINGS[thing][0],
    a = /s$/.test(name) && !/^(pair|row|pile|heap)/.test(name) ? 'Some' : /^[aeiou]/i.test(name) ? 'An' : 'A';
  return `${a} ${name} will turn up in the city ${n === 1 ? 'tomorrow' : 'on ' + (n < 7 ? DAYS[d.getDay()] : shortDate(key))}.`;
}
function cityGuess(said) {
  const { year, day } = cityToday(),
    b = buildOn(cityPlan(year), day);
  if (!b) return 'Nothing big is being built in the city right now.';
  if (day >= b.end) return `It's finished. It's ${b.name}.`;
  const text = said.trim().replace(/[.!?]+$/, '').slice(0, 60),
    old = cityMine().guesses[b.key];
  keepCity(m => (m.guesses[b.key] = { said: text, day: dayKey() }));
  return `${old ? 'Changed your guess to' : 'Your guess is'} ${text}. You'll find out ${b.end - day === 1 ? 'tomorrow' : 'on ' + DAYS[cityDate(year, b.end).getDay()]}.`;
}
function cityCommand(c, l) {
  let m;
  const here = route().page === 'city';
  if (/^(?:(?:open|show|see|go to)(?: me)? )?(?:the |my )?(?:impossible )?city$/.test(l)) {
    go('city');
    return '';
  }
  if (/^(?:(?:open|show|see|go to)(?: me)? )?(?:the |my )?iceberg$/.test(l)) {
    go('iceberg');
    return '';
  }
  if (/^(?:what(?:'s| is) (?:new|happening|going on) in (?:the |my )?(?:impossible )?city|(?:the |my )?city news)$/.test(l)) return cityNews();
  if ((m = c.match(/^(?:my )?city guess:? (?:it(?:'s| is) )?(.+)$/i))) return cityGuess(m[1]);
  if ((m = c.match(/^(?:i (?:think|guess|reckon|bet)(?: that)?|my guess is(?: that)?|maybe) (?:(?:it|the big build)(?:'s| is|'ll be| will be)(?: going to be)? )((?:a|an|the|some) .+)$/i)) && m[1].split(' ').length < 7) {
    const { year, day } = cityToday();
    if (here || buildOn(cityPlan(year), day)) return cityGuess(m[1]);
  }
  const forCity = c.match(/^(?:add|build|put|make)(?: me)? (.+?) (?:to|in|into|on) (?:the |my )?(?:impossible )?city$/i);
  if ((m = forCity || c.match(/^(?:add|build|put up|put)(?: me)? ((?:a|an|another|some) .+)$/i))) {
    const thing = findThing(m[1]);
    if (thing && (forCity || here || CITY_SIZED.includes(thing))) return cityWish(thing);
    if (forCity) return `I don't know how to build ${m[1]} yet. Try a lighthouse, a castle, a volcano, a robot or a rubber duck.`;
  }
  return null;
}
// For Gemini, when I ask out loud. It isn't told what the big build is, so it can't give it away.
const cityFacts = () => `My impossible city${route().page === 'city' ? ' (open on the screen now)' : ''}: ${cityNews()}`;

/* ----- Drawing it ----- */
const SKIES = {
  night: ['#0c1130', '#241f4a', '#3c2a5c'],
  dawn: ['#28356b', '#8a5a86', '#e39a80'],
  day: ['#2f6ea8', '#6aa6cf', '#bcd9e6'],
  dusk: ['#1d2558', '#6b4180', '#d9785f']
};
// The colours of the sky and how light it is, for a time of day and year
function citySky(now = new Date()) {
  const t = now.getHours() + now.getMinutes() / 60,
    long = 2.2 * Math.cos(((now.getMonth() + now.getDate() / 31 - 5.7) / 12) * Math.PI * 2), // longer days in June
    up = 6.8 - long,
    down = 18.9 + long * 1.1,
    part = (from, to) => inside((t - from) / (to - from), 0, 1),
    blend = (a, b, k) => SKIES[a].map((c, i) => cityMix(c, SKIES[b][i], k));
  if (t < up - 1 || t > down + 1) return { colours: SKIES.night, light: 0 };
  if (t < up) return { colours: blend('night', 'dawn', part(up - 1, up)), light: part(up - 1, up) * 0.4 };
  if (t < up + 1.2) return { colours: blend('dawn', 'day', part(up, up + 1.2)), light: 0.4 + part(up, up + 1.2) * 0.6 };
  if (t < down - 1.2) return { colours: SKIES.day, light: 1 };
  if (t < down) return { colours: blend('day', 'dusk', part(down - 1.2, down)), light: 1 - part(down - 1.2, down) * 0.6 };
  return { colours: blend('dusk', 'night', part(down, down + 1)), light: 0.4 - part(down, down + 1) * 0.4 };
}
const citySnow = date => date.getMonth() === 11 ? date.getDate() > 14 : date.getMonth() === 0 && date.getDate() < 11;
const flatten = (x, y, z) => [(x - y) * TILE, (x + y) * (TILE / 2) - z * LIFT];

class CityView {
  constructor(box, edges) {
    Object.assign(this, { box, edges, year: 0, day: 0, focus: null, view: null, movers: [], cranes: [], hits: [], tick: 0 });
    this.back = h('canvas');
    this.front = h('canvas');
    this.over = h('canvas', { className: 'city-over' });
    for (const c of [this.back, this.front, this.over]) c.setAttribute('aria-hidden', 'true');
    box.append(this.back, this.front, this.over);
    this.watch = new ResizeObserver(() => this.year && this.show());
    this.watch.observe(box);
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.timer = setInterval(() => (this.box.isConnected ? this.move() : this.stop()), 100);
    this.clock = setInterval(() => this.year && !document.hidden && !this.playing && this.show(), 10 * 60000); // the sky changes
  }
  stop() {
    clearInterval(this.timer);
    clearInterval(this.clock);
    this.watch.disconnect();
    for (const c of [this.back, this.front, this.over]) c.width = c.height = 0; // the iPad is slow to give the memory back
    if (cityView === this) cityView = null;
  }
  go(year, day, focus = null, quick = false) {
    Object.assign(this, { year, day, focus });
    this.show(quick);
  }
  // Works out how far to zoom out, so everything built so far fits
  aim(w, ht) {
    const { plan, day, focus, edges } = this,
      [top, bottom] = edges;
    if (focus) {
      const s = focus.s || 1,
        tall = focus.big ? 2 * CITY_ART[focus.thing].tall : 2,
        k = Math.min(w / (focus.big ? 330 : 250), (ht - top - bottom) / ((tall + 2) * LIFT + 60), 4),
        [x, y] = flatten(focus.x + s / 2, focus.y + s / 2, focus.z + tall * 0.42);
      return { k, x: w / 2 - x * k, y: top + (ht - top - bottom) / 2 - y * k };
    }
    let [l, r, t, b] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const o of plan.order) {
      if (o.from > day) continue;
      const X = o.bx * 5,
        Y = o.by * 5;
      l = Math.min(l, flatten(X, Y + 4, 0)[0]);
      r = Math.max(r, flatten(X + 4, Y, 0)[0]);
      b = Math.max(b, flatten(X + 4, Y + 4, o.z - 1.6)[1]);
      for (const i of o.items) if (i.day <= day && !(i.until <= day)) t = Math.min(t, flatten(i.x, i.y, i.z + CITY_ART[i.thing].tall * i.s)[1]);
    }
    const k = Math.min((w * 0.95) / (r - l), (ht - top - bottom) / (b - t), 1.9);
    return { k, x: w / 2 - ((l + r) / 2) * k, y: top + (ht - top - bottom) / 2 - ((t + b) / 2) * k };
  }
  show(quick) {
    const w = this.box.clientWidth,
      ht = this.box.clientHeight;
    if (!w || !ht || !this.year) return;
    this.plan = cityPlan(this.year);
    const to = this.aim(w, ht),
      was = this.view;
    // While the year is playing, the camera drifts instead of jumping
    this.view = quick && was && was.w === w ? { k: was.k + (to.k - was.k) * 0.16, x: was.x + (to.x - was.x) * 0.16, y: was.y + (to.y - was.y) * 0.16 } : to;
    Object.assign(this.view, { w, ht });
    const dpr = quick ? 1 : Math.min(2, devicePixelRatio || 1),
      canvas = quick ? this.front : this.back;
    canvas.width = w * dpr;
    canvas.height = ht * dpr;
    this.paint(canvas.getContext('2d'), dpr);
    if (!quick) {
      [this.front, this.back] = [this.back, this.front];
      this.over.before(this.front);
      this.front.className = 'city-new';
      this.back.className = '';
    }
    if (this.over.width !== w || this.over.height !== ht) Object.assign(this.over, { width: w, height: ht });
    this.populate(quick);
    this.move();
  }
  paint(g, dpr) {
    const { plan, day, year, view } = this,
      { w, ht } = view,
      now = new Date(),
      date = cityDate(year, day),
      { colours, light } = this.dark ? { colours: SKIES.night, light: 0 } : citySky(now),
      rand = cityDice('sky' + year),
      sky = g.createLinearGradient(0, 0, 0, ht);
    this.light = light;
    colours.forEach((c, i) => sky.addColorStop(i / 2, c));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = sky;
    g.fillRect(0, 0, w, ht);
    for (let i = 0; i < 90; i++) {
      g.globalAlpha = (0.2 + rand() * 0.6) * Math.max(0, 1 - light * 1.6);
      g.beginPath();
      g.arc(rand() * w, rand() * ht * 0.75, 0.5 + rand(), 0, 7);
      g.fillStyle = '#dfe6ff';
      g.fill();
    }
    g.globalAlpha = 1;
    g.beginPath();
    g.arc(w * 0.17, ht * 0.27, Math.min(w, ht) * 0.055, 0, 7);
    g.fillStyle = light > 0.5 ? '#fff6d8' : '#fde8c8';
    g.fill();
    const cloud = (y, alpha) => {
      g.fillStyle = light > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(168,140,205,${alpha * 0.8})`;
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        g.ellipse((i + rand() * 0.8) * (w / 8), y + rand() * 26, w * (0.09 + rand() * 0.08), 18 + rand() * 18, 0, 0, 7);
        g.fill();
      }
    };
    cloud(ht * 0.8, 0.14);
    cloud(ht * 0.9, 0.2);

    g.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.x, dpr * view.y);
    const snowy = citySnow(date),
      pen = new CityPen(g, light, snowy);
    this.hits = [];
    this.cranes = [];
    this.bones = [];
    this.life = creaturesOn(cityLife(plan), day);
    const open = plan.order.filter(b => b.from <= day).sort((a, b) => a.bx + a.by - b.bx - b.by || a.bx - b.bx),
      has = (x, y) => open.find(b => b.bx === x && b.by === y);
    for (const b of open) {
      this.link(pen, b, has(b.bx - 1, b.by), true);
      this.link(pen, b, has(b.bx, b.by - 1), false);
      this.island(pen, b, snowy);
      b.items
        .filter(i => i.day <= day && !forgotten(plan, i, day))
        .map(i => (i.big ? i : cityItem(plan, i.day)))
        .sort((a, c) => a.x + a.y + a.s - c.x - c.y - c.s)
        .forEach(i => this.place(pen, i));
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    cloud(ht * 0.985, 0.2);
  }
  place(pen, i) {
    const art = CITY_ART[i.thing],
      seed = `${this.year}/${i.day}/${i.thing}`,
      stage = i.big ? buildStage(i, this.day) : 6;
    pen.at(i.x + 0.03 * i.s, i.y + 0.03 * i.s, i.z, i.s * 0.94, seed);
    if (stage === 6) {
      if (i.big) pen.flat(0, 0, 0.004, 1, 1, PAINT.stone[1]);
      art.draw(pen, i.paint);
    } else this.cranes.push(...drawSite(pen, art, i.paint, stage));
    const [x, y] = flatten(i.x + i.s / 2, i.y + i.s / 2, i.z);
    this.hits.push({ item: i, x, y, half: i.s * TILE * 0.8, low: y + i.s * TILE * 0.4, top: y - art.tall * i.s * LIFT, depth: i.x + i.y + i.s });
  }
  island(pen, b, snowy) {
    const X = b.bx * 5 - 0.12,
      Y = b.by * 5 - 0.12,
      rand = cityDice(`rock${b.bx},${b.by}`),
      wide = 4.24;
    pen.at(X, Y, b.z, 1, 'i');
    const left = pen.p(0, wide, -0.3),
      mid = pen.p(wide, wide, -0.3),
      right = pen.p(wide, 0, -0.3),
      under = [];
    for (let i = 1; i < 7; i++) {
      const u = i / 7;
      under.push([right[0] + (left[0] - right[0]) * u, right[1] + 14 + Math.sin(u * Math.PI) * (66 + rand() * 26) + (i % 2) * 9]);
    }
    pen.fill([left, mid, right, ...under], '#4b3a52');
    pen.fill([left, mid, [mid[0] - 4, mid[1] + 24 + rand() * 12], ...under.slice(3)], '#5d4863');
    pen.box(0, 0, -0.3, wide, wide, 0.3, 'wood');
    pen.flat(0, 0, 0.001, wide, wide, snowy ? '#dfe9f4' : PAINT.leaf[0]);
    // Paths between the plots, where the creatures walk
    for (let i = 0; i < 5; i++) {
      const a = 0.12 + i;
      pen.line([pen.p(a, 0.05, 0.002), pen.p(a, wide - 0.05, 0.002)], snowy ? '#c3d2e4' : '#8fb98a', 2.4);
      pen.line([pen.p(0.05, a, 0.002), pen.p(wide - 0.05, a, 0.002)], snowy ? '#c3d2e4' : '#8fb98a', 2.4);
    }
    this.life.gone
      .filter(k => this.plan.order[k.last.block] === b)
      .slice(0, 3)
      .forEach((k, i) => {
        const x = mid[0] + (i - 1) * 40,
          y = mid[1] + 24 - Math.abs(i - 1) * 10;
        drawFossil(pen.g, x, y, 15, k);
        this.bones.push({ kind: k, x, y });
      });
  }
  // A little bridge from one island to the next. a is the one in front.
  link(pen, a, b, alongX) {
    if (!b) return;
    const [from, to, side] = alongX ? [[a.bx * 5, a.by * 5 + 2, a.z], [a.bx * 5 - 1, a.by * 5 + 2, b.z], [0, 0.34]] : [[a.bx * 5 + 2, a.by * 5, a.z], [a.bx * 5 + 2, a.by * 5 - 1, b.z], [0.34, 0]],
      at = (k, s, up = 0) => flatten(from[0] + (to[0] - from[0]) * k + side[0] * s, from[1] + (to[1] - from[1]) * k + side[1] * s, from[2] + (to[2] - from[2]) * k + Math.sin(k * Math.PI) * 0.25 + up),
      ks = [0, 0.2, 0.4, 0.6, 0.8, 1];
    pen.fill([...ks.map(k => at(k, 0)), ...ks.slice().reverse().map(k => at(k, 1))], PAINT.sand[1]);
    for (const s of [0, 1]) {
      pen.line(ks.map(k => at(k, s, 0.22)), PAINT.sand[0], 1.6);
      for (const k of ks) pen.line([at(k, s), at(k, s, 0.22)], PAINT.sand[0], 1);
    }
  }

  /* ----- The things that move ----- */
  // Finds the paths you can see, and gives each creature one to wander along
  populate(quick) {
    const nodes = new Map(),
      { plan, hits } = this,
      seen = (x, y, z) => {
        const [sx, sy] = flatten(x, y, z);
        return !hits.some(o => o.depth > x + y + 0.6 && sy < o.low - 4 && sy > o.top && Math.abs(sx - o.x) < o.half);
      };
    const paths = b => {
      if (nodes.has(b)) return nodes.get(b);
      const { bx, by, z } = plan.order[b],
        list = [],
        at = {};
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 5; j++)
          if (seen(bx * 5 + i, by * 5 + j, z)) list.push((at[i + ',' + j] = { i, j, x: bx * 5 + i, y: by * 5 + j, z, next: [] }));
      for (const n of list)
        for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const o = at[n.i + i + ',' + (n.j + j)];
          if (o && seen(n.x + i / 2, n.y + j / 2, z)) n.next.push(o);
        }
      nodes.set(b, list);
      return list;
    };
    const before = new Map(this.movers.map(m => [m.c.id, m]));
    this.movers = [];
    if (quick) return;
    for (const c of this.life.here) {
      const list = paths(c.block),
        kind = cityLife(plan).kinds[c.kind],
        old = before.get(c.id);
      // Some live on a roof with a garden on it
      const roof = c.id % 4 === 0 && hits.find(o => plan.order[c.block].items.includes(plan.days[o.item.day]) && !o.item.big && ['upside', 'hollow', 'flared'].includes(o.item.thing));
      if (roof) {
        this.movers.push({ c, kind, roof: [roof.x, roof.y - (CITY_ART[roof.item.thing].tall - (roof.item.thing === 'upside' ? 0.4 : 0.42)) * LIFT * 0.94], t: Math.random() * 9, sx: 0, sy: 0 });
        continue;
      }
      if (!list.length) continue;
      const near = old && old.from && list.find(n => n.x === old.from.x && n.y === old.from.y),
        from = near || list[Math.floor(Math.random() * list.length)];
      this.movers.push({ c, kind, from, to: from, t: 1, wait: Math.random() * 4, step: 0, left: false, sx: 0, sy: 0 });
    }
  }
  move() {
    if (document.hidden || !this.view || !this.over.width) return;
    if (this.still && this.tick) return;
    this.tick += 0.1;
    const g = this.over.getContext('2d'),
      { k, x, y, w, ht } = this.view,
      px = Math.max(9, 11 * k);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, ht);
    for (const m of this.movers) {
      let p;
      if (m.roof) {
        m.t += 0.02 * m.c.speed;
        p = [m.roof[0] + Math.sin(m.t) * 9, m.roof[1] + Math.cos(m.t) * 4];
        m.left = Math.cos(m.t) < 0;
        m.step = m.t * 6;
      } else {
        if (m.wait > 0) m.wait -= 0.1;
        else if (m.t < 1) {
          m.t = Math.min(1, m.t + 0.014 * m.c.speed);
          m.step += 0.16 * m.c.speed;
        } else {
          m.from = m.to;
          if (Math.random() < 0.4 || !m.from.next.length) m.wait = 1 + Math.random() * 6;
          else {
            m.to = m.from.next[Math.floor(Math.random() * m.from.next.length)];
            m.t = 0;
            m.left = m.to.x - m.from.x - (m.to.y - m.from.y) < 0;
          }
        }
        const f = m.from === m.to ? 0 : m.t;
        p = flatten(m.from.x + (m.to.x - m.from.x) * f, m.from.y + (m.to.y - m.from.y) * f, m.from.z);
      }
      m.sx = p[0] * k + x;
      m.sy = p[1] * k + y;
      if (m.sx > -20 && m.sx < w + 20 && m.sy > -20 && m.sy < ht + 20) drawCreature(g, m.sx, m.sy, px * m.c.size, m.c, m.kind, m.step, m.left);
    }
    // The arms of the cranes
    this.cranes.forEach(([cx, cy], i) => {
      const a = this.tick * 0.09 + i * 2.4,
        r = 44 * k,
        X = cx * k + x,
        Y = cy * k + y,
        end = [X + Math.cos(a) * r, Y + Math.sin(a) * r * 0.5],
        tail = [X - Math.cos(a) * r * 0.35, Y - Math.sin(a) * r * 0.18],
        hook = [X + Math.cos(a) * r * 0.75, Y + Math.sin(a) * r * 0.375],
        drop = (13 + Math.sin(this.tick * 0.23 + i) * 8) * k;
      g.lineCap = 'round';
      g.strokeStyle = '#ffc65c';
      g.lineWidth = Math.max(1.2, 2.2 * k);
      g.beginPath();
      g.moveTo(...tail);
      g.lineTo(...end);
      g.stroke();
      g.lineWidth = Math.max(0.6, 0.8 * k);
      g.beginPath();
      g.moveTo(...tail);
      g.lineTo(X, Y - 9 * k);
      g.lineTo(...end);
      g.moveTo(...hook);
      g.lineTo(hook[0], hook[1] + drop);
      g.stroke();
      g.fillStyle = '#e0654c';
      g.fillRect(hook[0] - 2.5 * k, hook[1] + drop, 5 * k, 3.5 * k);
      g.fillStyle = Math.sin(this.tick * 2.2 + i) > 0.4 ? '#ff5a4a' : '#7a2a24';
      g.beginPath();
      g.arc(X, Y - 9 * k, Math.max(1.3, 1.8 * k), 0, 7);
      g.fill();
    });
    const build = buildOn(this.plan, this.day);
    if (build && build.end === this.day && this.light < 0.5) this.fireworks(g, build);
    this.pin(g);
  }
  // The night a big build is finished
  fireworks(g, b) {
    const { k, x, y } = this.view,
      [cx, cy] = flatten(b.x + 1, b.y + 1, b.z + CITY_ART[b.thing].tall * 2 + 1.4);
    for (let i = 0; i < 3; i++) {
      const t = (this.tick * 0.4 + i / 3) % 1,
        turn = Math.floor(this.tick * 0.4 + i / 3) * 3 + i,
        X = cx * k + x + Math.sin(turn * 2.3) * 55 * k,
        Y = cy * k + y - (20 + Math.cos(turn * 1.7) * 26) * k;
      g.globalAlpha = 1 - t;
      g.fillStyle = ['#ffd77a', '#ff9c8a', '#8fe0b0', '#7cc4ff', '#c3a2ff'][turn % 5];
      for (let j = 0; j < 14; j++) {
        const a = (j / 14) * Math.PI * 2,
          r = Math.sqrt(t) * 38 * k;
        g.beginPath();
        g.arc(X + Math.cos(a) * r, Y + Math.sin(a) * r + t * t * 14 * k, Math.max(1, 1.7 * k), 0, 7);
        g.fill();
      }
    }
    g.globalAlpha = 1;
  }
  // Points at what's new, or at whatever was tapped
  pin(g) {
    const target = this.focus || cityItem(this.plan, this.day),
      hit = this.hits.find(o => o.item.day === target.day && !!o.item.big === !!target.big);
    if (!hit || this.playing) return;
    const { k, x, y } = this.view,
      X = hit.x * k + x,
      Y = Math.max(26, hit.top * k + y - 10 - Math.abs(Math.sin(this.tick * 1.6)) * 5);
    g.beginPath();
    g.moveTo(X, Y);
    g.lineTo(X - 7, Y - 11);
    g.lineTo(X + 7, Y - 11);
    g.closePath();
    g.fillStyle = '#ffb454';
    g.fill();
    g.strokeStyle = '#05080f';
    g.lineWidth = 1.5;
    g.stroke();
  }
  // What's at a point on the screen
  at(px, py) {
    const { k, x, y } = this.view,
      X = (px - x) / k,
      Y = (py - y) / k,
      near = this.movers
        .map(m => ({ m, d: Math.hypot(m.sx - px, m.sy - 6 - py) }))
        .filter(o => o.d < 16)
        .sort((a, b) => a.d - b.d)[0];
    if (near) return { creature: near.m };
    const bone = this.bones.find(b => Math.hypot(b.x - X, b.y - 4 - Y) < Math.max(10, 16 / k));
    if (bone) return { fossil: bone.kind };
    const hit = this.hits.filter(o => Math.abs(o.x - X) < o.half && Y > o.top && Y < o.low).pop();
    return hit ? { item: hit.item } : {};
  }
}

/* ----- The page ----- */
let cityView = null;
const cityWhen = key => `${fromKey(key).getDate()} ${MONTHS[fromKey(key).getMonth()]}`;
const cityLines = (...rows) => rows.filter(Boolean).map(([top, line, extra]) => h('div', null, h('b', null, top), line && h('span', null, line), extra && h('span', { className: 'city-guess' }, extra)));
// The two things that changed today, on a card each
function cityToSay(plan, day, card, big) {
  const item = cityItem(plan, day),
    build = buildText(plan, day),
    now = cityToday(),
    today = plan.year === now.year && day === now.day;
  const lost = plan.days.find(i => i && i.until === day && !cityItem(plan, i.day).wish);
  card.replaceChildren(
    ...cityLines([`${today ? 'New today' : 'New that day'}: ${item.name}`, item.line], lost && ['Something’s missing', `There used to be ${lost.name.replace(/^the /, /^the [aeiou]/.test(lost.name) ? 'an ' : 'a ')} here. Nobody remembers it.`],
      plan.year > CITY_FROM && day < 8 && ['Last year’s city', `The city of ${plan.year - 1} is in the iceberg now.`])
  );
  big.hidden = !build;
  if (build) big.replaceChildren(...cityLines([build.top, build.line, build.guess]));
}
const kindPicture = (kind, c) => {
  const pic = h('canvas', { width: 88, height: 88 });
  drawCreature(pic.getContext('2d'), 46, 74, 66, c, kind);
  return pic;
};

function drawCity(view) {
  const now = cityToday();
  let year = now.year,
    day = now.day,
    playing = 0;
  const box = h('div', { className: 'city-sky' }),
    title = h('p'),
    card = h('div', { className: 'city-card' }),
    big = h('div', { className: 'city-card city-big' }),
    list = h('div', { className: 'city-list', hidden: true }),
    slide = h('input', { type: 'range', min: 1, max: now.day, value: now.day }),
    play = h('button', { onclick: () => (playing ? pause() : start()) }, 'Watch it grow'),
    who = h('button', { onclick: () => people() }, 'Who lives here'),
    years = h('div', { className: 'city-years' });
  card.setAttribute('aria-live', 'polite');
  slide.setAttribute('aria-label', 'Day of the year');
  view.append(
    h(
      'div',
      { className: 'city' },
      box,
      h('button', { className: 'quiet city-home', onclick: () => go('home') }, '‹ Home'),
      list,
      h('div', { className: 'city-name' }, h('h1', null, 'The impossible city'), title, years),
      card,
      big,
      h('div', { className: 'city-bar' }, play, slide, who, h('button', { onclick: () => go('iceberg') }, 'The iceberg'))
    )
  );
  const top = () => (year === now.year ? now.day : cityLast(year)),
    say2 = (...rows) => {
      big.hidden = true;
      card.replaceChildren(...cityLines(...rows));
    };
  const words = () => {
    title.textContent = `Day ${day}, ${cityWhen(dayKey(cityDate(year, day)))} ${year}`;
    cityToSay(cityPlan(year), day, card, big);
    slide.value = day;
    slide.setAttribute('aria-valuetext', title.textContent);
  };
  const paint = (quick, focus = null) => {
    cityView.playing = !!quick;
    cityView.go(year, day, focus, quick);
  };
  const pause = () => {
    cancelAnimationFrame(playing);
    playing = 0;
    play.textContent = 'Watch it grow';
    paint();
    words();
  };
  const start = () => {
    list.hidden = true;
    const from = performance.now(),
      end = top(),
      long = 4000 + end * 50; // about 22 seconds for a whole year
    play.textContent = 'Stop';
    const step = t => {
      if (!box.isConnected) return;
      day = Math.max(1, Math.min(end, Math.ceil(((t - from) / long) * end)));
      paint(true);
      words();
      if (day >= end) return pause();
      playing = requestAnimationFrame(step);
    };
    cityView.view = null;
    playing = requestAnimationFrame(step);
  };
  slide.oninput = () => {
    if (playing) {
      cancelAnimationFrame(playing);
      playing = 0;
      play.textContent = 'Watch it grow';
    }
    day = +slide.value;
    list.hidden = true;
    cityView.view = null;
    paint(true);
    words();
  };
  slide.onchange = () => paint();
  const pickYear = y => {
    if (playing) pause();
    year = y;
    day = top();
    slide.max = day;
    list.hidden = true;
    drawYears();
    paint();
    words();
  };
  const drawYears = () => {
    years.replaceChildren();
    if (now.year === CITY_FROM) return;
    for (let y = CITY_FROM; y <= now.year; y++) years.append(h('button', { className: y === year ? 'on' : '', onclick: () => pickYear(y) }, String(y)));
  };
  const since = (k, gone) => `${cityWhen(dayKey(cityDate(year, k.from)))}${gone ? ' to ' + cityWhen(dayKey(cityDate(year, k.died))) : ''}`;
  const people = () => {
    if (!list.hidden) return (list.hidden = true);
    if (playing) pause();
    const life = creaturesOn(cityLife(cityPlan(year)), day),
      from = k => (k.parent === null ? '' : ` They split off from the ${cityLife(cityPlan(year)).kinds[k.parent].name}.`),
      row = (k, c, line) => h('div', { className: 'city-kind' }, kindPicture(k, c), h('p', null, h('b', null, k.name), h('span', null, line)));
    list.replaceChildren(
      h('h2', null, 'Who lives here'),
      soft('The ones that match their neighbourhood live longer and have more young, so they take over. Now and then a new kind turns up.'),
      ...life.kinds.map(k => row(k, k.like, `${k.count} of them, here since ${since(k)}.${from(k)}`)),
      ...(life.gone.length ? [h('h2', null, 'Fossils'), ...life.gone.map(k => row(k, k.last, `Lived here from ${since(k, true)}.`))] : [])
    );
    list.hidden = false;
    list.scrollTop = 0;
  };
  // Tap a thing to go up close and see what it is. Tap it again to go back out.
  box.onclick = e => {
    if (playing) return pause();
    if (!list.hidden) return (list.hidden = true);
    const r = box.getBoundingClientRect(),
      { creature, fossil, item } = cityView.at(e.clientX - r.left, e.clientY - r.top),
      was = cityView.focus;
    if (creature) {
      const count = cityView.life.here.filter(c => c.kind === creature.c.kind).length;
      return say2([`A ${creature.kind.name}`, `${plural(day - creature.c.born, 'day')} old. ${count === 1 ? 'It’s the last one.' : `There are ${count} of them.`}`]);
    }
    if (fossil) return say2([`Fossil of a ${fossil.name}`, `They lived here from ${since(fossil, true)}.`]);
    if (!item || (was && was.day === item.day && !!was.big === !!item.big)) {
      paint();
      return words();
    }
    paint(false, item);
    if (!item.big) return say2([firstUpper(item.name), item.line, `Here since ${cityWhen(dayKey(cityDate(year, item.day)))}.`]);
    const b = buildText(cityPlan(year), Math.min(day, item.end));
    say2(b.done ? [firstUpper(item.name), guessResult(item), `Finished on ${cityWhen(dayKey(cityDate(year, item.end)))}.`] : [b.top, b.line, b.guess]);
  };
  cityView = new CityView(box, isWide() ? [44, 92] : [100, 280]);
  drawYears();
  paint();
  words();
}

/* ----- When nobody is using it ----- */
let cityCover = null,
  cityTurn = 0;
function cityUncover() {
  if (!cityCover) return;
  cityCover.view.stop();
  cityCover.el.remove();
  cityCover = null;
}
function cityFill() {
  const box = h('div', { className: 'city-sky' }),
    clock = h('span', { className: 'city-clock' }),
    date = h('b'),
    next = h('span'),
    card = h('div', { className: 'city-card' }),
    big = h('div', { className: 'city-card city-big' }),
    el = h('div', { className: 'city idle', onclick: cityUncover }, box, h('div', { className: 'city-time' }, clock, date, next), card, big);
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', 'The impossible city. Tap to go back to the home screen');
  document.body.append(el);
  cityCover = { el, clock, date, next, card, big, day: '', view: new CityView(box, [30, 60]) };
  cityTurn = 0;
  cityFillTick();
}
function cityFillTick() {
  const c = cityCover,
    { year, day } = cityToday(),
    d = new Date();
  c.clock.textContent = clockNow();
  c.date.textContent = `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  const job = todayRows(homeScene().first)[0];
  c.next.textContent = job ? `Next: ${job.top}${job.under ? ', ' + job.under : ''}` : '';
  // Mostly the whole city, with a closer look at the big build and today's new thing now and then
  const plan = cityPlan(year),
    build = buildOn(plan, day),
    shot = [null, null, build || null, null, null, cityItem(plan, day)][Math.floor(cityTurn / 45) % 6],
    key = [year, day, shot && shot.day + '/' + !!shot.big].join();
  cityTurn++;
  if (key === c.day) return;
  c.day = key;
  c.view.go(year, day, shot);
  cityToSay(plan, day, c.card, c.big);
}
function cityTick() {
  const away = Date.now() - lastTouch > CITY_IDLE,
    may = cityIdle && away && !cover && !document.hidden && !isNight() && !busy() && route().page === 'home';
  if (!may) cityUncover();
  else if (cityCover) cityFillTick();
  else cityFill();
}
setInterval(cityTick, 1000);

function citySettings() {
  const on = h('input', { type: 'checkbox', checked: cityIdle });
  on.onchange = () => {
    cityIdle = on.checked;
    try {
      localStorage.setItem(CITY_KEY, JSON.stringify(cityIdle));
    } catch (e) {
      /* works until the page is closed */
    }
    say(cityIdle ? 'The city will fill the home screen when nobody is using it.' : 'The city stays on its own page.');
  };
  return h(
    'div',
    null,
    h('h2', null, 'The impossible city'),
    soft('After ten minutes with nobody touching the home screen, the city fills it, with the time and your next job on top. Any touch brings the dashboard back. For this device only.'),
    h('label', { className: 'tick' }, on, 'Show the city when nobody is using Homebase')
  );
}
$('toCity').onclick = () => go('city');
if (route().page === 'city') draw(); // opened straight onto it

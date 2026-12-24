// The games page. Everything that's only for fun is in here, so the home screen is just the day.
'use strict';

const GLOBE =
  '<svg viewBox="0 0 160 100" aria-hidden="true"><circle cx="80" cy="50" r="34"/><ellipse cx="80" cy="50" rx="14" ry="34"/><path d="M80 16v68M46 50h68M51 32h58M51 68h58"/><circle class="spot" cx="96" cy="37" r="4"/></svg>';
const PODIUM = '<svg viewBox="0 0 160 100" aria-hidden="true"><path d="M30 86V58h33v28M63 86V38h34v48M97 86V66h33v20M22 86h116"/><circle class="spot" cx="80" cy="24" r="6"/><circle cx="46" cy="46" r="5"/><circle cx="114" cy="54" r="5"/></svg>';
const PANES = '<svg viewBox="0 0 160 100" aria-hidden="true"><path d="M42 14h76v66H42zM80 14v66M42 47h76M34 86h92"/><circle class="spot" cx="100" cy="31" r="6"/></svg>';

function gameCard(name, under, picture, open, id = '') {
  const pic = h('div', { className: 'game-pic' });
  if (typeof picture === 'string') pic.innerHTML = picture;
  else pic.append(picture);
  return h('button', { className: 'game', id, onclick: open }, pic, h('b', null, name), h('span', null, under));
}
// The last place the window looked out at, if there was one
function windowPicture() {
  const v = winView(),
    box = h('div');
  box.innerHTML = PANES; // stays if there's no photo, or it won't load
  if (!v) return box;
  const img = h('img', { alt: '', src: winSrc(v) });
  img.onerror = () => img.remove();
  box.append(img);
  return box;
}
function drawGames(view) {
  const dig = digNow(),
    guess = digGuesses(dig).pop(),
    jarBox = h('canvas', { className: 'game-jar' }),
    town = h('div', { className: 'city-sky' }),
    seen = winView(),
    top = db.bets && ranking(betBook())[0];
  view.append(
    h(
      'div',
      { className: 'page games' },
      h('button', { className: 'quiet', onclick: () => go('home') }, '‹ Home'),
      h('h1', null, 'Games'),
      h(
        'div',
        { className: 'game-grid' },
        gameCard(
          'The dig',
          dig.done ? 'Finished. See what it was' : `Day ${dig.day}. ${guess ? `You think: ${short(guess.said, 16)}` : 'What is it?'}`,
          digCanvas(dig, {}),
          () => go('dig')
        ),
        gameCard('The city', 'See what’s new today', town, () => go('city')),
        gameCard('The jar', 'A forest in your weather', jarBox, () => go('jar')),
        gameCard('The window', seen ? `Last seen: ${seen.name}` : 'Look out somewhere real', windowPicture(), () => go('window')),
        gameCard('The radio', 'A minute from anywhere', GLOBE, tapRadio, 'toRadio'),
        gameCard('The bets', top && top[1].points > 0 ? `${whoNow(top[0])} is winning` : 'Your AI team, betting', PODIUM, () => go('bets'))
      )
    )
  );
  startJar(jarBox, true);
  if (typeof CityView !== 'function') return; // it loads after this, and then draws the page again
  const { year, day } = cityToday(),
    city = new CityView(town, [6, 6]);
  city.still = true;
  city.go(year, day);
}
function gamesCommand(l) {
  if (!/^(?:(?:open|show|go to|see|play)(?: me)? )?(?:the |my |a )?(?:games?|games? page)$/.test(l)) return null;
  go('games');
  return '';
}

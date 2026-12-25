// The games page. Everything that's only for fun is in here, so the home screen is just the day.
'use strict';

const gameCard = (name, under, picture, open) => h('button', { className: 'game', onclick: open }, h('div', { className: 'game-pic' }, picture), h('b', null, name), h('span', null, under));
const gameLine = (name, under, open, id = '') => h('button', { id, onclick: open }, h('b', null, name), h('span', null, under));
// The last place the window looked out at, if there was one
function windowPicture() {
  const v = winView(),
    box = h('div', null, h('img', { alt: '', src: 'home/view/gold.jpg' })); // stays if there's no photo, or it won't load
  if (!v) return box;
  const img = h('img', { alt: '', src: winSrc(v) });
  img.onerror = () => img.remove();
  box.append(img);
  return box;
}
function drawGames(view) {
  const dig = digNow(),
    guess = digGuesses(dig).pop(),
    town = h('div', { className: 'city-sky' }),
    seen = winView(),
    top = db.bets && ranking(betBook())[0];
  view.append(
    h(
      'div',
      { className: 'page games' },
      backButton('Home', () => go('home')),
      h('h1', null, 'Games'),
      h(
        'div',
        { className: 'game-grid' },
        gameCard('The jar', `A forest in ${db.settings.town}’s weather`, h('img', { alt: '', src: tilePicture('games') }), () => go('jar')),
        gameCard('The window', seen ? `Last seen: ${seen.name}` : 'Look out somewhere real', windowPicture(), () => go('window')),
        gameCard('The city', 'See what’s new today', town, () => go('city')),
        gameCard(
          'The dig',
          dig.done ? 'Finished. See what it was' : `Day ${dig.day}. ${guess ? `You think: ${short(guess.said, 16)}` : 'What is it?'}`,
          digCanvas(dig, {}),
          () => go('dig')
        ),
        h(
          'div',
          { className: 'game-list' },
          gameLine('The radio', 'A minute from anywhere', tapRadio, 'toRadio'),
          gameLine('The bets', top && top[1].points > 0 ? `${whoNow(top[0])} is winning` : 'Your AI team, betting', () => go('bets'))
        )
      )
    )
  );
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

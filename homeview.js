// The home screen on the iPad and the PC: a real photo of somewhere new every day, a big clock and my next jobs.
// The photos are the window's (views.js). Not its live cameras, because those have to be shown whole.
// Phones have the orbit instead.
'use strict';

// The salt flat's photo is too small to fill the screen
const HOME_PHOTOS = VIEWS.filter(v => !v.live && v.name !== 'Salar de Uyuni, Bolivia');
const HOME_FROM = Date.UTC(2026, 11, 25) - HOME_PHOTOS.findIndex(v => v.name === 'Reine, Norway') * 86400000; // starts in Norway
function homePhoto() {
  const d = new Date();
  return HOME_PHOTOS[Math.abs((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - HOME_FROM) / 86400000) % HOME_PHOTOS.length];
}
function drawHomeView(view, first) {
  const v = homePhoto(),
    photo = h('img', { className: 'hv-photo', alt: v.name, src: v.src }),
    credit = h('a', { href: v.link, target: '_blank', rel: 'noopener' }, `${v.name}. Photo: ${v.credit}`),
    area = a => h('button', { className: a.toLowerCase(), onclick: () => go('area', a) }, a);
  // No internet, so plain dark, and it looks again every minute
  photo.onerror = () => {
    photo.hidden = credit.hidden = true;
    setTimeout(() => photo.isConnected && (photo.src = v.src), 60000);
  };
  photo.onload = () => (photo.hidden = credit.hidden = false);
  view.append(
    h(
      'div',
      { className: 'hv' },
      photo,
      h('div', { className: 'hv-shade' }),
      h(
        'div',
        { className: 'hv-top' },
        h('div', null, h('b', { id: 'date' }), h('span', { id: 'weather' })),
        h('nav', null, ...['College', 'Projects', 'Life'].map(area))
      ),
      h('div', { id: 'clock', className: 'hv-clock' }),
      credit,
      h(
        'div',
        { className: 'hv-jobs' },
        ...todayRows(first).map(r => h('button', { onclick: r.open }, h('b', null, r.top), h('span', null, r.under)))
      )
    )
  );
  drawClock();
  drawWeather();
}

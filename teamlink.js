// The AI team's own app (team.html) starts with the same people and the same keys as Homebase.
// In the same browser it copies them by itself. The iPad keeps every home screen app apart,
// so there you copy a setup code in Homebase and paste it in the team's app.
'use strict';

const TEAM_LINK = 'https://jackspratt21.github.io/homebase/team.html';
const SETUP_START = 'TEAM1:';
const SETUP_KEYS = ['use', 'gemini', 'pc', 'all', 'openrouter', 'gh', 'site'];

const setupFrom = (data, theirKeys) => ({
  name: (data.settings && data.settings.name) || '',
  boss: data.boss,
  agents: data.agents,
  keys: Object.fromEntries(SETUP_KEYS.filter(k => theirKeys[k]).map(k => [k, theirKeys[k]]))
});
function setupCode() {
  const bytes = new TextEncoder().encode(JSON.stringify(setupFrom(db, keys)));
  return SETUP_START + btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
}
// Gives back the setup, or null if it isn't a whole one
function readSetup(code) {
  const text = code.replace(/\s+/g, '');
  if (!text.startsWith(SETUP_START)) return null;
  try {
    const s = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.slice(SETUP_START.length)), c => c.charCodeAt(0)))),
      person = a => a && typeof a.name === 'string' && typeof a.ai === 'string' && typeof a.brief === 'string';
    return person(s.boss) && Array.isArray(s.agents) && s.agents.length && s.agents.every(person) && s.keys && typeof s.keys === 'object' ? s : null;
  } catch (e) {
    return null;
  }
}
function useSetup(s) {
  db.boss = s.boss;
  db.agents = s.agents;
  db.settings.name = db.settings.name || s.name || '';
  for (const k of SETUP_KEYS) if (s.keys[k]) keys[k] = s.keys[k];
  saveKeys();
  // Not counted as a change, so a team already synced from another device wins over this copy
  if (typeof snapOf === 'function') syncSnap = null;
  save();
}

// The first time the team's app opens where Homebase already is
if (OWN_APP)
  try {
    const home = JSON.parse(localStorage.getItem('homebase'));
    if (!localStorage.getItem(KEY) && home && home.boss && home.agents)
      useSetup(setupFrom(home, JSON.parse(localStorage.getItem('homebase-keys')) || {}));
  } catch (e) {
    /* Homebase isn't here, so it starts with the usual team */
  }

// In Homebase's Settings
function teamAppSettings() {
  const copy = (text, done) => async () => {
    let ok = copyNow(text());
    if (!ok)
      try {
        await navigator.clipboard.writeText(text());
        ok = true;
      } catch (e) {
        /* says so below */
      }
    say(ok ? done : 'Copying was blocked.');
  };
  return h(
    'div',
    null,
    h('h2', null, "The AI team's own app"),
    soft(
      'The same team in an app by itself, with the same meetings, votes and projects. On an iPad they reach each other through sync, so turn that on first. Open the link in Safari and add it to the home screen, then paste the setup code in its Settings.'
    ),
    h(
      'div',
      { className: 'row' },
      h('button', { className: 'solid', onclick: copy(() => TEAM_LINK, 'Link copied. Paste it into Safari.') }, 'Copy the link'),
      h(
        'button',
        { className: 'quiet', id: 'copySetup', onclick: copy(setupCode, "Setup code copied. Paste it in the team's app, and nowhere else, because your keys are in it.") },
        'Copy the setup code'
      )
    ),
    soft('The code has your Gemini, OpenRouter and GitHub keys in it, so only paste it there.')
  );
}

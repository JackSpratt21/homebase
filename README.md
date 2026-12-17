# Homebase

My dashboard and notebook. It runs full screen on an old iPad in my room and keeps track of college, projects and the gym.

Live version: https://jackspratt21.github.io/homebase/

## How it works

Everything I'm working on is a dot. The closer a dot is to the middle, the sooner it's due. Tapping a dot goes inside it, so a college module has its own orbit with its tasks, lectures and links.

There's also an AI team room. I tell the boss what I want, and it splits the job between agents that run on different AIs (Claude, ChatGPT, Gemini, Grok). Each one sees what the others did. It uses their normal free apps, so I copy and paste each step.

You can type or say things like:

- `add lab report to C Programming due Friday`
- `quiz me on C`
- `finished the GitHub pages setup`

## Running it

There's nothing to install. Open `index.html`, or run `npx serve` in the folder.

It's plain HTML, CSS and JavaScript. Notes are saved in the browser with localStorage, so they stay on the device.

## To do

- Connect an agent to a model running on my PC, so it answers by itself
- Draw C pointers and memory inside the C module
- Proper gym tracker

Weather is from [Open-Meteo](https://open-meteo.com). The font is Saira (SIL Open Font License).

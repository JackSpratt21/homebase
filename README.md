# Homebase

My dashboard and notebook. It runs full screen on an old iPad in my room and keeps track of college, projects and the gym.

Live version: https://jackspratt21.github.io/homebase/

## How it works

Everything I'm working on is a dot. The closer a dot is to the middle, the sooner it's due. Tapping a dot goes inside it, so a college module has its own orbit with its tasks, lectures and links.

There's also an AI team. It opens in their headquarters (`hq.js`), where everyone has a desk and the desks light up when they're working. The pictures in `hq/` were made in Blender. Projects and Diary have their own tabs, tapping a desk opens that person's page, and in the meeting room I can ask everyone what they think and the boss sums it up. Or I can ring them: Call the team (or say `call the team`) and they answer out loud, each in their own voice, and what's said is written down as a meeting. Gemma takes notes while we talk (`notetaker.js`): what I asked, the answer, and what I agreed to, shown when I hang up and kept with the meeting. What I said I'd do goes on a to-do list in Projects, and stays off the home screen. If I move on to something else during a call, that gets its own conversation, and bringing it up again on a later call carries on the same one, and a meeting that already mixes things can be split by topic. The team remembers earlier meetings and calls (`memory.js`), so it can say what I agreed before, and the office lists what it remembers, with a button to forget any of it. A meeting can be paused, and Unpause puts the same person back to writing their answer. Or they can vote (Team vote, or `team vote should I learn Rust`): everyone answers the same question side by side, then votes for the best answer, never their own, and the votes are counted one by one (`vote.js`). Each answer says which AI really wrote it. They also bet against each other, three times a week, for points (The bets, or say `the bets`). I don't do anything: `bets.js` writes the questions, the AIs pick sides, and Open-Meteo's weather and Wikipedia's page counts settle them. Whoever comes last has to read my briefing the next morning. Just before the boss sums up a meeting, Iris the Visualiser gathers everyone's ideas into a numbered gallery and draws each one (`pictures.js`). She works by herself with the Gemini or OpenRouter key: image AIs aren't free to use from an app, so a text AI writes each picture as SVG. You can watch each one being drawn. She's on calls too, and draws what's being talked about while the call carries on. Invite a stranger brings somebody from outside the team onto a call for a second opinion (`stranger.js`): made up to suit what's being talked about, labelled as made up, and there until I let them go. With the OpenRouter key they run on a different AI from Gemini. A button there goes to the team room, where I tell the boss what I want, and it splits the job between agents that run on different AIs (Claude, ChatGPT, Gemini, Grok, DeepSeek and a few more). Each one sees what was done before it, and agents that don't need each other can work at the same time, like one AI writing a feature while another debugs the last one. There are two ways to run it: copy and paste through the normal free apps, or connect a free Gemini key, so the Gemini agents answer by themselves and it stops when another AI is needed. Gemini or a model on my PC (Ollama) can also do every role.

Several projects can be open at once (`projects.js`). Each keeps its plan, every finished answer and a log of what happened, so closing the page only loses the answer being written. A bigger job stops at the boss's plan, which starts with a short brief, and waits for my yes. Every project has a handover, made from what's saved, with a button to copy it with every answer. Only I can pause or abandon one. The team remembers earlier meetings on jobs too.

When a project is done, Finish Project checks it first (`delivery.js`): was it tested, is everything I asked for there, what was skipped. What's missing goes in its report. Then it's in the Portfolio, with a folder of everything (the code, research, tests, plans, history, and Word copies) as a zip. The zip and the Word files are made in the browser. With a token for two GitHub repos, `team-projects` (private) and `team-sites` (public, with Pages on), it can also save the folder and publish the page. It only shows the link once the page really opens, and it won't publish a page with a key in it. Finished work can be built on, and work from another AI can be pasted into a project.

The Command tab (`command.js`) shows what to do first and why, how each project is getting on, roughly how long is left (from how long past turns really took), who's free in each department, problems that keep coming back, and a map of which projects build on each other. It's all worked out from what's saved, so it uses no messages. The diary can be cut down to one person, department, project or kind. The Data tab is the data centre (`data.js`, or say `open the data centre`): a wall of charts about the team, from turns and messages to Pixel's tests, meetings and bets, and tapping one makes it big. Everyone also has a radar and line charts of their own (`stats.js`), on their page when you tap their desk and in the Data tab: now against a month ago, against the others, or against one other person. Say `how is Cian doing` or `compare Cian and Dev`. Meetings and old projects get cleared out after a while, so a small fact about each one is kept, with only dates and numbers in it. Atlas (systems architect) and Nova (data analyst) joined the team.

The team learns from its projects (`learn.js`). When I finish one, the boss writes how the team did, which is one message: what worked, what went wrong and why, and what each person should work on. The lessons go into later jobs, and I can stop using any of them. A change to somebody's instructions, a promotion or a new permanent person waits for my yes, can be tried first on a small task, and old instructions can be put back. A way of working that went well can be used again.

Ideas and research (`discover.js`, from the Command tab) is where the team suggests things, only when I press a button that says what it costs: opportunities, a look over Homebase, and what the team can't do. Each one has a reason, what points to it, the case against and the size of the job, and I say yes, later or no. A yes opens a new project to check first. There's also research with real pages, and an experiment that makes the same thing two ways and tests both, apart from the projects. Ideas people left out of projects, and projects that look connected, are listed for free.

A project shouldn't stop because one AI is busy: answers are read as they're written, and if one can't answer, the next that can stands in and the answer says who it was. A tick box on the plan turns that off for the AIs I'd rather copy across by hand.

The team checks itself on a project (`quality.js`). When a page is finished, Pixel, the tester, really runs it on this device: opens it at the size of a phone, presses the buttons, types awkward things, then opens it again with what it saved. What breaks goes back to the coder by itself, twice at most, and testing uses no AI messages. The researcher and the fact checker read real web pages with Gemini, and each link says if it was really opened. Everyone says how sure they are, can question somebody else's work or ask a teammate (two questions a project at most), and the boss can bring in a specialist for one project.

The team also has an app of its own, at https://jackspratt21.github.io/homebase/team.html. It's the same team and the same code (`team.html` and `teamapp.js`): the people, meetings, votes, bets, memory and projects are shared, through one file in the private gist, or straight away when both are in the same browser. Homebase's notes, gym log and settings stay out of that file, except for what a weekly debrief says about my week, because that's a meeting. On an iPad each home screen app is kept separate, so there you copy a setup code from Homebase's Settings and paste it in (`teamlink.js`). Meetings, votes and projects sync one by one, so two devices can each save one without losing the other's.

Each college topic starts with a short summary (general ones, written with AI) and I add my lecture notes under it. The College screen also has a Tutor for practice oral reviews, a Tester that looks for bugs, and a Lecture expert that answers from my slides.

When the job is a website, app or tool, the boss hands over one HTML page. Homebase opens it in a sandboxed frame, checks it for errors, and saves it as a project with its own data. If it needs an API key there's a box to paste it in, and the key stays on the device.

The gym page tracks weigh-ins against a goal. It was the first thing the AI team built: I gave the boss the job, then fitted the result into this app. Workouts are logged there set by set, or by voice (`sets.js`): `bench press 80 for 8`, `3 sets of 8 squats at 100`, `same again`, `change last set to 80 for 7`, `last time bench`, and `gym done` saves the workout.

On the iPad it goes dark at night when nobody is using it, with a dim clock over the sleeping city, and the first time I open it in the morning it offers to read my day out. The times are in Settings, and each device has its own.

Every project has a 60-second demo for visitors (Projects, then Show a visitor). It's a few short scenes with something to play with, and a "Lost me" button that stops the clock and says it in plainer words. The ones I wrote are in `demo.js`, and any other project gets one made from its note.

There's a ghost. When somebody comes into the room it leans in from the side, says one line and leaves. It uses the front camera, but only to check if something moved: it compares tiny grey pictures on the device and never saves or sends them. It's off until you turn it on in Settings, and `ghost off` turns the camera off too.

A different ghost comes twice a year, never on the same day (`rare.js`). He needs no camera and nothing sets him off. He waits until the home screen has been left alone for a couple of minutes, and goes when it's touched. Settings can rehearse him and check he's ready, without saying when he's due.

Say `today's a sick day` and what's wrong, and it suggests what to do, based on the HSE's advice. It moves today's jobs, has messages ready to copy, and tells you to ring someone if it sounds serious. What you tell it stays on the device unless you ask Gemini. Anything you say out loud goes to Gemini to be understood, like every spoken command.

The job match (Projects, then Job match) takes a link to a job advert and finds my proof for each thing they ask for. Gemini reads the advert, then looks through my project notes. It has to quote them word for word, and `match.js` throws away any quote that isn't really there. If a site blocks it, a screenshot of the advert works too. College modules only count as learning.

Everything that's only for fun is under Games (`games.js`): the dig, the city, the jar, the window, the radio and the team's bets. Each one still opens by name too.

There's an impossible city (Games, or say `open the city`). It starts as three huts on 1 January and gets one new thing every day, on islands in the sky. Each week it also builds something big: a hole in the ground on Monday, finished with the lights on by Sunday. What it is stays secret, so I can say `I think it's a teapot` and find out on Sunday if I was right. `Add a lighthouse to the city` puts one there the next day. Now and then something small and old disappears, and something new grows in the gap. Little creatures live there (`creatures.js`). They have young that take after both parents, the ones that match their neighbourhood spread, and kinds that die out turn into fossils in the rock underneath. All of it is worked out from the date (`city.js`), so it keeps going while the iPad is off, and any day can be played back. The pictures are plain canvas shapes (`cityart.js`). When a year ends, its city freezes into the iceberg (`iceberg.js`), which turns slowly under water with every old city inside. On the iPad the city fills the home screen after ten minutes with nobody touching it, which can be turned off in Settings.

On the iPad and the PC the home screen is a room with a big window (`homeview.js`). A real photo of somewhere new is outside it every day. Under it are College, Projects, Gym and Games, each with what's next, and the most urgent is in orange. The desk, the board, the rack and the shelf open them too. The room is one still picture made in Blender (`home/room.webp`) with a hole for the window, so nothing is drawn live. Phones have the orbit.

The home screen redesigns itself at Sunday midnight, Tuesday midnight and Friday morning. It becomes one of nine pages (`redesign.js`), built around someone in the news, a place or a photo from Wikipedia, with the same jobs, clock and menu. Say `new design`, `keep this design` or `normal home`, or tap Change. It's per device, not on phones, and needs no key.

Behind the normal orbit home is the real sky (`daylight.js`). The sun is where it really is for my town, and a line under the weather says how much light is left. It can be turned off in Settings.

There's a fossil dig. A little soil goes every day for four weeks until there's a whole skeleton, then two days later a new one starts (`dig.js`, and the skeletons are in `bones.js`, which has spoilers). It works from the date, so there's nothing to do. Say or type `I think it's a T. rex` to guess. It keeps the guess and the day, and only says if it was right when the skeleton is out.

The house radio plays a minute of a real station from a random place in the world. Tap it in Games, or say `radio`. It runs on a globe that spins and lands there (`radio globe`), or in a strip along the bottom of any page (`radio strip`), and it opens the way it was used last. The stations come from [Radio Browser](https://www.radio-browser.info), a free public list. "Hey Homebase" is paused while it plays, so a song can't set it off.

On the globe it then dives down to the place and flies round it in 3D, stopping at landmarks with a photo of each (`tour.js`). It's drawn by [MapLibre](https://maplibre.org) with satellite pictures from [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) close up and [EOX](https://cloudless.eox.at) from high up (contains modified Copernicus Sentinel data 2025), both for non-commercial use, hills from [Mapzen's terrain tiles](https://registry.opendata.aws/terrain-tiles/), buildings from [OpenFreeMap](https://openfreemap.org) and OpenStreetMap (coloured from their own roofs in the satellite picture), and landmarks and photos from Wikipedia. None of it needs a key. If the device can't keep up, it leaves out the hills, then draws less finely, then leaves out the buildings, then shows only the photos.

The jar is a tiny forest under glass, in the corner of the home screen (`jar.js`). It lives by the real weather in my town: it rains in there when it's raining here, and frosts, freezes, snows and blows with it, with the real sun and moon. The trees grow with the warmth and rain of each real day and follow the seasons, and there's a fox. It needs nothing from me. Tap it, or say `the jar`.

The window looks out at a real place somewhere on Earth, with the time and weather there (`window.js`). Tap it in Games, or say `the window`. Nothing outside it is drawn: it's a live camera where one is free to use, and a real photo where there isn't, and it says which. It prefers places where it's daytime and moves on every hour, unless I tap Stay here. The live ones are run by [foto-webcam.eu](https://www.foto-webcam.eu) and the [US Geological Survey](https://www.usgs.gov/programs/VHP), and the photos are from [Wikimedia Commons](https://commons.wikimedia.org), with who took each one under it. The list is in `views.js`.

Ms Harte is an interviewer who rings about my projects (`interview.js`): when I start one, when half its tasks are ticked and when I finish it. She asks five questions out loud, remembers what I told her the last time, and says what to fix. It's all written down in a note inside the project, with a few lines I can copy into my CV. She rings once for each, never at random, and I can turn it off in Settings. The Interview button on a project, or `interview me about yardstick`, rings her any time.

You can type or say things like:

- `add lab report to C Programming due Friday`
- `quiz me on C`
- `finished the GitHub pages setup`
- `demo yardstick`
- `job match`, or just paste a link to a job advert

You can also talk to it. Say "Hey Homebase", or tap the wave, and ask it anything. It answers out loud and keeps listening until you go quiet or say goodbye. Waiting for the phrase happens on the device, with a small speech model in `wake/`. Only what you say after it goes to Gemini, with your tasks, study plan, gym log and note titles, so it can answer about your day. For more it can look up the forecast, a note, past team meetings, the horse market, Wikipedia and the news. It also sets spoken reminders, and remembers what you ask it to. It's off until you turn it on, and Homebase has to stay open on the screen.

## Running it

There's nothing to install. Open `index.html`, or run `npx serve` in the folder.

It's plain HTML, CSS and JavaScript. Notes are saved in the browser with localStorage, so they stay on the device. The Gemini key does too, and it's left out of backups.

## To do

- Draw C pointers and memory inside the C module
- Workout logging, with sets and reps

The team's voices are made on the device, with nothing to pay for and no daily limit. Where they come from is in `voices/README.md`. What I say on a call goes to Gemini, along with my tasks, study plan, gym log and note titles.

Weather is from [Open-Meteo](https://open-meteo.com). The globe's coastline is from [Natural Earth](https://www.naturalearthdata.com). The font is Saira (SIL Open Font License).

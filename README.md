# Nock3D: an open source 3D engine for AI coding agents

**Say what you want. Watch it get built. Then walk in and change it.**

Make game assets, 3D parts, cars, houses and whole 3D worlds you can walk around in. Your agent models them part by part, as code you
can read. Take a GLB file to Blender, Godot, Unity or Unreal, or film it right there. Free, and it runs on your own computer.

**[Watch a car being built in 3D](https://heavenfyoumissed.github.io/nock3d/?watch=car)** (in your browser, nothing to install) · **[Open the scenes](https://heavenfyoumissed.github.io/nock3d/scenes/)** · [Walk around the showroom](https://heavenfyoumissed.github.io/nock3d/hall/) · [Start](#start-here) · [What you can make](#what-you-can-make)

[![Nine steps: somebody types "Build me a silver sports car"; the frame, the engine, the seats and the body come together; the car is finished; then one press on it, "Make it dark green", and it is green](docs/pictures/car-build-steps.jpg)](https://heavenfyoumissed.github.io/nock3d/?watch=car)

**[Watch it build itself in 3D, in your browser](https://heavenfyoumissed.github.io/nock3d/?watch=car)**

Sped up. This car comes with Nock3D: ask for a sports car and it goes together in front of you, in any colour. Ask for a different
car and your agent models it from scratch. [The whole film](examples/showroom/film/car-build-1080.mp4)

## Start here

To make 3D models with Claude Code, Codex, Cursor or another agent that can run commands, paste this to it:

```
Set up Nock3D for me and open it: https://github.com/HeavenFYouMissed/nock3d
Clone it into my home folder, read skills/nock3d/SKILL.md there and do its part "Set it up", then "In the room".
You may run npm install in its folder; ask me only before you install a program such as Node or Chrome.
Tell me in plain words what you are doing. At the end a window opens on my screen: I will write to you there,
so keep listening to it until I say that I am finished.
```

A window opens and shows you in half a minute how it works. Then say what you want to build. If your agent stops listening, the window
gives you one line that brings it back. Nock3D is free; building uses your agent's own tokens.

This repo is meant to be used with agents. The better the agent, the better the result.

[![Six steps: an empty room and the sentence "a cozy little bakery on a snowy street"; a first rough house after 12 seconds; the finished bakery at night with a lit window; the awning pressed; the awning deep blue](docs/pictures/bakery-steps.jpg)](https://heavenfyoumissed.github.io/nock3d/?watch=bakery)

**[Watch this one build itself in 3D, in your browser](https://heavenfyoumissed.github.io/nock3d/?watch=bakery)**

A real first try, nothing prepared: a fresh agent got one sentence, "a cozy little bakery on a snowy street". The first rough shape
stood after 12 seconds, the finished bakery after 2 minutes 50. Then one press on the awning and "make this a deep blue": 14 seconds.
The link plays the agent's own saves; the place to look from, and the evening light of the first save, were added afterwards.

The whole car, moving:

[![Somebody types "Build me a silver sports car". The car comes together part by part, its doors open, and at the end it turns dark green](docs/films/car-build-hd-preview.webp)](examples/showroom/film/car-build-1080.mp4)

## What you can make

![Six steps: a rough green shop after 9 seconds; the sign ROSIE'S; a tiled roof and a woman in an apron; flowers and a striped awning; the lit shop window; the sign turned deep blue](docs/pictures/flower-shop-steps.jpg)

Another first try, by a fresh Claude: "a little flower shop with a sign that says ROSIE'S and a person standing in front of it". The first
rough shape stood after 9 seconds, the finished shop after 3 minutes 26. Then one press on the sign and "make this a deep blue": 18 seconds.

| | | |
| --- | --- | --- |
| [![A blue fishing boat with a wheelhouse and a mast, in front of a lit quay](docs/pictures/shot-close.jpg)](https://heavenfyoumissed.github.io/nock3d/scenes/harbour/?near=boat) | [![A jet engine cut open, its combustor lit up and named](docs/pictures/own-agent.jpg)](https://heavenfyoumissed.github.io/nock3d/scenes/jet-engine/) | [![A snowy village at night: a lit tree, a bakery, and a sleigh with four reindeer](docs/pictures/christmas.jpg)](https://heavenfyoumissed.github.io/nock3d/scenes/christmas/) |
| **[Game assets](examples/harbour/model.mjs)**<br>"A blue fishing boat for my game. Give me the GLB."<br>You get a 3D file with every part named. | **[Machines, cut open](examples/own-agent/README.md)**<br>"Cut a jet engine open and show me how it works."<br>You get a model that turns. | **[3D worlds](examples/christmas/model.mjs)**<br>"A village in the snow at night, with a lit tree and a bakery."<br>You get a place to walk around in. This one has almost 3,000 parts. |
| [![An airliner in its hangar](docs/pictures/plane-done.jpg)](https://heavenfyoumissed.github.io/nock3d/scenes/airliner/) | [![Inside the airliner, rows of seats and windows](docs/pictures/plane-cabin.jpg)](https://heavenfyoumissed.github.io/nock3d/scenes/cabin/) | [![A grey gear housing, open in front, with a large and a small brass gear on steel shafts](docs/pictures/machine-part.jpg)](https://heavenfyoumissed.github.io/nock3d/scenes/gear-housing/) |
| **[Something big](examples/airliner/model.mjs)**<br>"An airliner in a hangar. Let me watch it come together." | **[The inside of it](examples/airliner/model.mjs)**<br>"Now put me in the cabin, with all the seats." | **[3D parts](examples/cut/gear-housing.mjs)**<br>"A gear housing with two gears that turn, and holes for the bolts." |

Every picture in this table is of a model in this repo. The sentences show how to ask; they are not the exact words behind them. Big things take some
back and forth. More to open in 3D: a [shelf of materials](https://heavenfyoumissed.github.io/nock3d/scenes/materials/) ([code](examples/materials/model.mjs)), a
[watch with its gears running](https://heavenfyoumissed.github.io/nock3d/scenes/watch/) ([code](examples/watch/model.mjs)), a
[steam train](https://heavenfyoumissed.github.io/nock3d/scenes/train/) ([code](examples/train/model.mjs)).

## A better way to design with AI: point at it

| You press the boat and write | Your agent changes it, and it is drawn at once |
| --- | --- |
| ![A red boat, chosen, and "Paint this boat green" typed](docs/pictures/walk-before.jpg) | ![The same boat, now green](docs/pictures/walk-after.jpg) |

Press a part and say "make this taller". Press the ground and say "put a bench here". Your agent knows which part and
where you stand. You can also cut a model open, pull it apart, or play back how it was built.

## Take it into your game

    node bin/nock3d.mjs glb examples/watch/model.mjs

That writes a GLB file, a format for Godot, Unreal, Blender, three.js, and Unity (with glTFast).

- **Named pieces.** Every part keeps its own name, so you can find a wheel, hide it or swap it.
- **Motion.** What turns, swings or slides goes along as animation clips.
- **Materials.** Metal, paint, glass and glow go along. Patterns such as brick go as pictures.
- **What stays behind.** Smoke, fire, wood grain (its colour goes along), the see-inside view, and doors that wait for you to
  come near or press them. People who act go out standing still, with `--still`.

Our own tests open the file in three.js. A one-press export for games, with collision, far versions (LODs) and doors that move, is one of
the improvements we're working on. Nock3D makes the car and the street. The game itself you build in your game engine.

## You direct it. The AI paints it.

[![Two films side by side. Left, the Nock3D set: a harbour town, a postman and a fisherman. Right, the finished film: the same town, the same two men](docs/films/the-letter-preview.webp)](docs/films/the-letter-720.mp4)

This is previs for AI video. People walk, sit down and hand things over; you decide where they stand and what the camera sees. One
command films it:

    node bin/nock3d.mjs film examples/handover/model.mjs

People walk in your film? Put the credit line under [Licence](#licence) beside it.

Left, the set in Nock3D. Right, what a video model of your choice can paint over it: here Muse Video 2.0, with pictures of the men and the
town to go by. Watch [The Letter](docs/films/the-letter-720.mp4) or [The Bet](docs/films/the-bet-720.mp4).

## A whole 3D model as code

![A lantern with a candle, a copper roof and brass posts](docs/pictures/lantern.jpg)

```js
// lantern.mjs
export default {
  title: 'Lantern', view: { yaw: 40, pitch: 10 },
  parts: [
    { name: 'Table', shape: 'cylinder', radius: 1, height: 0.1, round: 0.03, at: [0, -0.05, 0], material: 'wood' },
    { name: 'Foot', shape: 'cylinder', radius: 0.5, height: 0.1, round: 0.03, at: [0, 0.05, 0], material: 'cast-iron' },
    { name: 'Candle', shape: 'cylinder', radius: 0.14, height: 0.42, round: 0.03, at: [0, 0.3, 0], color: 'cream', material: 'satin' },
    { name: 'Flame', shape: 'sphere', size: [0.1, 0.24, 0.1], at: [0, 0.63, 0], color: '#ffb347', material: 'glow',
      move: { type: 'pulse', amount: 0.12, period: 0.8 } },
    { name: 'Glass', shape: 'cylinder', radius: 0.42, height: 0.9, at: [0, 0.55, 0], material: 'glass' },
    { name: 'Posts', shape: 'cylinder', radius: 0.03, height: 0.94, at: [0.44, 0.55, 0], around: { count: 4, axis: 'y' }, material: 'brass', wear: 0.3 },
    { name: 'Roof', shape: 'cone', radius: 0.58, height: 0.36, at: [0, 1.18, 0], material: 'copper', wear: 0.5 },
    { name: 'Ring', shape: 'torus', radius: 0.13, tube: 0.025, at: [0, 1.46, 0], turn: [0, 40, 0], material: 'brass' }
  ]
}
```

Every model is procedural: change a number, save, and it is drawn again. Your agent checks its own work. Had it written "coper" for the
roof, `check` would answer: `"coper" is not a material; did you mean copper?` Then it draws pictures, looks at them and fixes what is off. A guide teaches it the craft: 47 pages, one subject each, from gears to towns.

**Is this text to 3D?** You write plain words, yes. Then your agent models it part by part, so you can open the code and change any piece.

## How long does it take?

The same agent (Opus 5.6) got the same brief with each tool. Bob is another open 3D tool for agents. We raced its version 1.1
of December 22; newer ones have come out since. Minutes and seconds, from having read the brief (the pipe and the tank: from the first
command) to the finished model:

| | Nock3D | [Bob](https://github.com/bndrwe/bob) | Blender |
| --- | --- | --- | --- |
| V12 engine, two runs | 3:26, 3:25 | 5:02, 7:56 | 6:06, 6:29 |
| Quad bike, two runs | 6:28, 6:38 | 7:45, 8:15 | 9:42, 9:02 |
| Pipe with two flanges and their bolts, one run | 2:04 | 1:37 | 2:05 |
| Tank, one run | 5:21 | 4:55 | 10:03 |
| A whole street, one run | 15:30 | 33:39 | 19:55 |

Seven runs against Bob: Nock3D was quicker in five, Bob in the pipe and the tank. Few runs, on one busy Mac. They time the whole job,
the agent's thinking included, not the engines alone. In all but the pipe and the tank, waiting for a turn to draw is taken out. The
pipe was drawn with an older Nock3D, and Blender's time there is its second try: the first ended without a model. At the tank only
Nock3D had other tries, six of them while we worked on its guide, from 4:35 to 9:46; the table has the race run. In the street, 15:34 of Bob's time were two final pictures at full quality, and we liked Blender's picture
best. Nobody has judged the looks blind yet: the tanks stand in the [showroom](https://heavenfyoumissed.github.io/nock3d/hall/).

## Install it by hand

You need [Node](https://nodejs.org) 22.15 or a later 22, or 24 and up, and Chrome, Edge or Chromium. Mainly built for Mac; Windows and
Linux run.

    git clone https://github.com/HeavenFYouMissed/nock3d
    cd nock3d
    npm install
    node bin/nock3d.mjs view examples/harbour/model.mjs --open

That opens a harbour town to walk in. `node bin/nock3d.mjs help` lists every command; `setup` puts the [skill for Claude Code](skills/nock3d/SKILL.md)
and other agents in place. This is version 0.1, drawn with three.js.

**Before you open somebody else's model:** a `.mjs` model is a program. Opening it runs it, and every file it imports, with your rights.
Open your own agent's, or ones you have read. Your agent sends what it reads, words and pictures, to the
company that runs its model. [SECURITY.md](SECURITY.md) says more.

<details>
<summary><b>Linux, another browser, and models in your own project</b></summary>

If the browser is not in its usual place, set `NOCK3D_CHROME` to its program.

On Linux, run as a non-root user with Chrome's sandbox available, including in containers. Without WebGL 2 the
hidden browser retries with SwiftShader, which draws on the CPU and is slow. Use only your own trusted models then, because this mode
lowers Chrome's graphics security protections.

A model in any folder can import the ready-made pieces (`nock3d/people`); there is nothing to install for it.

</details>

**Building your own agent?** [Let it answer in 3D](examples/own-agent/README.md), like the jet engine above.

## Improvements we're working on

- **Export for games**, in one press.
- **Real light.** It bounces around a room, through a real camera lens.
- **Finer detail.** Fur, pine needles, snow with grain.
- **Whole cities.** One line already plants 200 pines; next, anything you build.
- **People.** Lips that follow the words, finer faces, your own rigged characters.
- **Windows and Linux.** Something off on yours? Open an issue.

**Teach it something.** Know how to draw a thing well? [Write a page about it](CONTRIBUTING.md) for the guide.

## Thanks

Nock3D was inspired by [Meng To](https://github.com/MengTo), whose open 3D scenes and skills made us want to build this.
One line of our soft light comes from [Bob](https://github.com/bndrwe/bob) (MIT).

## Licence

[Apache 2.0](LICENSE). The work of others in here, and its terms, is in [THIRD_PARTY.md](THIRD_PARTY.md): the fonts, for one, have
their own. The licence covers the code, not the name Nock3D and its logo. If you pass on a file from `dist/`, pass on
`dist/NOTICES.txt` with it.

Walking and gesture recordings: Open Motion Project by ACCAD, The Ohio State University, CC BY 3.0. Changed: retargeted to our figures, trimmed and looped.
Put that line beside a film in which our people walk: its licence asks for it.

What you make with Nock3D is yours. If you show it somewhere, we would be glad if you said what it was made with. That is a wish,
not a condition.

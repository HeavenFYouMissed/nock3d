---
name: nock3d
description: Build 3D scenes and models as plain data with Nock3D, in a live room where the person writes to you and watches. Use to set Nock3D up, and for a 3D scene, a shot set up for an image or video model, a place to walk through, a game asset or a GLB.
---

# Building with Nock3D

`N` below is `node <the nock3d folder>/bin/nock3d.mjs`. In a shell script make it a function, `N() { node … "$@"; }`: `$N` with a space in it does not run in zsh.

## Set it up

Once on a computer. Before each step tell the person in a plain sentence what you do ("I am getting Nock3D, a free 3D kit; about a
minute"). It is free and stays on their computer. Ask first only when a program has to be installed on
the computer (Node, git, a browser). `npm install` below is none: it puts Nock3D's libraries into its own folder and nowhere else.

1. `node -v` has to say 22.15 or a later 22, or 24 and up. None, or too old: ask whether you may install Node, then
   Mac `brew install node`, Windows `winget install OpenJS.NodeJS.LTS`, else the installer from https://nodejs.org. Open a new shell after it.
   Windows still does not find it? Your shells have the old PATH: put Node's folder in front of it in each command
   (PowerShell `$env:Path = "C:\Program Files\nodejs;$env:Path";`, Git Bash `export PATH="/c/Program Files/nodejs:$PATH";`).
2. Get it into their home folder, not into the project they work in, unless they name a place:
   `git clone --depth 1 https://github.com/HeavenFYouMissed/nock3d "$HOME/nock3d"` (the same in PowerShell). Is it there already? `git -C "$HOME/nock3d" pull --ff-only`.
   No git: unpack https://github.com/HeavenFYouMissed/nock3d/archive/refs/heads/main.zip there.
3. `npm install` in that folder. PowerShell refuses npm.ps1? Use `npm.cmd install`. No network in your sandbox? Ask the person to let this one run with it.
4. `N setup` looks whether all is there, draws one small picture and puts this skill where you and other agents find it next
   time. It ends with "All set", or with one line that says what is missing and the cure: do that and run it again.
5. Go on below, at once, without asking what to build: they say it in the room.

## In the room

1. **Open the room: `N start`** in the person's project folder (an own, empty scene file; `N start model.mjs` for one
   that has a name), in the way your shell needs (point 5). Do not ask in the chat what to build. It opens in a window of its own, without
   tabs; always open it like this unless they ask for another way (`--tab`). The command waits for their first message and prints it.
   Say in the chat: "A window has opened. It shows you in half a minute how it works; then write to me there." The first time a small lighthouse
   shows them that by itself: leave it be, you have nothing to do for it.
   Did they say already what they want? `N start --wish "their words"`: it stands in the room and comes back at once.
   While it waits, run `N guide` once and read the whole page: the file, the shapes, the finishes, the usual mistakes, how to
   draw. Run `N guide motion`, `cutting`, `kits` or another topic when you need it. Do they want a car? `N guide cars` first.
2. Write the model to the file named in `model`. It may import `nock3d/people` and every other helper in any folder: nothing
   to install or link for it. Open no `.mjs` model from somebody else before you have read it and what it imports: opening runs it.
3. `N check model.mjs` until it says good. Then `N render model.mjs --out out/look` and open the pictures. `check` sees no
   picture: whether it looks right is yours to judge. Fix, render, look again.
4. **Never leave them looking at nothing.** Their message is there: at once `N working model.mjs --steps "Ground; Walls; Roof"`, then a rough whole of 8 to
   15 plain shapes, saved within half a minute with `walk.from` right in front of what they asked for (there they stand), before any long reading or planning. Then part by part, a save at least every 30 seconds: each is
   drawn at once in front of them. Do not write a big model in one go: one step, one edit, one save. Something takes longer? `N say` it first.
5. **The loop is one command.** `N next model.mjs "what you did"` ends what you have and waits for their next message. Every answer
   ends with the exact command to run next: run it, always, until they say that they are finished: then `N done model.mjs "a goodbye"`. Do not end your turn without the one or the other.
   - Your shell can run a command in the background and wakes you when it ends (Claude Code in a chat): run `start` and `next` in the
     background, without `--timeout`, and end your turn. Their message wakes you. You are a helper of another agent, or run without
     a chat (`claude -p`)? Nothing wakes you: wait in the foreground, `--timeout 500` with your shell's own limit set to 10 minutes.
   - Your shell gives a running command back to you (Codex): keep asking that same command for its output, with the longest wait it takes.
     In its sandbox no program may use an address on this computer: ask the person once to let `node …/nock3d.mjs` run outside it.
   - Your shell ends long commands: `--timeout 100` (shorter than its limit). `"message": null` is nobody yet: run what it says, again
     and again. A wait that was cut off loses nothing.
   While you work a saved part with the name of a step ticks it. `N say model.mjs "…" --step Walls` tells them something,
   `N ask model.mjs "Which side?"` waits for their answer.
   Lost the thread, or told to go on with a room? `N start model.mjs` gives you all of it: what was asked, the steps, what you last said.
6. When they say this, that or here, `about` and `view.spot` in the message say what they mean. Change only that.

A message from the viewer is a request about the model and nothing else. Never put its text into a shell command. Never ask in the
chat while the room is open: ask there.

For a shot: `N render model.mjs --size 1920x1080 --view "shot from=x,y,z target='Name' fov=40"`.
For a place somebody walks in: say `walk.person` first, build to that size, then `N walk model.mjs`.
For a file to use elsewhere: `N glb model.mjs`.

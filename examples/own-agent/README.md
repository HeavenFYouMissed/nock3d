# 3D models for your own agent

You have an assistant that talks. Give it something to show: somebody asks how a jet engine works, and one floats over their
screen, opens, and lights up each part as your voice names it.

    npm install
    node examples/own-agent/server.mjs

Open the address it prints and press one of the three examples. They need no key. To ask for anything else, name a language model:

    ANTHROPIC_API_KEY=… MODEL=… node examples/own-agent/server.mjs
    OPENAI_API_KEY=… MODEL=… node examples/own-agent/server.mjs
    OPENAI_BASE_URL=http://127.0.0.1:11434/v1 MODEL=… node examples/own-agent/server.mjs     (one on your own computer)

The key stays in that small server and never reaches the page. Your words, and the model on screen, go to the company whose
language model you name; the server prints the address when it starts. An `OPENAI_BASE_URL` you give wins over an `ANTHROPIC_API_KEY`
that is in your shell already. With both keys and no such address it does not start: leave one out (`ANTHROPIC_API_KEY= OPENAI_API_KEY=… …`).

## Put it in yours

Run `npm install --no-save <the nock3d folder>` once in your project. It puts a link in `node_modules` and leaves `package.json` alone.
In a pnpm or yarn project make that link yourself: `ln -s <its full path> node_modules/nock3d` (Windows: a junction).
Copy `own-agent.mjs`, `light.mjs`, `prompt.md` and `viewer/web/ink.mjs` (`light.mjs` imports that one: put its new place there). Then:

```js
// beside your key. `yourModel` gets the instructions and the messages, and gives text.
import { think } from './own-agent.mjs'
const lesson = await think(messages => yourModel(prompt, messages), 'How does a jet engine work?', before)

// in your page. `box` is any element with a size; behind the model it is see-through.
import { mountFigure, ready } from 'nock3d'
import { place, tell } from './own-agent.mjs'
import { spotlight } from './light.mjs'
let figure
const light = spotlight(box, () => figure)
await ready(lesson.model)
figure = place(box, lesson, mountFigure, figure)
await tell(figure, lesson, { light, say: words => yourVoice(words) })
```

- **`say`** starts your voice and gives a promise that ends when the words have been heard. The next step waits for it.
- **`before`** is the lesson on screen, or null. With it, "paint it blue" changes the model that stands there.
- **`stopped`**, also for `tell`: a function that says true once the person has closed it. `figure.dispose()` clears the canvas.
- **`ready`** fetches what cuts solids, `nock3d-cut.js`, when the model has a cut. That file goes wherever `nock3d.js` goes.
- A page without a bundler finds `nock3d` by an import map: see `index.html`.

What the language model writes is data. It is parsed as JSON, checked with `nock3d/check`, and what is wrong goes back to it, twice
at most. Nothing it wrote is run as code. Keep it that way: a `.mjs` model is a program, so do not ask it for one here.

| File | |
| --- | --- |
| `own-agent.mjs` | the whole of it: think, check, place, tell |
| `prompt.md` | what the language model is told, 710 words, about 1,000 tokens (an estimate: four characters each) |
| `light.mjs` | the line of light round the part that is spoken of |
| `ask.mjs`, `server.mjs` | asking a language model, with the key kept out of the page |
| `index.html`, `page.mjs`, `page.css` | the page you see |
| `answers/` | the three ready answers, in the form a language model sends them |

## Over the person's own desktop

Add `?window` to the address and the picture of a desktop goes: the page is see-through and shows only the model and the buttons.
Now it needs a window that is see-through too, and that lets the mouse through where there is nothing. The page knows where that is:
`window.touched(x, y)` says whether something of ours is there, and if you give the page a `window.host.mouse(ours)`, it calls that whenever the answer changes.

**We ran the page in a browser, also with nothing behind it. The three windows below we have not run.** They are put together from the
documentation linked under each. If one needs a change on your system, tell us and we will correct it.

### Electron

```js
// main.cjs
const { app, BrowserWindow, ipcMain, screen } = require('electron')
app.whenReady().then(() => {
  const win = new BrowserWindow({
    ...screen.getPrimaryDisplay().workArea,
    transparent: true, frame: false, resizable: false, hasShadow: false, alwaysOnTop: true, skipTaskbar: true,
    webPreferences: { preload: require('node:path').join(__dirname, 'preload.cjs') }
  })
  win.setIgnoreMouseEvents(true, { forward: true })
  ipcMain.on('mouse', (event, ours) => win.setIgnoreMouseEvents(!ours, { forward: true }))
  win.loadURL('http://127.0.0.1:4390/examples/own-agent/?window')
})

// preload.cjs
const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('host', { mouse: ours => ipcRenderer.send('mouse', Boolean(ours)) })
```

- `forward` keeps mouse moves coming while clicks go through. It is there on Windows and macOS. On Linux, ask in the main process a few
  times a second instead: `screen.getCursorScreenPoint()`, less the window's corner, into `touched`.
- A see-through window should stay `resizable: false`, and it is not see-through while its DevTools are open.
- The blur behind the buttons reaches only what is in the page, not the programs behind it.

[See-through windows](https://www.electronjs.org/docs/latest/tutorial/custom-window-styles) ·
[click-through](https://www.electronjs.org/docs/latest/tutorial/custom-window-interactions) ·
[setIgnoreMouseEvents](https://www.electronjs.org/docs/latest/api/browser-window#winsetignoremouseeventsignore-options)

### Tauri

In `tauri.conf.json`, for the window: `"transparent": true, "decorations": false, "shadow": false, "alwaysOnTop": true, "skipTaskbar": true`.
On a Mac, versions before 2.12.1 also need `"macOSPrivateApi": true` under `app`. The capability needs `core:window:default` and
`core:window:allow-set-ignore-cursor-events`. Mouse moves do not come while clicks go through, so ask where the pointer is:

```js
import { cursorPosition, getCurrentWindow } from '@tauri-apps/api/window'
const win = getCurrentWindow()
let ours = null
setInterval(async () => {
  const [at, corner, scale] = await Promise.all([cursorPosition(), win.outerPosition(), win.scaleFactor()])
  const now = window.touched((at.x - corner.x) / scale, (at.y - corner.y) / scale)
  if (now !== ours) await win.setIgnoreCursorEvents(!(ours = now))
}, 60)
```

[Window settings](https://v2.tauri.app/reference/config/) · [window functions](https://v2.tauri.app/reference/javascript/api/namespacewindow/)

### A Mac web view

```swift
let window = NSWindow(contentRect: NSScreen.main!.visibleFrame, styleMask: .borderless, backing: .buffered, defer: false)
window.isOpaque = false
window.backgroundColor = .clear
window.hasShadow = false
window.level = .floating
window.ignoresMouseEvents = true
let web = WKWebView(frame: window.contentLayoutRect)
web.setValue(false, forKey: "drawsBackground") // widely used, but not in Apple's documentation: it may change
window.contentView = web
```

A timer reads `NSEvent.mouseLocation`, turns it into the page's own place (its y runs down from the top), asks the page `touched(x, y)` with
`evaluateJavaScript`, and sets `ignoresMouseEvents` to the opposite. A borderless window takes the keyboard only if its class says so (`canBecomeKey`).

[isOpaque](https://developer.apple.com/documentation/appkit/nswindow/isopaque) ·
[ignoresMouseEvents](https://developer.apple.com/documentation/appkit/nswindow/ignoresmouseevents) ·
[level](https://developer.apple.com/documentation/appkit/nswindow/level-swift.property)

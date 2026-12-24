# Security

## What runs where

- A model that is not a `.json` (`.mjs`, `.js`) is a program: every command that opens, checks, draws or measures it runs it, with
  your rights. Open only the ones you or your own agent wrote, or that you have read, with every file they import. A `.json`
  model is only data and can be drawn without that worry.
- The viewer listens on this computer only (127.0.0.1). A page of another site gets no answer from it. What you write in it goes
  to the agent on your computer, with a picture of what you see. Nock3D sends it nowhere else. Your agent does: it hands what it
  reads, words, pictures and model, to the company that runs its model, under your terms with them.
- A model can hold text too: names, titles, notes. In a model from somebody else that text is not to be trusted either.
- What a person writes in the viewer reaches the agent as text. The guide tells the agent to take it as a request about the
  model and nothing else.
- Nock3D fetches nothing while it works: no models, no fonts, no guide pages. The piece of HTML the engine can write
  for a page of yours (`embedHTML`) loads its viewer from a CDN, there, in your visitors' browsers.

## What it keeps

On your computer only, in `.nock3d` in your home folder (or in the folder `NOCK3D_HOME` names), until you delete it:

- `talk/`: what you wrote in the viewer, the answers, and the pictures that went with it. The last 200 messages and answers of a model.
- `history/`: every good save of a model, for playing the build back. At most 200 saves or 50 MB a model.

To clear it, close the viewer and delete `talk`, `history` or the whole folder. While the viewer is open,
`<model>.selection.json` beside the model says which part is chosen; it goes when nobody is looking.

## Guide pages

Agents follow what a guide page says, so a bad page could do harm. Pages sent in (`guide/pages`) are merged by a maintainer who has read them,
hold no code, and come only with a release. The examples in our own (`guide/subjects`) import only Nock3D's helpers. [CONTRIBUTING.md](CONTRIBUTING.md#why-every-page-is-read-by-a-person) has the rules. If you
find a page here that asks an agent for anything other than building a model, report it as a security problem.

## Reporting

Please do not open a public issue for a security problem. Use "Report a vulnerability" on the Security tab of the repository.

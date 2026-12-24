# Contributing

The most useful thing you can send is a page of the drawing guide. Code is welcome too, further down.

## A page of the guide

A page teaches an agent to draw one kind of thing well: a chair, a face, a street at night. It holds what a careful maker
would say: what makes the thing look right, in which order to build it, the numbers worth knowing, one short example, and
the five usual faults with their cures.

1. Copy `guide/page-template.md` to `guide/pages/<subject>.md` and fill in every part. One page, one subject, by a
   name `node bin/nock3d.mjs guide` does not list yet.
2. Write the example as JSON. An example is model data, never code.
3. Make two pictures of the same subject with the same model and the same request: one where the agent did not have your
   page, one where it had it. Save them as `guide/pages/pictures/<subject>-without.png` and `<subject>-with.png`, each
   under 1 MB. They show everybody what the page is worth. If the second is not better, the page is not ready.
4. Check it: `node tools/check-page.mjs guide/pages/<subject>.md`, and read it as an agent will: `node bin/nock3d.mjs guide <subject>`
5. Open a pull request. Say which model you used and paste the request you gave it, word for word.

Write it yourself, from your own work. Do not copy a text or a model from somewhere else.

### Why every page is read by a person

A guide page is text that other people's agents obey. Somebody could hide an order in it. So:

- Pages come in by pull request to this repository only, and a maintainer reads every word before it is merged.
- A page may talk about building models and about nothing else. One that asks an agent to run, fetch, install or open
  something, or to ignore something, is not merged, whatever the reason given.
- A page sent in holds words and data. Code that comes with it is not merged, because a `.mjs` file runs when it is opened.
  The pages in `guide/subjects` are the maintainers' own: their examples are JavaScript that imports only Nock3D's helpers,
  and the tests run them.
- Pages travel inside a release. Nock3D never fetches a page from the internet.
- There are no votes, no download counts and no ranking of pages. A number like that can be faked, and it says nothing about
  what a page asks for.

`check-page.mjs` looks for the common tricks: links, commands, hidden characters, requests about files. Such a check misses
things. It is there to help the reader, not to replace them.

## Code

    npm install
    npm test

The tests draw in a hidden Chrome, one after another, and take a while (about 25 minutes on a Mac). On GitHub every push and
pull request runs three short lists, `node test/lists.mjs plain` (no browser), `pages` (a handful of pages) and `site` (the public
page); the whole list runs there when somebody starts `check` by hand.

- `engine/` reads a model and draws it. It came out of an app that teaches with 3D models, so you will meet its words: a
  sheet or stage is the element a model is drawn in, the host is the page round it, a lesson is what is being shown, and
  beats are the moments at which parts arrive.
- `tools/` and `bin/` are the commands, `viewer/` is the live page, `helpers/` are ready-made pieces, `guide/` is what an agent
  reads.
- A change to what a model can say needs its line in the guide and a test.
- A new dependency needs a good reason. There are two.
- Code you took from elsewhere needs its licence and a line in [THIRD_PARTY.md](THIRD_PARTY.md).

For a bug, the shortest model file that shows it and the picture you got say more than a long text.

## Licence and sign-off

What you send comes in under this project's licence, [Apache 2.0](LICENSE). Sign off every commit with `git commit -s`, which adds

    Signed-off-by: Your Name <you@your-address>

With that line you say that the [Developer Certificate of Origin 1.1](https://developercertificate.org) holds for what you send:
you made it, or you have the right to pass it on under this licence.

## The public page

`node tools/build-site.mjs --host` builds the page into `out/site` and shows it under `/nock3d/` as a static host would. The room is the viewer's own; only `site/` is the page's. `--stills` takes its first pictures anew. The workflow `pages`, started by hand, puts it on GitHub Pages.

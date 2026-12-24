// The gallery, scenes/index.html: a picture, a name and how one asks for it. Plain HTML, no script and no engine.
const ABOUT = { 'Watch it build': 'Step by step, played back in 3D.', 'Walk in': 'Places to walk about in.', 'Look closely': 'Turn them, open them up, watch them come together.' }

export function gallery ({ head, icon, repository, scenes, recordings, bytes }) {
  const groups = [
    ['Watch it build', recordings.map(({ name, title, says }) => ({ name, title, says, to: `../?watch=${name}` }))],
    ...['Walk in', 'Look closely'].map(group => [group, scenes.filter(each => each.group === group).map(each => ({ ...each, to: `${each.name}/`, size: bytes(each) }))])
  ]
  groups[1][1].unshift({ name: 'hall', title: 'The showroom', says: 'A showroom I can walk through, with the cars on stands.', to: '../hall/', size: bytes({ name: 'hall' }) })
  let count = 0
  // The first row is there at once, the rest when it comes near.
  const card = ({ name, title, says, to, size }) => `<a id="${name}" class="card glass" href="${to}"><img src="../stills/${name}-small.jpg" width="576" height="360" alt=""${count++ < 4 ? '' : ' loading="lazy"'} decoding="async"><b>${title}${size > 2e6 ? ` <i>${Math.round(size / 1e6)} MB</i>` : ''}</b><span>${[says].flat().map(words => `&ldquo;${words}&rdquo;`).join(' Then: ')}</span></a>`
  return `<!doctype html>
<html lang="en" data-ground="dark" data-page="scenes">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${head}
<title>Scenes made with Nock3D</title>
<meta name="theme-color" content="#101215">
${icon}
<link rel="stylesheet" href="../assets/page.css">
</head>
<body>
<header id="door"><b>Nock3D</b><p>Press one: it opens in 3D, here in your browser.</p><nav><a class="glass" href="../">Build your own</a><a class="glass" href="${repository}">Code</a></nav></header>
<main>
<h1>Scenes</h1>
${groups.map(([name, cards]) => `<section>\n<h2>${name}</h2>\n<p>${ABOUT[name]}</p>\n<div class="cards">\n${cards.map(card).join('\n')}\n</div>\n</section>`).join('\n')}
</main>
</body>
</html>
`
}

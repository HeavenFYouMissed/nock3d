// told.mjs — what a run of the tests says in the end, for the front page of a check on GitHub, and each skipped test with its reason.
//   node test/told.mjs <what the spec reporter wrote>
import fs from 'node:fs'

const text = fs.existsSync(process.argv[2] || '') ? fs.readFileSync(process.argv[2], 'utf8').replace(/\u001b\[\d+m/g, '') : ''
const count = word => new RegExp(`^ℹ ${word} (\\d+)$`, 'm').exec(text)?.[1]
const lines = mark => [...new Set([...text.matchAll(new RegExp(`^\\s*${mark} (.*)$`, 'gm'))].map(found => found[1].replace(/ \([\d.]+ms\)/, '')))].filter(line => line !== 'failing tests:')
if (!count('tests')) console.log('The tests did not come to their end.')
else console.log(`**${count('tests')} tests: ${count('pass')} passed, ${Number(count('fail')) + Number(count('cancelled') || 0)} failed, ${count('skipped')} skipped**`)
for (const [mark, word] of [['✖', 'Failed'], ['﹣', 'Skipped']]) if (lines(mark).length) console.log(`\n${word}:\n${lines(mark).map(line => `- ${line}`).join('\n')}`)

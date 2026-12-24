// What the page says while the agent is silent, and when it has ended.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { findBrowser } from '../../tools/browser.mjs'
import { openPage } from '../../tools/time-saves.mjs'
import { serve } from '../serve.mjs'
import { LONG, patient } from './patient.mjs'

let browser = null
try { browser = findBrowser() } catch {}

test('a silent agent keeps its job and its Stop; one that has ended is said to have stopped', { skip: !browser ? 'no browser here' : process.platform === 'win32' && 'Windows does not say which program asked', timeout: LONG }, async t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-at-work-')), file = path.join(home, 'model.json'), talk = path.join(home, 'talk')
  fs.writeFileSync(file, JSON.stringify({ title: 'Test', parts: [{ name: 'Box', shape: 'box', size: [1, 1, 1], at: [0, 0.5, 0] }] }))
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk })
  t.after(async () => { await viewer.close(); fs.rmSync(home, { recursive: true, force: true }) })
  const its = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)']) // the agent's program
  t.after(() => its.kill())
  const { key } = JSON.parse(fs.readFileSync(path.join(talk, fs.readdirSync(talk).find(name => name.endsWith('.here.json'))), 'utf8'))
  const agent = (address, body) => new Promise((resolve, reject) => { const asked = http.request({ host: '127.0.0.1', port: viewer.port, path: address, method: body ? 'POST' : 'GET', headers: { 'x-nock3d-agent': key, 'x-nock3d-who': `one ${its.pid}` } }, response => { let text = ''; response.on('data', chunk => { text += chunk }).on('end', () => resolve(JSON.parse(text))) }); asked.on('error', reject); asked.end(body && JSON.stringify(body)) })

  const page = await openPage(viewer.url)
  t.after(() => page.close())
  const until = (code, what) => patient(page)(code, what).catch(async () => assert.fail(`${what}: ${await page.ask("return document.getElementById('foot').innerText").catch(String)}`))
  const HELP = "document.querySelector('.help')", state = () => page.ask(`return [document.getElementById('agent').innerText.trim(), !${HELP}.hidden && ${HELP}.firstChild?.textContent, document.getElementById('send').dataset.stops]`)
  // The field itself, not only the page: where pictures come slowly it is hidden for a few seconds more, and what is typed is lost.
  await until("window.nock3dViewer && !document.getElementById('writing').hidden && !document.getElementById('words').disabled", 'the page is there, with its field')
  await page.ask("document.getElementById('words').focus()")
  await page.say('Input.insertText', { text: 'a town' })
  await page.ask("document.getElementById('send').click()")
  const { message } = await agent('/agent/next/job')
  await agent('/agent/had', { id: message.id }); await agent('/agent/got', { id: message.id })
  for (let n = 0; n < 45; n++) await agent('/agent/say', { text: `House ${n}` })
  await until("/Working/.test(document.getElementById('agent').innerText)", 'it is at work')
  assert.deepEqual((await state()).slice(1), [false, 'true'], 'Stop is there after many words')

  const later = async minutes => page.ask(`window.realNow ||= Date.now; Date.now = () => realNow() + ${minutes} * 60000`)
  await later(4)
  await until("/No word for 4 min/.test(document.getElementById('agent').innerText)", 'silent for a while')
  assert.deepEqual((await state()).slice(1), [false, 'true'], 'nobody is sent away')
  await later(12)
  await until(`!${HELP}.hidden`, 'silent for long')
  assert.deepEqual(await state(), ['No word for 12 min', 'If your agent has stopped, paste this to it or to another one, and it goes on:', 'true'])
  await later(0)
  await until(`${HELP}.hidden`, 'and a word from it')

  its.kill()
  await until("/has stopped/.test(document.getElementById('agent').innerText)", 'its end is seen')
  assert.deepEqual(await state(), ['Your agent has stopped', 'Your agent has stopped. Paste this to it or to another one, and it goes on where it was:', 'true'])
  if (process.env.PICTURE) fs.writeFileSync(process.env.PICTURE, Buffer.from((await page.say('Page.captureScreenshot', { format: 'png' })).data, 'base64'))
})

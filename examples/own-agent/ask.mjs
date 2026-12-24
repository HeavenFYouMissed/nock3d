// ask.mjs: one question to a language model → its answer as text. Two ways to ask cover most of them: the chat
// completions address many programs and services offer, local ones too, and Anthropic's messages address.
//
//   OPENAI_API_KEY=…     MODEL=…  [OPENAI_BASE_URL=http://127.0.0.1:11434/v1]
//   ANTHROPIC_API_KEY=…  MODEL=…  [ANTHROPIC_BASE_URL=…]
//
// The key is read here, on your computer, and never reaches the page.

/** Who is asked: { address, key, anthropic }, or null. An address you name wins over a key that happens to be in your shell; what leaves it open is an error, so that your words go to nobody by surprise. */
export function service (env = process.env) {
  const other = env.OPENAI_API_KEY || env.OPENAI_BASE_URL
  const named = env.OPENAI_BASE_URL && !env.ANTHROPIC_BASE_URL
  if (env.ANTHROPIC_API_KEY && other && !named) throw new Error('two services are set, and your words go to one only: leave out ANTHROPIC_API_KEY, or OPENAI_API_KEY and OPENAI_BASE_URL (for one command: ANTHROPIC_API_KEY= in front of it)')
  if (env.ANTHROPIC_API_KEY && !named) return { address: `${env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com'}/v1/messages`, key: env.ANTHROPIC_API_KEY, anthropic: true }
  return other ? { address: `${env.OPENAI_BASE_URL || 'https://api.openai.com/v1'}/chat/completions`, key: env.OPENAI_API_KEY, anthropic: false } : null
}

export async function ask (system, messages, env = process.env) {
  const to = service(env)
  if (!to) throw new Error('no language model is named')
  const post = async (headers, body) => {
    const response = await fetch(to.address, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ model: env.MODEL, ...body }), signal: AbortSignal.timeout(180_000) })
    if (!response.ok) throw new Error(`the language model said ${response.status}: ${(await response.text()).slice(0, 300)}`)
    return response.json()
  }
  if (to.anthropic) {
    const answer = await post({ 'x-api-key': to.key, 'anthropic-version': '2023-06-01' }, { max_tokens: 16_000, system, messages })
    return answer.content.filter(part => part.type === 'text').map(part => part.text).join('')
  }
  const answer = await post(to.key ? { authorization: `Bearer ${to.key}` } : {}, { messages: [{ role: 'system', content: system }, ...messages] })
  return answer.choices[0].message.content
}

/** Whether there is anybody to ask. */
export const ready = (env = process.env) => Boolean(env.MODEL && (env.ANTHROPIC_API_KEY || env.OPENAI_API_KEY || env.OPENAI_BASE_URL))

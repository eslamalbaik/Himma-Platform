// Sends one AI request (the AI Center, the writer's assistant, the knowledge assistant) and reads the answer while
// the model writes it (App\Ai\AiStream: server-sent events). `onText(text)` gets the answer's JSON text so far,
// '' when another model takes over. Resolves with the finished answer (the `data` of the plain request); rejects
// with an Error whose message is the error code.

// ** Config
import { currentCommunity } from 'src/configs/community'

const fail = code => {
  throw new Error(code || 'network_error')
}

const streamAi = async (url, body, onText) => {
  let response
  try {
    response = await fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', 'X-Community': currentCommunity() },
      body: JSON.stringify(body)
    })
  } catch {
    fail()
  }

  // Checks that fail before the run (sign-in, limits, missing text) answer with plain JSON.
  if (!(response.headers.get('content-type') || '').includes('text/event-stream') || !response.body) {
    const json = await response.json().catch(() => null)
    if (response.ok && json?.data) return json.data
    fail(json?.error?.code)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let text = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true }).replace(/\r/g, '')
    let end
    while ((end = buffer.indexOf('\n\n')) >= 0) {
      const block = buffer.slice(0, end)
      buffer = buffer.slice(end + 2)
      if (!block.startsWith('data:')) continue
      const event = JSON.parse(block.slice(5))
      if (event.type === 'text') {
        text += event.text
        onText?.(text)
      } else if (event.type === 'restart') {
        text = ''
        onText?.('')
      } else if (event.type === 'done') {
        return event.data
      } else if (event.type === 'error') {
        fail(event.code)
      }
    }
  }
  fail()
}

export default streamAi

// Runs one AI Center task (`POST /api/admin/ai/run` or `/api/me/ai/run`) and keeps the answer, the error code,
// whether it is running and, while it runs, the answer's text so far (`preview`, streamed: src/views/ai/streamAi).

// ** React Imports
import { useState } from 'react'

// ** Components
import streamAi from 'src/views/ai/streamAi'

const useAiRun = url => {
  const [answer, setAnswer] = useState(null)
  const [errorCode, setErrorCode] = useState(null)
  const [running, setRunning] = useState(null)
  const [preview, setPreview] = useState('')

  // `fresh`: ask the model again rather than show the saved answer to the same request.
  const run = (task, input, { fresh = false } = {}) => {
    setRunning(task)
    setErrorCode(null)
    setAnswer(null)
    setPreview('')

    return streamAi(url, { task, ...input, ...(fresh ? { fresh: true } : {}) }, setPreview)
      .then(setAnswer)
      .catch(err => setErrorCode(err.message || 'network_error'))
      .finally(() => setRunning(null))
  }

  return { answer, errorCode, running, preview, run, clear: () => setAnswer(null) }
}

export default useAiRun

// Runs one AI Center task (`POST /api/admin/ai/run` or `/api/me/ai/run`) and keeps the answer, the error code and
// whether it is running.

// ** React Imports
import { useState } from 'react'

// ** Third Party Imports
import axios from 'axios'

const useAiRun = url => {
  const [answer, setAnswer] = useState(null)
  const [errorCode, setErrorCode] = useState(null)
  const [running, setRunning] = useState(null)

  const run = (task, input) => {
    setRunning(task)
    setErrorCode(null)
    setAnswer(null)

    return axios
      .post(url, { task, ...input })
      .then(({ data }) => setAnswer(data.data))
      .catch(err => setErrorCode(err.response?.data?.error?.code || 'network_error'))
      .finally(() => setRunning(null))
  }

  return { answer, errorCode, running, run, clear: () => setAnswer(null) }
}

export default useAiRun

// What the reader sees while an AI answer is being written: the seconds since the request, and the answer's
// texts as they arrive (read from the unfinished JSON). The finished answer replaces it (AiResult).

// ** React Imports
import { useEffect, useState } from 'react'

// ** MUI Imports
import Box from '@mui/material/Box'
import LinearProgress from '@mui/material/LinearProgress'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// The string values of a JSON text that is still being written, the last one possibly unfinished. Keys (a string
// followed by ":") and fixed codes such as "pass" or "fill_blank" are left out.
export const partialStrings = json => {
  const values = []
  let i = json.indexOf('"')
  while (i >= 0 && i < json.length) {
    let j = i + 1
    let value = ''
    while (j < json.length && json[j] !== '"') {
      if (json[j] === '\\') {
        const next = json[j + 1]
        if (next === undefined) break
        if (next === 'u') {
          const code = parseInt(json.slice(j + 2, j + 6), 16)
          value += Number.isNaN(code) ? '' : String.fromCharCode(code)
          j += 6
        } else {
          value += next === 'n' ? '\n' : next === 't' ? ' ' : next
          j += 2
        }
        continue
      }
      value += json[j]
      j += 1
    }
    const closed = json[j] === '"'
    const after = closed ? json.slice(j + 1).trimStart()[0] : undefined
    if (after !== ':' && value.trim() && !/^[A-Za-z_]+$/.test(value)) values.push(value)
    i = closed ? json.indexOf('"', j + 1) : -1
  }

  return values
}

const AiLivePreview = ({ text, waitingLabel }) => {
  const { t } = useTranslation()
  const [started] = useState(() => Date.now())
  const [now, setNow] = useState(started)

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 100)

    return () => clearInterval(timer)
  }, [])

  const values = text ? partialStrings(text) : []
  const seconds = ((now - started) / 1000).toFixed(1)

  return (
    <Box sx={{ py: 2 }} aria-live='polite'>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, mb: 1 }}>
        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
          {values.length ? t('ai.live.writing') : waitingLabel || t('ai.live.waiting')}
        </Typography>
        <Typography variant='body2' sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
          {t('ai.live.seconds', { seconds })}
        </Typography>
      </Box>
      <LinearProgress />
      {values.length ? (
        <Box sx={{ mt: 4, color: 'text.secondary' }} dir='auto'>
          {values.map((value, index) => (
            <Typography key={index} variant='body2' sx={{ whiteSpace: 'pre-line', mb: 1.5 }} dir='auto'>
              {value}
            </Typography>
          ))}
        </Box>
      ) : null}
    </Box>
  )
}

export default AiLivePreview

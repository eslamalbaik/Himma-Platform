// The knowledge assistant of the repository (`POST /api/public/repository/ask`, Gemini): a signed-in reader asks
// a question and gets an answer drawn from the repository's published articles only, with links to them.

// ** React Imports
import { useState } from 'react'

// ** Next Import
import Link from 'next/link'
import { useRouter } from 'next/router'

// ** MUI Imports
import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import Chip from '@mui/material/Chip'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import CardContent from '@mui/material/CardContent'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Hooks
import { useAuth } from 'src/hooks/useAuth'

// ** Components
import Icon from 'src/@core/components/icon'
import AiLivePreview from 'src/views/ai/AiLivePreview'
import streamAi from 'src/views/ai/streamAi'

const KnowledgeAssistant = ({ language }) => {
  const { t } = useTranslation()
  const { user } = useAuth()
  const router = useRouter()
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState(null)
  const [cached, setCached] = useState(false)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState('')
  const [error, setError] = useState(null)

  // The answer is shown while it is written (streamed); `fresh` asks again instead of the saved answer.
  const ask = (text, fresh = false) => {
    const q = (text ?? question).trim()
    if (q.length < 3) return
    setQuestion(q)
    setBusy(true)
    setError(null)
    setPreview('')
    streamAi('/api/public/repository/ask', { question: q, language, ...(fresh ? { fresh: true } : {}) }, setPreview)
      .then(data => {
        setAnswer(data.result)
        setCached(Boolean(data.cached))
      })
      .catch(err => setError(err.message || 'network_error'))
      .finally(() => setBusy(false))
  }

  return (
    <Card variant='outlined' elevation={0} sx={{ mb: 8 }}>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1 }}>
          <Icon icon='tabler:sparkles' />
          <Typography variant='h6'>{t('repository.assistant.title')}</Typography>
        </Box>
        <Typography variant='body2' sx={{ color: 'text.secondary', mb: 4 }}>
          {t('repository.assistant.intro')}
        </Typography>

        {user ? (
          <Box
            component='form'
            onSubmit={e => {
              e.preventDefault()
              ask()
            }}
            sx={{ display: 'flex', gap: 2, flexWrap: { xs: 'wrap', sm: 'nowrap' } }}
          >
            <TextField
              fullWidth
              size='small'
              value={question}
              onChange={e => setQuestion(e.target.value)}
              placeholder={t('repository.assistant.placeholder')}
              inputProps={{ maxLength: 500, 'aria-label': t('repository.assistant.placeholder') }}
            />
            <Button
              type='submit'
              variant='contained'
              disabled={busy || question.trim().length < 3}
              sx={{ borderRadius: 99, flexShrink: 0 }}
            >
              {t('repository.assistant.ask')}
            </Button>
          </Box>
        ) : (
          <Alert
            severity='info'
            action={
              <Button
                color='inherit'
                size='small'
                component={Link}
                href={`/login?returnUrl=${encodeURIComponent(router.asPath)}`}
              >
                {t('site.signIn')}
              </Button>
            }
          >
            {t('repository.assistant.signIn')}
          </Alert>
        )}

        {busy ? (
          <Box sx={{ mt: 4 }}>
            <AiLivePreview text={preview} waitingLabel={t('repository.assistant.thinking')} />
          </Box>
        ) : null}
        {error ? (
          <Alert severity='error' sx={{ mt: 4 }}>
            {t(`errors.${error}`)}
          </Alert>
        ) : null}

        {answer && !busy ? (
          <Box sx={{ mt: 5 }}>
            <Typography sx={{ whiteSpace: 'pre-line', lineHeight: 1.8 }}>{answer.answer}</Typography>
            {answer.articles?.length ? (
              <Box sx={{ mt: 4 }}>
                <Typography variant='body2' sx={{ fontWeight: 600, mb: 2 }}>
                  {t('repository.assistant.used')}
                </Typography>
                <Box component='ol' sx={{ m: 0, ps: 5 }}>
                  {answer.articles.map(article => (
                    <li key={article.id}>
                      <Box
                        component={Link}
                        href={`/stories/${article.id}`}
                        dir='auto'
                        sx={{ color: 'primary.main', textDecoration: 'none' }}
                      >
                        {article.title}
                      </Box>
                    </li>
                  ))}
                </Box>
              </Box>
            ) : null}
            {answer.followUps?.length ? (
              <Box sx={{ mt: 4 }}>
                <Typography variant='body2' sx={{ fontWeight: 600, mb: 2 }}>
                  {t('repository.assistant.followUps')}
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                  {answer.followUps.map(text => (
                    <Chip key={text} label={text} variant='outlined' onClick={() => ask(text)} />
                  ))}
                </Box>
              </Box>
            ) : null}
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2, mt: 4 }}>
              <Typography variant='caption' sx={{ color: 'text.secondary', flex: 1 }}>
                {t('repository.assistant.note')}
                {cached ? ` ${t('ai.cached')}` : ''}
              </Typography>
              <Button size='small' variant='text' onClick={() => ask(question, true)}>
                {t('ai.again')}
              </Button>
            </Box>
          </Box>
        ) : null}
      </CardContent>
    </Card>
  )
}

export default KnowledgeAssistant

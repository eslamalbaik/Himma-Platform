// The writer's AI assistant in `/write` (REQUIREMENTS.md §8.1): the writer's tasks on the story being written,
// in the writer's own community. Suggestions are applied to the form only when the writer presses "Use".

// ** React Imports
import { useEffect, useState } from 'react'

// ** MUI Imports
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import axios from 'axios'
import { useTranslation } from 'react-i18next'

// ** Components
import HinnahLoader from 'src/@core/components/spinner/HinnahLoader'
import AiLivePreview from 'src/views/ai/AiLivePreview'
import AiResult from 'src/views/ai/AiResult'
import ListenButton from 'src/views/ai/ListenButton'
import useAiRun from 'src/views/ai/useAiRun'

// Same as App\Ai\AiAssistant::WRITER_TASKS.
export const WRITER_TASKS = [
  'titles',
  'improve',
  'summary',
  'tags',
  'questions',
  'quiz',
  'worksheet',
  'precheck',
  'review',
  'rights'
]

const AiAssistantDialog = ({ open, onClose, story, onApply }) => {
  const { t } = useTranslation()
  const [status, setStatus] = useState(null)
  const { answer, errorCode, running, preview, run } = useAiRun('/api/me/ai/run')

  useEffect(() => {
    if (!open || status) return
    axios
      .get('/api/me/ai/status')
      .then(({ data }) => setStatus(data.data))
      .catch(() => setStatus({ configured: false }))
  }, [open, status])

  const available = status?.configured && status.enabled && status.membersEnabled
  const tasks = WRITER_TASKS.filter(task => status?.tasks?.includes(task))
  const text = [story.title, story.body].filter(Boolean).join('\n\n')
  const input = { articleId: story.id || undefined, title: story.title, body: story.body }

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth='md' scroll='paper'>
      <DialogTitle>{t('ai.assistant')}</DialogTitle>
      <DialogContent dividers>
        {!status ? (
          <HinnahLoader size={40} />
        ) : !available ? (
          <Alert severity='info'>{t(status.configured ? 'ai.disabled' : 'ai.notConfigured')}</Alert>
        ) : (
          <>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 4 }}>
              {tasks.map(task => (
                <Chip
                  key={task}
                  label={t(`ai.task.${task}`)}
                  color={answer?.task === task || running === task ? 'primary' : 'default'}
                  variant={answer?.task === task ? 'filled' : 'outlined'}
                  disabled={Boolean(running)}
                  onClick={() => run(task, input)}
                />
              ))}
              <ListenButton text={text} language={story.language} size='small' sx={{ borderRadius: 99 }} />
            </Box>
            <Alert severity='info' icon={false} sx={{ mb: 4 }}>
              <Typography variant='body2'>{t('ai.disclaimer')}</Typography>
            </Alert>
            {errorCode ? (
              <Alert severity='error' sx={{ mb: 4 }}>
                {t(`errors.${errorCode}`)}
              </Alert>
            ) : null}
            {running ? (
              <AiLivePreview text={preview} />
            ) : (
              <AiResult
                answer={answer}
                onApply={onApply}
                onAgain={answer ? () => run(answer.task, input, { fresh: true }) : undefined}
              />
            )}
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ justifyContent: 'space-between', px: 6, py: 3 }}>
        <Typography variant='caption' sx={{ color: 'text.secondary', maxWidth: 520 }}>
          {t('ai.policy')}
        </Typography>
        <Button onClick={onClose}>{t('admin.common.close')}</Button>
      </DialogActions>
    </Dialog>
  )
}

export default AiAssistantDialog

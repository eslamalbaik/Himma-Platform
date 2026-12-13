// ** React Imports
import { useEffect, useState } from 'react'

// ** Next Import
import Link from 'next/link'

// ** MUI Imports
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import Button from '@mui/material/Button'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Views
import ArticleMediaPolicy from 'src/views/site/disclosure/ArticleMediaPolicy'

// The editor's publishing checklist (editorial and media policy, 2026-12-13): before approving, every item the
// article needs (`requiredPolicyItems`, from App\Models\Article) is confirmed. A declaration that forbids publishing
// (`policyBlocker`: pending consent, children without their guardian's consent, ...) is shown and blocks it.
const PolicyChecklistDialog = ({ open, article, confirmLabel, submitting, errorCode, onConfirm, onClose }) => {
  const { t } = useTranslation()
  const [ticked, setTicked] = useState([])

  useEffect(() => {
    if (open) setTicked([])
  }, [open, article])

  const items = article?.requiredPolicyItems || []
  const blocker = article?.policyBlocker
  const complete = items.every(item => ticked.includes(item))

  const toggle = item =>
    setTicked(current => (current.includes(item) ? current.filter(value => value !== item) : [...current, item]))

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} maxWidth='sm' fullWidth>
      <DialogTitle>{t('policy.checklist.title')}</DialogTitle>
      <DialogContent>
        {errorCode ? (
          <Alert severity='error' sx={{ mb: 4 }}>
            {t(`errors.${errorCode}`)}
          </Alert>
        ) : null}
        <Typography variant='body2' sx={{ color: 'text.secondary', mb: 2 }} dir='auto'>
          {article?.title}
        </Typography>
        {blocker ? (
          <Alert severity='warning' sx={{ mb: 4 }}>
            {t(`errors.${blocker}`)}
          </Alert>
        ) : (
          <Alert severity='info' sx={{ mb: 4 }}>
            {t('policy.checklist.hint')}{' '}
            <Link href='/policies/editors' target='_blank' style={{ color: 'inherit', fontWeight: 600 }}>
              {t('policies.readGuide')}
            </Link>
          </Alert>
        )}
        <ArticleMediaPolicy article={article} sx={{ mb: 4 }} />
        {items.map(item => (
          <Box key={item} sx={{ py: 1 }}>
            <FormControlLabel
              disabled={Boolean(blocker)}
              control={<Checkbox checked={ticked.includes(item)} onChange={() => toggle(item)} />}
              label={
                <Box>
                  <Typography sx={{ fontWeight: 500 }}>{t(`policy.check.${item}.label`)}</Typography>
                  <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    {t(`policy.check.${item}.hint`)}
                  </Typography>
                </Box>
              }
              sx={{ alignItems: 'flex-start', '& .MuiCheckbox-root': { pt: 0.5 } }}
            />
          </Box>
        ))}
      </DialogContent>
      <DialogActions sx={{ px: 6, pb: 6 }}>
        <Button variant='tonal' color='secondary' onClick={onClose} disabled={submitting}>
          {t('admin.common.cancel')}
        </Button>
        <Button
          variant='contained'
          onClick={() => onConfirm(ticked)}
          disabled={submitting || !complete || Boolean(blocker)}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default PolicyChecklistDialog

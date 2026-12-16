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

// The editor's confirmation before publishing (editorial and media policy, 2026-12-13, made one tick on the owner's
// request of 2026-12-16): one box confirms every checklist item the article needs (`requiredPolicyItems`, from
// App\Models\Article), which are listed under it. A declaration that forbids publishing (`policyBlocker`: pending
// consent, children without their guardian's consent, ...) is shown and blocks it.
const PolicyChecklistDialog = ({ open, article, confirmLabel, submitting, errorCode, onConfirm, onClose }) => {
  const { t } = useTranslation()
  const [confirmed, setConfirmed] = useState(false)

  useEffect(() => {
    if (open) setConfirmed(false)
  }, [open, article])

  const items = article?.requiredPolicyItems || []
  const blocker = article?.policyBlocker

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} maxWidth='sm' fullWidth>
      <DialogTitle>{t('policy.checklist.publishTitle')}</DialogTitle>
      <DialogContent>
        {errorCode ? (
          <Alert severity='error' sx={{ mb: 4 }}>
            {t(`errors.${errorCode}`)}
          </Alert>
        ) : null}
        <Typography sx={{ fontWeight: 600, mb: 4 }} dir='auto'>
          {article?.title}
        </Typography>
        {blocker ? (
          <Alert severity='warning' sx={{ mb: 4 }}>
            {t(`errors.${blocker}`)}
          </Alert>
        ) : null}
        <FormControlLabel
          disabled={Boolean(blocker)}
          control={<Checkbox checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />}
          label={<Typography sx={{ fontWeight: 500 }}>{t('policy.checklist.confirmAll')}</Typography>}
        />
        <Box component='ul' sx={{ mt: 1, mb: 2, ps: 6, color: 'text.secondary' }}>
          {items.map(item => (
            <Typography component='li' variant='body2' key={item}>
              {t(`policy.check.${item}.label`)}
            </Typography>
          ))}
        </Box>
        <Typography variant='caption' sx={{ color: 'text.disabled' }}>
          {t('policy.checklist.recorded')}{' '}
          <Link href='/policies/editors' target='_blank' style={{ color: 'inherit', fontWeight: 600 }}>
            {t('policies.readGuide')}
          </Link>
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 6, pb: 6 }}>
        <Button variant='tonal' color='secondary' onClick={onClose} disabled={submitting}>
          {t('admin.common.cancel')}
        </Button>
        <Button
          variant='contained'
          onClick={() => onConfirm(items)}
          disabled={submitting || !confirmed || Boolean(blocker)}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default PolicyChecklistDialog

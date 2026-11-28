// Suspend or revoke asks why (kept in the card's history); renew asks how many days to add.

// ** React Imports
import { useState } from 'react'

// ** MUI Imports
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Custom Components
import CustomTextField from 'src/@core/components/mui/text-field'
import { postCard } from './helpers'

// `action`: suspend | revoke | renew | reactivate. The dialog posts it and gives the updated card back.
const ReasonDialog = ({ card, action, onClose, onDone }) => {
  const { t } = useTranslation()
  const [value, setValue] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorCode, setErrorCode] = useState(null)

  const needsReason = action === 'suspend' || action === 'revoke'
  const isRenew = action === 'renew'

  const close = () => {
    setValue('')
    setErrorCode(null)
    onClose()
  }

  const submit = () => {
    const body = needsReason ? { reason: value } : isRenew ? { days: value ? Number(value) : null } : {}
    setSubmitting(true)
    setErrorCode(null)
    postCard(`/${card.id}/${action}`, body)
      .then(updated => {
        onDone(updated)
        close()
      })
      .catch(err => setErrorCode(err.response?.data?.error?.code || 'network_error'))
      .finally(() => setSubmitting(false))
  }

  return (
    <Dialog open={Boolean(card && action)} onClose={submitting ? undefined : close} maxWidth='xs' fullWidth>
      <DialogTitle>{t(`membership.action.${action}.title`)}</DialogTitle>
      <DialogContent>
        {errorCode ? (
          <Alert severity='error' sx={{ mb: 4 }}>
            {t(`errors.${errorCode}`)}
          </Alert>
        ) : null}
        <DialogContentText sx={{ mb: needsReason || isRenew ? 4 : 0 }}>
          {t(`membership.action.${action}.message`)}
        </DialogContentText>
        {needsReason ? (
          <CustomTextField
            fullWidth
            multiline
            minRows={2}
            label={t('membership.field.reason')}
            value={value}
            onChange={e => setValue(e.target.value)}
            inputProps={{ maxLength: 500 }}
          />
        ) : null}
        {isRenew ? (
          <CustomTextField
            fullWidth
            type='number'
            label={t('membership.field.renewDays')}
            helperText={t('membership.field.daysHelp')}
            value={value}
            onChange={e => setValue(e.target.value)}
            inputProps={{ min: 1, max: 1825 }}
          />
        ) : null}
      </DialogContent>
      <DialogActions sx={{ px: 6, pb: 6 }}>
        <Button variant='tonal' color='secondary' onClick={close} disabled={submitting}>
          {t('admin.common.cancel')}
        </Button>
        <Button
          variant='contained'
          color={action === 'revoke' || action === 'suspend' ? 'error' : 'primary'}
          onClick={submit}
          disabled={submitting || (needsReason && !value.trim())}
        >
          {t(`membership.action.${action}.confirm`)}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default ReasonDialog

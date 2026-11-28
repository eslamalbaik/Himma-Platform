// The gate: type or scan a card's code, pick the event, and record the visit (or an interaction).
// A refused card says why and is written to its history too.

// ** React Imports
import { useState } from 'react'

// ** MUI Imports
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Grid from '@mui/material/Grid'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import axios from 'axios'
import { useTranslation } from 'react-i18next'

// ** Custom Components
import CustomTextField from 'src/@core/components/mui/text-field'
import useApiOptions from 'src/hooks/useApiOptions'
import { localName, pickLang } from 'src/views/admin/billing/format'

const CheckInDialog = ({ open, onClose, onChecked }) => {
  const { t, i18n } = useTranslation()
  const lang = pickLang(i18n)
  const events = useApiOptions('/api/admin/memberships/events', { enabled: open })
  const [code, setCode] = useState('')
  const [eventId, setEventId] = useState('')
  const [kind, setKind] = useState('visit')
  const [submitting, setSubmitting] = useState(false)
  const [errorCode, setErrorCode] = useState(null)
  const [accepted, setAccepted] = useState(null)

  const close = () => {
    setCode('')
    setErrorCode(null)
    setAccepted(null)
    onClose()
  }

  const submit = e => {
    e.preventDefault()
    setSubmitting(true)
    setErrorCode(null)
    setAccepted(null)
    axios
      .post('/api/admin/memberships/check-in', { code, kind, targetType: 'event', targetId: eventId })
      .then(({ data }) => {
        setAccepted(data.data.card)
        setCode('')
        onChecked?.(data.data.card)
      })
      .catch(err => setErrorCode(err.response?.data?.error?.code || 'network_error'))
      .finally(() => setSubmitting(false))
  }

  return (
    <Dialog open={open} onClose={submitting ? undefined : close} maxWidth='sm' fullWidth>
      <DialogTitle>{t('membership.checkIn.title')}</DialogTitle>
      <form onSubmit={submit} noValidate>
        <DialogContent>
          <Typography sx={{ color: 'text.secondary', mb: 4 }}>{t('membership.checkIn.help')}</Typography>
          {errorCode ? (
            <Alert severity='error' sx={{ mb: 4 }}>
              {t(`errors.${errorCode}`)}
            </Alert>
          ) : null}
          {accepted ? (
            <Alert severity='success' sx={{ mb: 4 }}>
              {t('membership.checkIn.accepted', {
                name: localName(accepted.holder, 'name', lang),
                type: t(`membership.types.${accepted.type}`)
              })}
            </Alert>
          ) : null}
          <Grid container spacing={4}>
            <Grid item xs={12}>
              <CustomTextField
                fullWidth
                autoFocus
                dir='ltr'
                label={t('membership.field.code')}
                placeholder='HNV-XXXX-XXXX'
                value={code}
                onChange={e => setCode(e.target.value)}
              />
            </Grid>
            <Grid item xs={12} sm={8}>
              <CustomTextField
                select
                fullWidth
                label={t('membership.field.event')}
                value={eventId}
                onChange={e => setEventId(e.target.value)}
                SelectProps={{ displayEmpty: true }}
                helperText={events.length === 0 ? t('membership.checkIn.noEvents') : undefined}
              >
                {events.map(event => (
                  <MenuItem key={event.id} value={event.id}>
                    {localName(event, 'title', lang)}
                  </MenuItem>
                ))}
              </CustomTextField>
            </Grid>
            <Grid item xs={12} sm={4}>
              <CustomTextField
                select
                fullWidth
                label={t('membership.field.use')}
                value={kind}
                onChange={e => setKind(e.target.value)}
              >
                {['visit', 'interaction'].map(value => (
                  <MenuItem key={value} value={value}>
                    {t(`membership.log.${value}`)}
                  </MenuItem>
                ))}
              </CustomTextField>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 6, pb: 6 }}>
          <Button variant='tonal' color='secondary' onClick={close} disabled={submitting}>
            {t('admin.common.close')}
          </Button>
          <Button type='submit' variant='contained' disabled={submitting || !code.trim() || !eventId}>
            {t('membership.checkIn.submit')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}

export default CheckInDialog

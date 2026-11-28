// Issue a membership card: its type, then the holder (an organization for an institution card, or just a name).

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

// ** Third Party Imports
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

// ** Custom Components
import CustomTextField from 'src/@core/components/mui/text-field'
import TenantPicker from 'src/views/admin/billing/TenantPicker'
import { formLanguage, inLanguage } from 'src/configs/community'
import { TYPES, postCard } from './helpers'

const IssueDialog = ({ open, initialType, onClose, onIssued }) => {
  const { t } = useTranslation()

  // The name is asked in the community's language only; the server copies it into the other one.
  const nameField = inLanguage('holderName', formLanguage())
  const [tenant, setTenant] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [errorCode, setErrorCode] = useState(null)

  const {
    control,
    handleSubmit,
    watch,
    reset,
    formState: { errors }
  } = useForm({ values: { type: initialType || 'visitor', [nameField]: '', holderEmail: '', days: '' } })

  const type = watch('type')

  const close = () => {
    setTenant(null)
    setErrorCode(null)
    reset()
    onClose()
  }

  // An institution card can take its name from the organization; the others need a name typed here.
  const submit = data => {
    const body = { type: data.type, holderEmail: data.holderEmail || null, days: data.days ? Number(data.days) : null }
    if (data.type === 'institution' && tenant) body.tenantId = tenant.id
    else body[nameField] = data[nameField]

    setSubmitting(true)
    setErrorCode(null)
    postCard('', body)
      .then(card => {
        onIssued(card)
        close()
      })
      .catch(err => setErrorCode(err.response?.data?.error?.code || 'network_error'))
      .finally(() => setSubmitting(false))
  }

  return (
    <Dialog open={open} onClose={submitting ? undefined : close} maxWidth='sm' fullWidth>
      <DialogTitle>{t('membership.issue.title')}</DialogTitle>
      <form onSubmit={handleSubmit(submit)} noValidate>
        <DialogContent>
          {errorCode ? (
            <Alert severity='error' sx={{ mb: 4 }}>
              {t(`errors.${errorCode}`)}
            </Alert>
          ) : null}
          <Grid container spacing={4}>
            <Grid item xs={12}>
              <Controller
                name='type'
                control={control}
                render={({ field }) => (
                  <CustomTextField {...field} select fullWidth label={t('membership.field.type')}>
                    {TYPES.map(value => (
                      <MenuItem key={value} value={value}>
                        {t(`membership.types.${value}`)}
                      </MenuItem>
                    ))}
                  </CustomTextField>
                )}
              />
            </Grid>
            {type === 'institution' ? (
              <Grid item xs={12}>
                <TenantPicker value={tenant} onChange={setTenant} label={t('membership.field.organization')} />
              </Grid>
            ) : null}
            {!(type === 'institution' && tenant) ? (
              <Grid item xs={12}>
                <Controller
                  name={nameField}
                  control={control}
                  rules={{ required: true }}
                  render={({ field }) => (
                    <CustomTextField
                      {...field}
                      fullWidth
                      label={t('membership.field.holderName')}
                      error={Boolean(errors[nameField])}
                    />
                  )}
                />
              </Grid>
            ) : null}
            <Grid item xs={12} sm={7}>
              <Controller
                name='holderEmail'
                control={control}
                render={({ field }) => (
                  <CustomTextField {...field} fullWidth type='email' dir='ltr' label={t('membership.field.email')} />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={5}>
              <Controller
                name='days'
                control={control}
                render={({ field }) => (
                  <CustomTextField
                    {...field}
                    fullWidth
                    type='number'
                    label={t('membership.field.days')}
                    helperText={t('membership.field.daysHelp')}
                    inputProps={{ min: 1, max: 1825 }}
                  />
                )}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 6, pb: 6 }}>
          <Button variant='tonal' color='secondary' onClick={close} disabled={submitting}>
            {t('admin.common.cancel')}
          </Button>
          <Button type='submit' variant='contained' disabled={submitting}>
            {t('membership.issue.submit')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}

export default IssueDialog

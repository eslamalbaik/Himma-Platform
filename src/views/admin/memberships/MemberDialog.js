// Add a sub-member under a card of the tree, or edit a member (name, email, relationship). `api` is the dashboard's
// `/api/admin/memberships` or the member's `/api/me/cards`; only staff set how long a new card lasts.

// ** React Imports
import { useEffect, useState } from 'react'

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
import { formLanguage, inLanguage } from 'src/configs/community'
import { localName, pickLang } from 'src/views/admin/billing/format'

const MemberDialog = ({ api, staff, relationships, mode, node, onClose, onSaved }) => {
  const { t, i18n } = useTranslation()
  const lang = pickLang(i18n)
  const isAdd = mode === 'add'

  // The name is asked in the community's language only; the server copies it into the other one.
  const nameField = inLanguage('holderName', formLanguage(node))
  const [form, setForm] = useState({})
  const [errorCode, setErrorCode] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!node) return
    setErrorCode(null)
    setForm(
      isAdd
        ? { type: node.childTypes[0], name: '', email: '', relationship: '', days: '' }
        : {
            name: node.holder[nameField === 'holderNameEn' ? 'nameEn' : 'nameAr'] || '',
            email: node.holder.email || '',
            relationship: node.relationship || ''
          }
    )
  }, [node, isAdd, nameField])

  const set = key => e => setForm(state => ({ ...state, [key]: e.target.value }))

  const submit = () => {
    const body = { [nameField]: form.name, holderEmail: form.email || null }
    if (form.relationship) body.relationship = form.relationship
    if (isAdd) {
      body.type = form.type
      if (staff && form.days) body.days = Number(form.days)
    }

    setSubmitting(true)
    setErrorCode(null)
    const request = isAdd ? axios.post(`${api}/${node.id}/members`, body) : axios.put(`${api}/${node.id}`, body)
    request
      .then(({ data }) => {
        onSaved(data.data)
        onClose()
      })
      .catch(err => setErrorCode(err.response?.data?.error?.code || 'network_error'))
      .finally(() => setSubmitting(false))
  }

  const needsRelationship = isAdd || node?.level === 'sub'

  return (
    <Dialog open={Boolean(node)} onClose={submitting ? undefined : onClose} maxWidth='sm' fullWidth>
      <DialogTitle>{t(isAdd ? 'membership.tree.addTitle' : 'membership.tree.editTitle')}</DialogTitle>
      <DialogContent>
        {isAdd && node ? (
          <Typography variant='body2' sx={{ color: 'text.secondary', mb: 4 }}>
            {t('membership.tree.addUnder', { name: localName(node.holder, 'name', lang), code: node.code })}
          </Typography>
        ) : null}
        {errorCode ? (
          <Alert severity='error' sx={{ mb: 4 }}>
            {t(`errors.${errorCode}`)}
          </Alert>
        ) : null}
        <Grid container spacing={4} sx={{ pt: 1 }}>
          {isAdd ? (
            <Grid item xs={12} sm={6}>
              <CustomTextField
                select
                fullWidth
                label={t('membership.field.type')}
                value={form.type || ''}
                onChange={set('type')}
              >
                {(node?.childTypes || []).map(value => (
                  <MenuItem key={value} value={value}>
                    {t(`membership.types.${value}`)}
                  </MenuItem>
                ))}
              </CustomTextField>
            </Grid>
          ) : null}
          {needsRelationship ? (
            <Grid item xs={12} sm={isAdd ? 6 : 12}>
              <CustomTextField
                select
                fullWidth
                label={t('membership.tree.field.relationship')}
                value={form.relationship || ''}
                onChange={set('relationship')}
                SelectProps={{ displayEmpty: !isAdd }}
              >
                {relationships.map(value => (
                  <MenuItem key={value} value={value}>
                    {t(`membership.tree.relationship.${value}`)}
                  </MenuItem>
                ))}
              </CustomTextField>
            </Grid>
          ) : null}
          <Grid item xs={12}>
            <CustomTextField
              fullWidth
              label={t('membership.field.holderName')}
              value={form.name || ''}
              onChange={set('name')}
            />
          </Grid>
          <Grid item xs={12} sm={staff && isAdd ? 7 : 12}>
            <CustomTextField
              fullWidth
              dir='ltr'
              type='email'
              label={t('membership.field.email')}
              helperText={isAdd && !staff ? t('membership.tree.emailHelp') : undefined}
              value={form.email || ''}
              onChange={set('email')}
            />
          </Grid>
          {staff && isAdd ? (
            <Grid item xs={12} sm={5}>
              <CustomTextField
                fullWidth
                type='number'
                label={t('membership.field.days')}
                helperText={t('membership.field.daysHelp')}
                value={form.days || ''}
                onChange={set('days')}
                inputProps={{ min: 1, max: 1825 }}
              />
            </Grid>
          ) : null}
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 6, pb: 6 }}>
        <Button variant='tonal' color='secondary' onClick={onClose} disabled={submitting}>
          {t('admin.common.cancel')}
        </Button>
        <Button
          variant='contained'
          onClick={submit}
          disabled={submitting || !form.name?.trim() || (isAdd && !form.relationship)}
        >
          {t(isAdd ? 'membership.tree.addSubmit' : 'admin.common.save')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default MemberDialog

// Move a member, with everything under it, under another card. A member picks a card of their own branch; staff
// can also pick a card of another main membership (search by name or membership ID) or make the member primary.

// ** React Imports
import { useEffect, useMemo, useState } from 'react'

// ** MUI Imports
import Alert from '@mui/material/Alert'
import Autocomplete from '@mui/material/Autocomplete'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import FormControlLabel from '@mui/material/FormControlLabel'
import Grid from '@mui/material/Grid'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import axios from 'axios'
import { useTranslation } from 'react-i18next'

// ** Custom Components
import CustomTextField from 'src/@core/components/mui/text-field'
import { localName, pickLang } from 'src/views/admin/billing/format'

const TransferDialog = ({ api, staff, tree, relationships, node, onClose, onMoved }) => {
  const { t, i18n } = useTranslation()
  const lang = pickLang(i18n)
  const [target, setTarget] = useState(null)
  const [primary, setPrimary] = useState(false)
  const [relationship, setRelationship] = useState('')
  const [input, setInput] = useState('')
  const [found, setFound] = useState([])
  const [errorCode, setErrorCode] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    setTarget(null)
    setPrimary(false)
    setRelationship(node?.relationship || '')
    setInput('')
    setErrorCode(null)
  }, [node])

  // The member and everything under it cannot be the new place.
  const own = useMemo(() => {
    if (!node) return []
    const branch = new Set([node.id])
    tree.nodes.forEach(item => {
      if (branch.has(item.parentId)) branch.add(item.id)
    })

    return tree.nodes.filter(item => !branch.has(item.id) && item.id !== node.parentId)
  }, [tree, node])

  // Staff search the other main memberships too.
  useEffect(() => {
    if (!staff || !node || input.trim().length < 2) return setFound([])
    const controller = new AbortController()
    const timeout = setTimeout(() => {
      axios
        .get('/api/admin/memberships', { signal: controller.signal, params: { search: input.trim(), perPage: 20 } })
        .then(({ data }) => setFound(data.data.filter(card => !tree.nodes.some(item => item.id === card.id))))
        .catch(() => {})
    }, 300)

    return () => {
      clearTimeout(timeout)
      controller.abort()
    }
  }, [staff, node, input, tree])

  const submit = () => {
    setSubmitting(true)
    setErrorCode(null)
    axios
      .post(`${api}/${node.id}/transfer`, {
        parentId: primary ? null : target?.id,
        relationship: primary ? null : relationship || null
      })
      .then(({ data }) => {
        onMoved(data.data)
        onClose()
      })
      .catch(err => setErrorCode(err.response?.data?.error?.code || 'network_error'))
      .finally(() => setSubmitting(false))
  }

  const label = option => `${localName(option.holder, 'name', lang)} · ${option.code}`

  return (
    <Dialog open={Boolean(node)} onClose={submitting ? undefined : onClose} maxWidth='sm' fullWidth>
      <DialogTitle>{t('membership.tree.transferTitle')}</DialogTitle>
      <DialogContent>
        {node ? (
          <Typography variant='body2' sx={{ color: 'text.secondary', mb: 4 }}>
            {t('membership.tree.transferHelp', { name: localName(node.holder, 'name', lang), code: node.code })}
          </Typography>
        ) : null}
        {errorCode ? (
          <Alert severity='error' sx={{ mb: 4 }}>
            {t(`errors.${errorCode}`)}
          </Alert>
        ) : null}
        <Grid container spacing={4}>
          {staff && node?.level === 'sub' ? (
            <Grid item xs={12}>
              <FormControlLabel
                control={<Checkbox checked={primary} onChange={e => setPrimary(e.target.checked)} />}
                label={t('membership.tree.makePrimary')}
              />
            </Grid>
          ) : null}
          {!primary ? (
            <>
              <Grid item xs={12}>
                <Autocomplete
                  value={target}
                  onChange={(e, value) => setTarget(value)}
                  onInputChange={(e, value) => setInput(value)}
                  options={[...own, ...found]}
                  groupBy={option =>
                    own.includes(option) ? t('membership.tree.inThisTree') : t('membership.tree.otherTrees')
                  }
                  isOptionEqualToValue={(option, selected) => option.id === selected.id}
                  getOptionLabel={label}
                  noOptionsText={t('membership.tree.noMatch')}
                  renderInput={params => (
                    <CustomTextField {...params} fullWidth label={t('membership.tree.field.newParent')} />
                  )}
                />
              </Grid>
              <Grid item xs={12}>
                <CustomTextField
                  select
                  fullWidth
                  label={t('membership.tree.field.relationship')}
                  value={relationship}
                  onChange={e => setRelationship(e.target.value)}
                >
                  {relationships.map(value => (
                    <MenuItem key={value} value={value}>
                      {t(`membership.tree.relationship.${value}`)}
                    </MenuItem>
                  ))}
                </CustomTextField>
              </Grid>
            </>
          ) : null}
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 6, pb: 6 }}>
        <Button variant='tonal' color='secondary' onClick={onClose} disabled={submitting}>
          {t('admin.common.cancel')}
        </Button>
        <Button variant='contained' onClick={submit} disabled={submitting || (!primary && !target)}>
          {t('membership.tree.transferSubmit')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default TransferDialog

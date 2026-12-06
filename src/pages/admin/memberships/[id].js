// One membership card: the card itself, who holds it, what it allows, the actions (renew, suspend, reactivate,
// revoke) and its history of use. The list: /admin/memberships.

// ** React Imports
import { useCallback, useContext, useEffect, useState } from 'react'

// ** Next Import
import Link from 'next/link'
import { useRouter } from 'next/router'

// ** MUI Imports
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CardHeader from '@mui/material/CardHeader'
import Chip from '@mui/material/Chip'
import HinnahLoader from 'src/@core/components/spinner/HinnahLoader'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Grid from '@mui/material/Grid'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import axios from 'axios'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'

// ** Custom Components
import CustomTextField from 'src/@core/components/mui/text-field'
import Icon from 'src/@core/components/icon'
import { AbilityContext } from 'src/layouts/components/acl/Can'
import useApiList from 'src/hooks/useApiList'
import DataTable from 'src/views/admin/billing/DataTable'
import { formatDate, localName, pickLang } from 'src/views/admin/billing/format'
import { formLanguage, inLanguage } from 'src/configs/community'
import MembershipCardVisual from 'src/views/admin/memberships/MembershipCardVisual'
import MembershipTree from 'src/views/admin/memberships/MembershipTree'
import ReasonDialog from 'src/views/admin/memberships/ReasonDialog'
import { formatDateTime, memberUrl } from 'src/views/admin/memberships/helpers'

const Line = ({ label, children }) => (
  <Box sx={{ display: 'flex', gap: 3, py: 1.5, borderBottom: theme => `1px solid ${theme.palette.divider}` }}>
    <Typography variant='body2' sx={{ color: 'text.secondary', width: 160, flexShrink: 0 }}>
      {label}
    </Typography>
    <Typography variant='body2' component='div' sx={{ flex: 1, overflowWrap: 'anywhere' }}>
      {children}
    </Typography>
  </Box>
)

// Corrects the holder's name and email. The type, the code and the account link do not change.
const HolderDialog = ({ card, open, onClose, onSaved }) => {
  const { t } = useTranslation()
  const nameField = inLanguage('holderName', formLanguage(card))
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [errorCode, setErrorCode] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (open && card) {
      setName(card.holder[nameField === 'holderNameEn' ? 'nameEn' : 'nameAr'] || '')
      setEmail(card.holder.email || '')
      setErrorCode(null)
    }
  }, [open, card, nameField])

  const submit = () => {
    setSubmitting(true)
    setErrorCode(null)
    axios
      .put(`/api/admin/memberships/${card.id}`, { [nameField]: name, holderEmail: email || null })
      .then(({ data }) => {
        onSaved(data.data)
        onClose()
      })
      .catch(err => setErrorCode(err.response?.data?.error?.code || 'network_error'))
      .finally(() => setSubmitting(false))
  }

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} maxWidth='xs' fullWidth>
      <DialogTitle>{t('membership.editHolder')}</DialogTitle>
      <DialogContent>
        {errorCode ? (
          <Alert severity='error' sx={{ mb: 4 }}>
            {t(`errors.${errorCode}`)}
          </Alert>
        ) : null}
        <Grid container spacing={4} sx={{ pt: 1 }}>
          <Grid item xs={12}>
            <CustomTextField
              fullWidth
              label={t('membership.field.holderName')}
              value={name}
              onChange={e => setName(e.target.value)}
            />
          </Grid>
          <Grid item xs={12}>
            <CustomTextField
              fullWidth
              dir='ltr'
              type='email'
              label={t('membership.field.email')}
              value={email}
              onChange={e => setEmail(e.target.value)}
            />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 6, pb: 6 }}>
        <Button variant='tonal' color='secondary' onClick={onClose} disabled={submitting}>
          {t('admin.common.cancel')}
        </Button>
        <Button variant='contained' onClick={submit} disabled={submitting || !name.trim()}>
          {t('admin.common.save')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

const History = ({ card }) => {
  const { t, i18n } = useTranslation()
  const lang = pickLang(i18n)
  const list = useApiList(`/api/admin/memberships/${card.id}/logs`)

  const columns = [
    {
      key: 'kind',
      label: t('membership.column.event'),
      render: row => (
        <Box>
          <Typography sx={{ fontWeight: 500 }}>{t(`membership.log.${row.kind}`)}</Typography>
          {row.meta?.result === 'rejected' ? (
            <Typography variant='caption' sx={{ color: 'error.main' }}>
              {t(`errors.${row.meta.reason}`)}
            </Typography>
          ) : row.meta?.reason ? (
            <Typography variant='caption' sx={{ color: 'text.secondary' }}>
              {row.meta.reason}
            </Typography>
          ) : null}
        </Box>
      )
    },
    {
      key: 'target',
      label: t('membership.column.target'),
      render: row => (row.targetTitle ? `${t(`membership.targets.${row.targetType}`)}: ${row.targetTitle}` : '-')
    },
    {
      key: 'actor',
      label: t('membership.column.by'),
      render: row => (row.actor ? localName(row.actor, 'name', lang) : '-')
    },
    { key: 'createdAt', label: t('membership.column.when'), render: row => formatDateTime(row.createdAt, lang) }
  ]

  return <DataTable columns={columns} list={list} emptyKey='membership.noHistory' />
}

const MembershipPage = () => {
  const { t, i18n } = useTranslation()
  const lang = pickLang(i18n)
  const router = useRouter()
  const ability = useContext(AbilityContext)
  const { id } = router.query
  const [card, setCard] = useState(null)
  const [failed, setFailed] = useState(false)
  const [action, setAction] = useState(null)
  const [editing, setEditing] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const load = useCallback(() => {
    if (!id) return
    axios
      .get(`/api/admin/memberships/${id}`)
      .then(({ data }) => setCard(data.data))
      .catch(() => setFailed(true))
  }, [id])

  useEffect(load, [load])

  const updated = next => {
    setCard(next)
    setReloadKey(key => key + 1)
  }

  if (failed) return <Alert severity='error'>{t('errors.not_found')}</Alert>
  if (!card) return <HinnahLoader size={44} />

  const canUpdate = ability?.can('update', 'cards')
  const isRevoked = card.status === 'revoked'

  return (
    <Grid container spacing={6}>
      <Grid item xs={12}>
        <Button
          component={Link}
          href='/admin/memberships/'
          size='small'
          startIcon={<Icon icon='tabler:arrow-back-up' />}
        >
          {t('membership.back')}
        </Button>
      </Grid>
      <Grid item xs={12} md={5}>
        <MembershipCardVisual card={card} />
        {canUpdate ? (
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mt: 4 }}>
            {!isRevoked ? (
              <Button variant='contained' startIcon={<Icon icon='tabler:refresh' />} onClick={() => setAction('renew')}>
                {t('membership.action.renew.open')}
              </Button>
            ) : null}
            {card.status === 'suspended' ? (
              <Button
                variant='tonal'
                color='success'
                startIcon={<Icon icon='tabler:player-play' />}
                onClick={() => setAction('reactivate')}
              >
                {t('membership.action.reactivate.open')}
              </Button>
            ) : null}
            {card.status === 'active' || card.status === 'expired' ? (
              <Button
                variant='tonal'
                color='warning'
                startIcon={<Icon icon='tabler:player-pause' />}
                onClick={() => setAction('suspend')}
              >
                {t('membership.action.suspend.open')}
              </Button>
            ) : null}
            {!isRevoked ? (
              <Button
                variant='tonal'
                color='error'
                startIcon={<Icon icon='tabler:ban' />}
                onClick={() => setAction('revoke')}
              >
                {t('membership.action.revoke.open')}
              </Button>
            ) : null}
          </Box>
        ) : null}
      </Grid>
      <Grid item xs={12} md={7}>
        <Card>
          <CardHeader
            title={t('membership.details')}
            action={
              canUpdate ? (
                <Button size='small' startIcon={<Icon icon='tabler:edit' />} onClick={() => setEditing(true)}>
                  {t('membership.editHolder')}
                </Button>
              ) : null
            }
          />
          <CardContent>
            <Line label={t('membership.field.holderName')}>{localName(card.holder, 'name', lang)}</Line>
            <Line label={t('membership.field.email')}>
              <span dir='ltr'>{card.holder.email || '-'}</span>
            </Line>
            <Line label={t('membership.field.type')}>{t(`membership.types.${card.type}`)}</Line>
            <Line label={t('membership.tree.field.level')}>
              {t(`membership.tree.level.${card.level}`)}
              {card.parent ? (
                <>
                  {' · '}
                  {t('membership.tree.under')}{' '}
                  <Link href={`/admin/memberships/${card.parent.id}/`}>{localName(card.parent, 'name', lang)}</Link>{' '}
                  <Box component='span' dir='ltr' sx={{ fontFamily: 'monospace' }}>
                    ({card.parent.code})
                  </Box>
                </>
              ) : null}
            </Line>
            {card.relationship ? (
              <Line label={t('membership.tree.field.relationship')}>
                {t(`membership.tree.relationship.${card.relationship}`)}
              </Line>
            ) : null}
            <Line label={t('membership.tree.field.membershipId')}>
              <Box component='span' dir='ltr' sx={{ fontFamily: 'monospace' }}>
                {card.code}
              </Box>{' '}
              <Button
                size='small'
                onClick={() =>
                  navigator.clipboard
                    ?.writeText(memberUrl(card.code))
                    .then(() => toast.success(t('membership.linkCopied')))
                    .catch(() => null)
                }
              >
                {t('membership.copyLink')}
              </Button>
            </Line>
            <Line label={t('membership.column.expiresAt')}>{formatDate(card.expiresAt, lang)}</Line>
            <Line label={t('membership.issuedAt')}>{formatDate(card.issuedAt, lang)}</Line>
            <Line label={t('membership.renewals')}>
              {card.renewals}
              {card.lastRenewedAt ? ` (${formatDate(card.lastRenewedAt, lang)})` : ''}
            </Line>
            <Line label={t('membership.column.uses')}>
              {t('membership.usesSummary', { visits: card.visits, interactions: card.interactions })}
            </Line>
            <Line label={t('membership.lastUsedAt')}>{formatDateTime(card.lastUsedAt, lang)}</Line>
            {card.suspendedReason ? <Line label={t('membership.field.reason')}>{card.suspendedReason}</Line> : null}
            <Line label={t('membership.capabilities')}>
              <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
                {card.capabilities.map(capability => (
                  <Chip key={capability} size='small' skin='light' label={t(`membership.capability.${capability}`)} />
                ))}
              </Box>
            </Line>
          </CardContent>
        </Card>
      </Grid>
      <Grid item xs={12}>
        <Card>
          <CardHeader
            title={t('membership.tree.title')}
            subheader={t('membership.tree.help')}
            action={<Chip size='small' label={t('membership.tree.multiLevel')} />}
          />
          <CardContent>
            <MembershipTree
              key={card.id}
              api='/api/admin/memberships'
              cardId={card.id}
              staff={{
                add: ability?.can('create', 'cards'),
                edit: canUpdate,
                transfer: canUpdate,
                open: true
              }}
              onChanged={() => {
                load()
                setReloadKey(key => key + 1)
              }}
            />
          </CardContent>
        </Card>
      </Grid>
      <Grid item xs={12}>
        <Card>
          <CardHeader title={t('membership.history')} subheader={t('membership.historyHelp')} />
          <CardContent>
            <History key={reloadKey} card={card} />
          </CardContent>
        </Card>
      </Grid>
      <ReasonDialog card={card} action={action} onClose={() => setAction(null)} onDone={updated} />
      <HolderDialog card={card} open={editing} onClose={() => setEditing(false)} onSaved={updated} />
    </Grid>
  )
}

MembershipPage.acl = { action: 'read', subject: 'cards' }

export default MembershipPage

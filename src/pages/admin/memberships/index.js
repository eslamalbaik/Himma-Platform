// Membership cards (بطاقات العضوية): visitor, creator and institution. Each kind has its own dashboard tab with its
// own figures and list; the overview shows the three side by side. One card: /admin/memberships/{id}.

// ** React Imports
import { useCallback, useContext, useEffect, useState } from 'react'

// ** Next Import
import { useRouter } from 'next/router'

// ** MUI Imports
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CardHeader from '@mui/material/CardHeader'
import Chip from '@mui/material/Chip'
import FormControlLabel from '@mui/material/FormControlLabel'
import Grid from '@mui/material/Grid'
import MenuItem from '@mui/material/MenuItem'
import Switch from '@mui/material/Switch'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import axios from 'axios'
import { useTranslation } from 'react-i18next'

// ** Custom Components
import CustomTextField from 'src/@core/components/mui/text-field'
import Icon from 'src/@core/components/icon'
import { AbilityContext } from 'src/layouts/components/acl/Can'
import useApiList from 'src/hooks/useApiList'
import DataTable from 'src/views/admin/billing/DataTable'
import { formatDate, localName, pickLang } from 'src/views/admin/billing/format'
import CheckInDialog from 'src/views/admin/memberships/CheckInDialog'
import IssueDialog from 'src/views/admin/memberships/IssueDialog'
import { STATUSES, STATUS_COLORS, TYPES, TYPE_COLORS, TYPE_ICONS } from 'src/views/admin/memberships/helpers'

const Figure = ({ label, value, color }) => (
  <Box
    sx={{
      p: 3,
      borderRadius: 1,
      border: theme => `1px solid ${theme.palette.divider}`,
      textAlign: 'center',
      height: '100%'
    }}
  >
    <Typography variant='h4' sx={{ color }}>
      {value}
    </Typography>
    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
      {label}
    </Typography>
  </Box>
)

// The figures of one card type.
const Figures = ({ stats, color }) => {
  const { t } = useTranslation()
  const items = [
    ['total', stats.total],
    ['active', stats.active],
    ['expiringSoon', stats.expiringSoon],
    ['expired', stats.expired],
    ['suspended', stats.suspended],
    ['visits30', stats.visits30],
    ['interactions30', stats.interactions30]
  ]

  return (
    <Grid container spacing={3}>
      {items.map(([key, value]) => (
        <Grid item xs={6} sm={3} md key={key}>
          <Figure label={t(`membership.stats.${key}`)} value={value ?? 0} color={color} />
        </Grid>
      ))}
    </Grid>
  )
}

// The membership tree across the three types: every member, primary members and sub-members.
const TreeFigures = ({ stats }) => {
  const { t } = useTranslation()
  const items = ['total', 'primary', 'sub', 'withSubMembers', 'deepest']

  return (
    <Grid container spacing={3}>
      {items.map(key => (
        <Grid item xs={6} sm={4} md key={key}>
          <Figure label={t(`membership.tree.stats.${key}`)} value={stats[key] ?? 0} color='primary.main' />
        </Grid>
      ))}
    </Grid>
  )
}

const MembershipsPage = () => {
  const { t, i18n } = useTranslation()
  const lang = pickLang(i18n)
  const router = useRouter()
  const ability = useContext(AbilityContext)
  const [tab, setTab] = useState('overview')
  const [stats, setStats] = useState(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [level, setLevel] = useState('')
  const [expiringSoon, setExpiringSoon] = useState(false)
  const [issuing, setIssuing] = useState(false)
  const [checkingIn, setCheckingIn] = useState(false)

  const type = TYPES.includes(tab) ? tab : ''
  const list = useApiList('/api/admin/memberships', {
    search,
    type,
    status,
    level,
    expiringSoon: expiringSoon ? 1 : ''
  })

  const loadStats = useCallback(() => {
    axios
      .get('/api/admin/memberships/stats')
      .then(({ data }) => setStats(data.data))
      .catch(() => setStats(null))
  }, [])

  useEffect(loadStats, [loadStats])

  const refresh = () => {
    loadStats()
    list.reload?.()
  }

  const columns = [
    {
      key: 'holder',
      label: t('membership.column.holder'),
      render: row => (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 3 }}>
          <Box
            sx={{
              width: 34,
              height: 34,
              borderRadius: 1.5,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              backgroundColor: TYPE_COLORS[row.type]
            }}
          >
            <Icon icon={TYPE_ICONS[row.type]} fontSize='1.1rem' />
          </Box>
          <Box>
            <Typography sx={{ fontWeight: 500 }}>{localName(row.holder, 'name', lang)}</Typography>
            <Typography variant='caption' sx={{ color: 'text.secondary' }} dir='ltr'>
              {row.code}
            </Typography>
          </Box>
        </Box>
      )
    },
    ...(type
      ? []
      : [{ key: 'type', label: t('membership.column.type'), render: row => t(`membership.types.${row.type}`) }]),
    {
      key: 'level',
      label: t('membership.tree.field.level'),
      render: row => (
        <Box>
          <Typography variant='body2'>{t(`membership.tree.level.${row.level}`)}</Typography>
          {row.parent ? (
            <Typography variant='caption' sx={{ color: 'text.secondary' }}>
              {t('membership.tree.under')} {localName(row.parent, 'name', lang)}
              {row.relationship ? ` · ${t(`membership.tree.relationship.${row.relationship}`)}` : ''}
            </Typography>
          ) : null}
        </Box>
      )
    },
    {
      key: 'status',
      label: t('membership.column.status'),
      render: row => (
        <Chip
          size='small'
          skin='light'
          color={STATUS_COLORS[row.status]}
          label={t(`membership.status.${row.status}`)}
        />
      )
    },
    { key: 'expiresAt', label: t('membership.column.expiresAt'), render: row => formatDate(row.expiresAt, lang) },
    {
      key: 'uses',
      label: t('membership.column.uses'),
      render: row => t('membership.usesSummary', { visits: row.visits, interactions: row.interactions })
    }
  ]

  return (
    <Grid container spacing={6}>
      <Grid item xs={12}>
        <Card>
          <CardHeader
            title={t('membership.title')}
            subheader={t('membership.subtitle')}
            action={
              <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                {ability?.can('update', 'cards') ? (
                  <Button variant='tonal' startIcon={<Icon icon='tabler:scan' />} onClick={() => setCheckingIn(true)}>
                    {t('membership.checkIn.open')}
                  </Button>
                ) : null}
                {ability?.can('create', 'cards') ? (
                  <Button variant='contained' startIcon={<Icon icon='tabler:plus' />} onClick={() => setIssuing(true)}>
                    {t('membership.issue.open')}
                  </Button>
                ) : null}
              </Box>
            }
          />
          <Tabs
            value={tab}
            onChange={(e, value) => setTab(value)}
            variant='scrollable'
            sx={{ px: 6, borderBottom: theme => `1px solid ${theme.palette.divider}` }}
          >
            <Tab value='overview' label={t('membership.tabs.overview')} />
            {TYPES.map(value => (
              <Tab key={value} value={value} label={t(`membership.tabs.${value}`)} />
            ))}
          </Tabs>
          <CardContent>
            {tab === 'overview' ? (
              <Grid container spacing={6}>
                <Grid item xs={12}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
                    <Icon icon='tabler:sitemap' fontSize='1.4rem' />
                    <Typography variant='h6'>{t('membership.tree.title')}</Typography>
                  </Box>
                  <Typography variant='body2' sx={{ color: 'text.secondary', mb: 3 }}>
                    {t('membership.tree.about')}
                  </Typography>
                  {stats?.tree ? <TreeFigures stats={stats.tree} /> : null}
                </Grid>
                {TYPES.map(value => (
                  <Grid item xs={12} key={value}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
                      <Icon icon={TYPE_ICONS[value]} color={TYPE_COLORS[value]} fontSize='1.4rem' />
                      <Typography variant='h6' sx={{ flex: 1 }}>
                        {t(`membership.types.${value}`)}
                      </Typography>
                      <Button size='small' onClick={() => setTab(value)}>
                        {t('membership.openDashboard')}
                      </Button>
                    </Box>
                    <Typography variant='body2' sx={{ color: 'text.secondary', mb: 3 }}>
                      {t(`membership.about.${value}`)}
                    </Typography>
                    {stats ? <Figures stats={stats[value]} color={TYPE_COLORS[value]} /> : null}
                  </Grid>
                ))}
              </Grid>
            ) : (
              <>
                <Typography sx={{ color: 'text.secondary', mb: 4 }}>{t(`membership.about.${tab}`)}</Typography>
                {stats ? (
                  <Box sx={{ mb: 6 }}>
                    <Figures stats={stats[tab]} color={TYPE_COLORS[tab]} />
                  </Box>
                ) : null}
                <Grid container spacing={4} sx={{ mb: 4, alignItems: 'center' }}>
                  <Grid item xs={12} sm={4}>
                    <CustomTextField
                      fullWidth
                      value={search}
                      placeholder={t('membership.search')}
                      onChange={e => setSearch(e.target.value)}
                    />
                  </Grid>
                  <Grid item xs={6} sm={2}>
                    <CustomTextField
                      select
                      fullWidth
                      value={level}
                      onChange={e => setLevel(e.target.value)}
                      SelectProps={{ displayEmpty: true }}
                    >
                      <MenuItem value=''>{t('membership.tree.allLevels')}</MenuItem>
                      <MenuItem value='primary'>{t('membership.tree.level.primary')}</MenuItem>
                      <MenuItem value='sub'>{t('membership.tree.level.sub')}</MenuItem>
                    </CustomTextField>
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <CustomTextField
                      select
                      fullWidth
                      value={status}
                      onChange={e => setStatus(e.target.value)}
                      SelectProps={{ displayEmpty: true }}
                    >
                      <MenuItem value=''>{t('membership.allStatuses')}</MenuItem>
                      {STATUSES.map(value => (
                        <MenuItem key={value} value={value}>
                          {t(`membership.status.${value}`)}
                        </MenuItem>
                      ))}
                    </CustomTextField>
                  </Grid>
                  <Grid item xs={12} sm={3}>
                    <FormControlLabel
                      control={<Switch checked={expiringSoon} onChange={e => setExpiringSoon(e.target.checked)} />}
                      label={t('membership.expiringSoonOnly')}
                    />
                  </Grid>
                </Grid>
                <DataTable
                  columns={columns}
                  list={list}
                  emptyKey='membership.empty'
                  onRowClick={row => router.push(`/admin/memberships/${row.id}/`)}
                />
              </>
            )}
          </CardContent>
        </Card>
      </Grid>
      <IssueDialog
        open={issuing}
        initialType={TYPES.includes(tab) ? tab : 'visitor'}
        onClose={() => setIssuing(false)}
        onIssued={card => {
          refresh()
          router.push(`/admin/memberships/${card.id}/`)
        }}
      />
      <CheckInDialog open={checkingIn} onClose={() => setCheckingIn(false)} onChecked={refresh} />
    </Grid>
  )
}

MembershipsPage.acl = { action: 'read', subject: 'cards' }

export default MembershipsPage

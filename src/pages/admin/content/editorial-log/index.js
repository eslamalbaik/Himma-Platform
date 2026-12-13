// ** React Imports
import { useState } from 'react'

// ** MUI Imports
import Card from '@mui/material/Card'
import CardHeader from '@mui/material/CardHeader'
import CardContent from '@mui/material/CardContent'
import Box from '@mui/material/Box'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Custom Components
import CustomTextField from 'src/@core/components/mui/text-field'
import useApiList from 'src/hooks/useApiList'
import DataTable from 'src/views/admin/billing/DataTable'
import { localName, pickLang } from 'src/views/admin/billing/format'
import { EditorialLogDetails, formatDateTime } from 'src/views/admin/content/EditorialLogRow'

// The actions an editor filters by (the audit rows of App\Http\Controllers\Api\Content\EditorialLogController).
const ACTIONS = [
  'article.created',
  'article.updated',
  'article.submitted',
  'article.compliance_checked',
  'article_review.assigned',
  'article_review.submitted',
  'article.approved',
  'article.revision_requested',
  'article.rejected',
  'article.published',
  'article.withdrawn',
  'article.restored',
  'article.translated',
  'article.deleted',
  'ai.used'
]

// The editorial log (editorial and media policy, 2026-12-13): every review, approval, edit and publication of this
// community's articles, read-only, from the audit log.
const EditorialLogPage = () => {
  const { t, i18n } = useTranslation()
  const lang = pickLang(i18n)
  const [filters, setFilters] = useState({ search: '', action: '', from: '', to: '' })
  const setFilter = (key, value) => setFilters(current => ({ ...current, [key]: value }))
  const list = useApiList('/api/admin/content/editorial-log', filters)

  const columns = [
    { key: 'time', label: t('editorialLog.column.time'), render: row => formatDateTime(row.createdAt, lang) },
    {
      key: 'action',
      label: t('editorialLog.column.action'),
      render: row => (
        <Typography variant='body2' sx={{ fontWeight: 500 }}>
          {t(`editorialLog.action.${row.action}`, { defaultValue: row.action })}
        </Typography>
      )
    },
    {
      key: 'actor',
      label: t('editorialLog.column.actor'),
      render: row =>
        row.actorNameAr || row.actorNameEn
          ? localName(row, 'actorName', lang)
          : row.actorEmail || t('editorialLog.system')
    },
    {
      key: 'article',
      label: t('editorialLog.column.article'),
      render: row => (
        <Typography variant='body2' dir='auto'>
          {row.title || row.articleId || '-'}
        </Typography>
      )
    },
    { key: 'details', label: t('editorialLog.column.details'), render: row => <EditorialLogDetails row={row} /> }
  ]

  return (
    <Card>
      <CardHeader title={t('editorialLog.title')} subheader={t('editorialLog.subtitle')} />
      <CardContent>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 4, mb: 4 }}>
          <CustomTextField
            sx={{ flex: '1 1 220px' }}
            placeholder={t('editorialLog.search')}
            value={filters.search}
            onChange={e => setFilter('search', e.target.value)}
          />
          <CustomTextField
            select
            sx={{ minWidth: 220 }}
            label={t('editorialLog.column.action')}
            value={filters.action}
            onChange={e => setFilter('action', e.target.value)}
          >
            <MenuItem value=''>{t('admin.common.all')}</MenuItem>
            {ACTIONS.map(action => (
              <MenuItem key={action} value={action}>
                {t(`editorialLog.action.${action}`)}
              </MenuItem>
            ))}
          </CustomTextField>
          <CustomTextField
            type='date'
            label={t('editorialLog.from')}
            value={filters.from}
            onChange={e => setFilter('from', e.target.value)}
            InputLabelProps={{ shrink: true }}
          />
          <CustomTextField
            type='date'
            label={t('editorialLog.to')}
            value={filters.to}
            onChange={e => setFilter('to', e.target.value)}
            InputLabelProps={{ shrink: true }}
          />
        </Box>
        <DataTable columns={columns} list={list} emptyKey='editorialLog.empty' />
      </CardContent>
    </Card>
  )
}

EditorialLogPage.acl = { action: 'read', subject: 'content' }

export default EditorialLogPage

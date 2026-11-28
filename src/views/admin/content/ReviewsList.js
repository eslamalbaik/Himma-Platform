// ** React Imports
import { useState } from 'react'

// ** Next Import
import { useRouter } from 'next/router'

// ** MUI Imports
import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CardHeader from '@mui/material/CardHeader'
import Chip from '@mui/material/Chip'
import Grid from '@mui/material/Grid'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Custom Components
import CustomTextField from 'src/@core/components/mui/text-field'
import useApiList from 'src/hooks/useApiList'
import DataTable from 'src/views/admin/billing/DataTable'
import { formatDate, localName, pickLang } from 'src/views/admin/billing/format'

// ** Views
import { DECISION_COLORS } from './ReviewForm'

// The review forms the signed-in user can open: all of them for an editor, only their own for a reviewer.
const ReviewsList = () => {
  const { t, i18n } = useTranslation()
  const lang = pickLang(i18n)
  const router = useRouter()
  const [filters, setFilters] = useState({ search: '', status: '' })
  const list = useApiList('/api/admin/content/reviews', filters)

  const columns = [
    {
      key: 'article',
      label: t('admin.content.column.article'),
      render: review => (
        <Box>
          <Typography sx={{ fontWeight: 500 }} dir='auto'>
            {review.articleTitle}
          </Typography>
          <Typography variant='body2' sx={{ color: 'text.secondary' }}>
            {review.authorName}
          </Typography>
        </Box>
      )
    },
    {
      key: 'reviewer',
      label: t('admin.review.reviewer.name'),
      render: review => localName(review, 'reviewerName', lang)
    },
    {
      key: 'status',
      label: t('admin.content.column.status'),
      render: review => (
        <Chip
          size='small'
          variant='tonal'
          color={review.status === 'submitted' ? 'success' : 'warning'}
          label={t(`admin.review.status.${review.status}`)}
        />
      )
    },
    {
      key: 'decision',
      label: t('admin.review.section.decision'),
      render: review =>
        review.decision ? (
          <Chip
            size='small'
            variant='tonal'
            color={DECISION_COLORS[review.decision]}
            label={t(`admin.review.decision.${review.decision}`)}
          />
        ) : (
          '-'
        )
    },
    {
      key: 'score',
      label: t('admin.review.list.score'),
      render: review => (review.score ? `${review.score} / 5` : '-')
    },
    {
      key: 'date',
      label: t('admin.review.reviewer.date'),
      render: review => formatDate(review.submittedAt || review.createdAt, lang)
    }
  ]

  return (
    <Grid container spacing={6}>
      <Grid item xs={12}>
        <Card>
          <CardHeader title={t('admin.review.list.title')} subheader={t('admin.review.list.subtitle')} />
          <CardContent>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 4, mb: 4 }}>
              <CustomTextField
                sx={{ flex: '1 1 220px' }}
                placeholder={t('admin.common.search')}
                value={filters.search}
                onChange={e => setFilters(current => ({ ...current, search: e.target.value }))}
              />
              <CustomTextField
                select
                sx={{ minWidth: 170 }}
                label={t('admin.content.filter.status')}
                value={filters.status}
                onChange={e => setFilters(current => ({ ...current, status: e.target.value }))}
              >
                <MenuItem value=''>{t('admin.common.all')}</MenuItem>
                {['open', 'submitted'].map(value => (
                  <MenuItem key={value} value={value}>
                    {t(`admin.review.status.${value}`)}
                  </MenuItem>
                ))}
              </CustomTextField>
            </Box>
            <DataTable
              columns={columns}
              list={list}
              emptyKey='admin.review.list.empty'
              onRowClick={review => router.push(`/admin/content/reviews/${review.id}/`)}
            />
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  )
}

export default ReviewsList

// The articles of the knowledge repository (`GET /api/public/repository`): smart search, specialty chips with
// their counts, advanced filters (language, type, badge, access, writer, dates, sources, reliability), sorting,
// numbered pages, and each article's summary, sources, date and reliability. `saved` lists the reader's saved ones.

// ** React Imports
import { useEffect, useState } from 'react'

// ** Next Import
import Link from 'next/link'

// ** MUI Imports
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Collapse from '@mui/material/Collapse'
import Grid from '@mui/material/Grid'
import MenuItem from '@mui/material/MenuItem'
import Skeleton from '@mui/material/Skeleton'
import Switch from '@mui/material/Switch'
import TextField from '@mui/material/TextField'
import Pagination from '@mui/material/Pagination'
import Typography from '@mui/material/Typography'
import InputAdornment from '@mui/material/InputAdornment'
import FormControlLabel from '@mui/material/FormControlLabel'

// ** Third Party Imports
import axios from 'axios'
import { useTranslation } from 'react-i18next'

// ** Components
import Icon from 'src/@core/components/icon'
import ReliabilityChip from 'src/views/site/repository/ReliabilityChip'
import SaveButton from 'src/views/site/repository/SaveButton'
import { EDITORIAL_BADGES, KINDS } from 'src/views/admin/content/ArticleFormDialog'

// ** Utils
import { formatDate, readingMinutes } from 'src/views/site/storyText'

const PER_PAGE = 12
const emptyFilters = {
  kind: '',
  badge: '',
  access: '',
  author: '',
  from: '',
  to: '',
  hasSources: false,
  reliable: false
}

const ArticleRepository = ({ language, onLanguage, saved = false }) => {
  const { t, i18n } = useTranslation()
  const lang = i18n.language

  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [sectionId, setSectionId] = useState('')
  const [filters, setFilters] = useState(emptyFilters)
  const [sort, setSort] = useState('')
  const [advanced, setAdvanced] = useState(false)
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [failed, setFailed] = useState(false)
  const [reload, setReload] = useState(0)

  // Waits for a pause in typing before searching.
  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 400)

    return () => clearTimeout(timer)
  }, [search])

  // A new search or filter starts again from the first page.
  useEffect(() => setPage(1), [q, sectionId, filters, sort, language, saved])

  useEffect(() => {
    let active = true
    setFailed(false)
    setResult(prev => (prev ? { ...prev, loading: true } : null))
    axios
      .get('/api/public/repository', {
        params: {
          q: q || undefined,
          language,
          sectionId: sectionId || undefined,
          kind: filters.kind || undefined,
          badge: filters.badge || undefined,
          access: filters.access || undefined,
          author: filters.author.trim() || undefined,
          from: filters.from || undefined,
          to: filters.to || undefined,
          hasSources: filters.hasSources ? 1 : undefined,
          reliability: filters.reliable ? 'high' : undefined,
          saved: saved ? 1 : undefined,
          sort: sort || undefined,
          page,
          perPage: PER_PAGE
        }
      })
      .then(({ data }) => active && setResult({ ...data, loading: false }))
      .catch(() => active && setFailed(true))

    return () => {
      active = false
    }
  }, [q, sectionId, filters, sort, language, saved, page, reload])

  const setFilter = key => e =>
    setFilters(prev => ({ ...prev, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  const markSaved = (id, isSaved) => {
    if (saved && !isSaved) {
      setReload(n => n + 1)

      return
    }
    setResult(prev => ({ ...prev, data: prev.data.map(item => (item.id === id ? { ...item, isSaved } : item)) }))
  }

  const filtersOn = Object.entries(filters).some(([key, value]) => value !== emptyFilters[key]) || sectionId
  const sections = result?.facets?.sections || []
  const name = (item, base) =>
    lang === 'en' ? item[`${base}En`] || item[`${base}Ar`] : item[`${base}Ar`] || item[`${base}En`]

  return (
    <Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3, alignItems: 'center', mb: 4 }}>
        <TextField
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={t('repository.search')}
          inputProps={{ 'aria-label': t('repository.search') }}
          sx={{ flex: '1 1 320px' }}
          InputProps={{
            startAdornment: (
              <InputAdornment position='start'>
                <Icon icon='tabler:search' />
              </InputAdornment>
            )
          }}
        />
        <TextField
          select
          size='small'
          label={t('repository.filter.language')}
          value={language}
          onChange={e => onLanguage(e.target.value)}
          sx={{ minWidth: 170 }}
        >
          <MenuItem value='ar'>{t('language.ar')}</MenuItem>
          <MenuItem value='en'>{t('language.en')}</MenuItem>
          <MenuItem value='all'>{t('repository.filter.languageAll')}</MenuItem>
        </TextField>
        <TextField
          select
          size='small'
          label={t('repository.sort.label')}
          value={sort || result?.meta?.sort || 'newest'}
          onChange={e => setSort(e.target.value)}
          sx={{ minWidth: 150 }}
        >
          {['relevance', 'newest', 'oldest', 'reliable'].map(value => (
            <MenuItem key={value} value={value} disabled={value === 'relevance' && !q}>
              {t(`repository.sort.${value}`)}
            </MenuItem>
          ))}
        </TextField>
        <Button
          variant={advanced ? 'contained' : 'outlined'}
          color='secondary'
          onClick={() => setAdvanced(open => !open)}
          startIcon={<Icon icon='tabler:adjustments-horizontal' />}
          aria-expanded={advanced}
          sx={{ borderRadius: 99 }}
        >
          {t('repository.advanced')}
        </Button>
      </Box>

      <Collapse in={advanced}>
        <Box sx={{ p: 4, mb: 4, border: 1, borderColor: 'divider', borderRadius: 1 }}>
          <Grid container spacing={3}>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                select
                fullWidth
                size='small'
                label={t('repository.filter.kind')}
                value={filters.kind}
                onChange={setFilter('kind')}
              >
                <MenuItem value=''>{t('repository.filter.any')}</MenuItem>
                {KINDS.map(value => (
                  <MenuItem key={value} value={value}>
                    {t(`admin.content.kind.${value}`)}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                select
                fullWidth
                size='small'
                label={t('repository.filter.badge')}
                value={filters.badge}
                onChange={setFilter('badge')}
              >
                <MenuItem value=''>{t('repository.filter.any')}</MenuItem>
                {EDITORIAL_BADGES.map(value => (
                  <MenuItem key={value} value={value}>
                    {t(`admin.content.badge.${value}`)}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                select
                fullWidth
                size='small'
                label={t('repository.filter.access')}
                value={filters.access}
                onChange={setFilter('access')}
              >
                <MenuItem value=''>{t('repository.filter.any')}</MenuItem>
                <MenuItem value='open'>{t('repository.filter.accessOpen')}</MenuItem>
                <MenuItem value='registered'>{t('repository.filter.accessRegistered')}</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                fullWidth
                size='small'
                label={t('repository.filter.author')}
                value={filters.author}
                onChange={setFilter('author')}
              />
            </Grid>
            <Grid item xs={6} md={3}>
              <TextField
                fullWidth
                size='small'
                type='date'
                label={t('repository.filter.from')}
                value={filters.from}
                onChange={setFilter('from')}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={6} md={3}>
              <TextField
                fullWidth
                size='small'
                type='date'
                label={t('repository.filter.to')}
                value={filters.to}
                onChange={setFilter('to')}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} md={6} sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
              <FormControlLabel
                control={<Switch checked={filters.hasSources} onChange={setFilter('hasSources')} />}
                label={t('repository.filter.hasSources')}
              />
              <FormControlLabel
                control={<Switch checked={filters.reliable} onChange={setFilter('reliable')} />}
                label={t('repository.filter.reliable')}
              />
            </Grid>
          </Grid>
        </Box>
      </Collapse>

      {/* The specialties (the magazine's sections), with how many articles each would show. */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2, mb: 5 }}>
        <Typography variant='body2' sx={{ color: 'text.secondary', marginInlineEnd: 1 }}>
          {t('repository.specialty')}
        </Typography>
        <Chip
          label={t('repository.allSpecialties')}
          color={sectionId ? 'default' : 'primary'}
          variant={sectionId ? 'outlined' : 'filled'}
          onClick={() => setSectionId('')}
        />
        {sections.map(section => (
          <Chip
            key={section.id}
            label={`${name(section, 'name')} (${section.count})`}
            color={sectionId === section.id ? 'primary' : 'default'}
            variant={sectionId === section.id ? 'filled' : 'outlined'}
            onClick={() => setSectionId(section.id)}
          />
        ))}
        {filtersOn ? (
          <Button
            size='small'
            onClick={() => {
              setFilters(emptyFilters)
              setSectionId('')
            }}
          >
            {t('repository.clear')}
          </Button>
        ) : null}
      </Box>

      {failed ? (
        <Alert
          severity='error'
          action={
            <Button color='inherit' size='small' onClick={() => setReload(n => n + 1)}>
              {t('site.retry')}
            </Button>
          }
        >
          {t('library.failed')}
        </Alert>
      ) : null}

      {result && !failed ? (
        <Typography variant='body2' sx={{ color: 'text.secondary', mb: 2 }}>
          {t('repository.results', { count: result.meta.total })}
        </Typography>
      ) : null}

      {!result && !failed
        ? [0, 1, 2].map(i => <Skeleton key={i} variant='rectangular' height={150} sx={{ mb: 3, borderRadius: 1 }} />)
        : null}

      <Box sx={{ opacity: result?.loading ? 0.5 : 1, transition: 'opacity .2s' }}>
        {result?.data.map(article => (
          <Box
            key={article.id}
            component='article'
            sx={{ py: 5, borderBottom: theme => `1px solid ${theme.palette.divider}` }}
          >
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2, mb: 2 }}>
              {name(article, 'sectionName') ? (
                <Typography variant='body2' sx={{ color: 'primary.main', fontWeight: 500 }}>
                  {name(article, 'sectionName')}
                </Typography>
              ) : null}
              {article.kind && article.kind !== 'article' ? (
                <Chip size='small' variant='outlined' label={t(`admin.content.kind.${article.kind}`)} />
              ) : null}
              {article.editorialBadge ? (
                <Chip
                  size='small'
                  variant='outlined'
                  color='info'
                  label={t(`admin.content.badge.${article.editorialBadge}`)}
                />
              ) : null}
              {language === 'all' ? <Chip size='small' label={t(`language.${article.language}`)} /> : null}
              {article.accessLevel === 'registered' ? (
                <Chip size='small' variant='outlined' label={t('repository.filter.accessRegistered')} />
              ) : null}
            </Box>
            <Typography
              component={Link}
              href={`/stories/${article.id}`}
              dir='auto'
              sx={{
                display: 'block',
                fontWeight: 700,
                fontSize: '1.25rem',
                color: 'text.primary',
                textDecoration: 'none',
                '&:hover': { color: 'primary.main' }
              }}
            >
              {article.title}
            </Typography>
            {article.excerpt ? (
              <Typography dir='auto' sx={{ color: 'text.secondary', mt: 1.5, lineHeight: 1.7 }}>
                {article.excerpt}
              </Typography>
            ) : null}
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 3, mt: 3 }}>
              <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                {article.authorName} · {formatDate(article.publishedAt, lang)} ·{' '}
                {t('site.story.minutes', { count: readingMinutes(article.wordCount) })}
              </Typography>
              {article.sourcesCount ? (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: 'text.secondary' }}>
                  <Icon icon='tabler:books' fontSize={16} />
                  <Typography variant='body2'>{t('repository.sources', { count: article.sourcesCount })}</Typography>
                </Box>
              ) : null}
              <ReliabilityChip reliability={article.reliability} />
              <Box sx={{ marginInlineStart: 'auto' }}>
                <SaveButton
                  articleId={article.id}
                  saved={article.isSaved}
                  onChange={value => markSaved(article.id, value)}
                />
              </Box>
            </Box>
          </Box>
        ))}
      </Box>

      {result && !failed && !result.data.length ? (
        <Typography sx={{ color: 'text.secondary', py: 12, textAlign: 'center' }}>
          {t(saved ? 'repository.savedEmpty' : 'repository.empty')}
        </Typography>
      ) : null}

      {result && result.meta.lastPage > 1 ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', pt: 8 }}>
          <Pagination
            count={result.meta.lastPage}
            page={result.meta.currentPage}
            onChange={(e, value) => {
              setPage(value)
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            color='primary'
            shape='rounded'
          />
        </Box>
      ) : null}
    </Box>
  )
}

export default ArticleRepository

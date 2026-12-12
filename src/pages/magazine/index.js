// The magazine (`/magazine`): a shelf of issue covers, each opening the issue as a page-turning book, and the
// Stories tab (`/magazine?tab=stories`): the literary stories (articles of kind `story`) of the community, and a
// tab for each suggested classification: research, reports, studies and analysis (`?tab=research|reports|studies|
// analysis`, the articles of that kind).

// ** React Imports
import { useEffect, useState } from 'react'

// ** Next Import
import Link from 'next/link'
import { useRouter } from 'next/router'

// ** MUI Imports
import Box from '@mui/material/Box'
import Alert from '@mui/material/Alert'
import Skeleton from '@mui/material/Skeleton'
import Typography from '@mui/material/Typography'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'

// ** Third Party Imports
import axios from 'axios'
import { useTranslation } from 'react-i18next'

// ** Components
import SiteShell from 'src/views/site/SiteShell'
import StoryList from 'src/views/site/StoryList'

// ** Utils
import { formatDate } from 'src/views/site/storyText'
import { MAROON, GOLD, CHARCOAL, WHITE, RULE, displayFont, labelFont } from 'src/views/site/magazine/design'

// The tabs beside the issues: the address's `tab` and the article kind it lists. Texts: magazine.tabs.<tab>,
// magazine.<tab>.intro and magazine.<tab>.empty.
const KIND_TABS = { stories: 'story', research: 'research', reports: 'report', studies: 'study', analysis: 'analysis' }

const IssueCard = ({ issue, lang, t }) => {
  const title = lang === 'en' ? issue.titleEn : issue.titleAr
  const theme = lang === 'en' ? issue.themeEn : issue.themeAr

  return (
    <Box
      component={Link}
      href={`/magazine/${issue.number}`}
      sx={{
        display: 'block',
        textDecoration: 'none',
        color: 'inherit',
        '&:hover .cover': { transform: 'translateY(-6px) rotate(-.6deg)', boxShadow: '0 26px 46px rgba(0,0,0,.34)' }
      }}
    >
      {/* A small copy of the issue's cover (design.js): the logo and issue line, the picture, the maroon headline. */}
      <Box
        className='cover'
        sx={{
          position: 'relative',
          aspectRatio: '560 / 784',
          overflow: 'hidden',
          borderRadius: '2px 6px 6px 2px',
          bgcolor: WHITE,
          border: `1px solid ${RULE}`,
          boxShadow: '0 14px 30px rgba(0,0,0,.18)',
          transition: 'transform .25s ease, box-shadow .25s ease',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        <Box sx={{ textAlign: 'center', pt: '6%', px: '7%' }}>
          <Box component='img' src='/images/logos/hinnah-logo.png' alt='' sx={{ height: { xs: 34, md: 44 } }} />
          <Box
            sx={{
              mt: 1,
              display: 'flex',
              alignItems: 'center',
              gap: 1.5,
              fontFamily: labelFont(lang),
              fontSize: { xs: '0.62rem', md: '0.7rem' },
              color: CHARCOAL
            }}
          >
            <Box sx={{ flex: 1, height: '1px', bgcolor: GOLD }} />
            <Box component='span' sx={{ color: MAROON, fontWeight: 700 }}>
              {t('magazine.issue', { number: issue.number })}
            </Box>
            <Box sx={{ flex: 1, height: '1px', bgcolor: GOLD }} />
          </Box>
        </Box>
        <Box sx={{ position: 'relative', flex: 1, mt: '5%', bgcolor: '#2a1520' }}>
          {issue.coverUrl ? (
            <Box
              component='img'
              src={issue.coverUrl}
              alt=''
              sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : null}
        </Box>
        <Box sx={{ px: '7%', py: '7%', textAlign: 'center' }}>
          <Typography
            sx={{
              fontFamily: displayFont(lang),
              fontWeight: 700,
              fontSize: { xs: '1rem', md: '1.2rem' },
              lineHeight: 1.3,
              color: MAROON,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden'
            }}
          >
            {theme || title}
          </Typography>
        </Box>
        <Box
          sx={{
            position: 'absolute',
            insetBlock: 0,
            insetInlineStart: 0,
            width: 10,
            background: 'linear-gradient(90deg, rgba(0,0,0,.18), rgba(0,0,0,0))'
          }}
        />
      </Box>
      <Typography sx={{ fontWeight: 600, mt: 3 }}>
        {t('magazine.issue', { number: issue.number })} · {title}
      </Typography>
      <Typography variant='body2' sx={{ color: 'text.secondary' }}>
        {formatDate(issue.publishedAt, lang)} · {t('magazine.count', { count: issue.articlesCount ?? 0 })}
      </Typography>
      <Typography variant='body2' sx={{ color: 'text.secondary' }}>
        {t('magazine.figures.short', {
          views: (issue.views ?? 0).toLocaleString(),
          comments: (issue.commentsCount ?? 0).toLocaleString()
        })}
      </Typography>
    </Box>
  )
}

const MagazinePage = () => {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const [issues, setIssues] = useState(null)
  const [failed, setFailed] = useState(false)
  const router = useRouter()
  const tab = KIND_TABS[router.query.tab] ? router.query.tab : 'issues'

  const setTab = value =>
    router.replace({ pathname: '/magazine', query: value === 'issues' ? {} : { tab: value } }, undefined, {
      shallow: true
    })

  useEffect(() => {
    axios
      .get('/api/public/issues')
      .then(({ data }) => setIssues(data.data))
      .catch(() => setFailed(true))
  }, [])

  return (
    <SiteShell title={t('magazine.title')} description={t('magazine.intro')}>
      <Box sx={{ maxWidth: 1080, mx: 'auto', width: '100%', px: { xs: 4, sm: 6 }, py: { xs: 8, md: 12 } }}>
        <Typography
          component='h1'
          sx={{
            fontFamily: displayFont(lang),
            fontSize: { xs: '2.2rem', md: '3.1rem' },
            fontWeight: 700,
            color: MAROON
          }}
        >
          {t('magazine.title')}
        </Typography>
        <Typography sx={{ color: 'text.secondary', mt: 2, mb: 6, maxWidth: 620 }}>{t('magazine.intro')}</Typography>
        <Tabs
          value={tab}
          onChange={(_, value) => setTab(value)}
          variant='scrollable'
          scrollButtons='auto'
          allowScrollButtonsMobile
          sx={{ mb: { xs: 8, md: 10 }, borderBottom: theme => `1px solid ${theme.palette.divider}` }}
        >
          <Tab value='issues' label={t('magazine.tabs.issues')} />
          {Object.keys(KIND_TABS).map(key => (
            <Tab key={key} value={key} label={t(`magazine.tabs.${key}`)} />
          ))}
        </Tabs>
        {KIND_TABS[tab] ? (
          <Box sx={{ maxWidth: 728 }}>
            <Typography sx={{ color: 'text.secondary', mb: 4 }}>{t(`magazine.${tab}.intro`)}</Typography>
            <StoryList key={tab} params={{ kind: KIND_TABS[tab] }} emptyKey={`magazine.${tab}.empty`} />
          </Box>
        ) : null}
        {tab === 'issues' && failed ? <Alert severity='error'>{t('magazine.failed')}</Alert> : null}
        {tab === 'issues' && !issues && !failed ? (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 6 }}>
            {[0, 1, 2, 3].map(i => (
              <Skeleton key={i} variant='rectangular' sx={{ aspectRatio: '560 / 784', height: 'auto' }} />
            ))}
          </Box>
        ) : null}
        {tab === 'issues' && issues && !issues.length ? (
          <Typography sx={{ color: 'text.secondary' }}>{t('magazine.empty')}</Typography>
        ) : null}
        {tab === 'issues' && issues?.length ? (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, 1fr)', md: 'repeat(4, 1fr)' },
              gap: { xs: 5, md: 8 }
            }}
          >
            {issues.map(issue => (
              <IssueCard key={issue.number} issue={issue} lang={lang} t={t} />
            ))}
          </Box>
        ) : null}
      </Box>
    </SiteShell>
  )
}

MagazinePage.getLayout = page => page
MagazinePage.authGuard = false

export default MagazinePage

// Reading one published story (`GET /api/public/articles/{id}`) after the magazine's design system
// (src/views/site/magazine/design.js), in the story's own language and direction: on a wide screen eight columns
// of text and a four-column margin for the writer and a pull quote, on a phone one clean column. A thin maroon
// bar shows how much has been read; the reading tools change the text size and day or night mode; a closing
// card presents the writer and the issue's next article. Then more stories.

// ** React Imports
import { useEffect, useMemo, useRef, useState } from 'react'

// ** Next Import
import Link from 'next/link'
import { useRouter } from 'next/router'

// ** MUI Imports
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import Avatar from '@mui/material/Avatar'
import Button from '@mui/material/Button'
import Divider from '@mui/material/Divider'
import Skeleton from '@mui/material/Skeleton'
import Tooltip from '@mui/material/Tooltip'
import IconButton from '@mui/material/IconButton'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import axios from 'axios'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'

// ** Components
import Icon from 'src/@core/components/icon'
import SiteShell from 'src/views/site/SiteShell'
import StoryBody from 'src/views/site/StoryBody'
import StoryListItem from 'src/views/site/StoryListItem'
import { pillSx } from 'src/views/site/SiteHeader'
import FollowButton from 'src/views/site/FollowButton'
import VerifiedBadge from 'src/views/site/VerifiedBadge'
import SourcesList from 'src/views/site/sources/SourcesList'
import ReliabilityChip from 'src/views/site/repository/ReliabilityChip'
import SaveButton from 'src/views/site/repository/SaveButton'
import ReviewedBadge from 'src/views/site/ReviewedBadge'
import ArticleDisclosure from 'src/views/site/disclosure/ArticleDisclosure'
import ArticleCredits, { SponsoredLabel } from 'src/views/site/disclosure/ArticleCredits'
import ReadingProgress from 'src/views/site/magazine/ReadingProgress'
import ReaderTools, { useReaderScale } from 'src/views/site/magazine/ReaderTools'
import ClosingCard from 'src/views/site/magazine/ClosingCard'

// ** Utils
import { formatDate, initialOf, readingMinutes, serifFont, storyDir, toBlocks } from 'src/views/site/storyText'
import { GOLD, MAROON, bodyFont, displayFont, maroonInk } from 'src/views/site/magazine/design'

// The margin beside the text on a wide screen: the writer, then the text's first quote as a pull quote.
const StoryMargin = ({ story }) => {
  const quote = useMemo(() => toBlocks(story.body).find(block => block.type === 'quote'), [story.body])

  return (
    <Box sx={{ display: { xs: 'none', lg: 'block' }, gridColumn: 'span 4', pt: 2 }}>
      <Box sx={{ position: 'sticky', top: 96 }}>
        <Box sx={{ borderTop: `3px solid ${MAROON}`, pt: 5 }}>
          <Avatar src={story.authorAvatarUrl || undefined} sx={{ width: 56, height: 56, bgcolor: MAROON }}>
            {initialOf(story.authorName)}
          </Avatar>
          <Typography
            sx={{
              fontFamily: displayFont(story.language),
              fontWeight: 700,
              fontSize: '1.2rem',
              color: maroonInk,
              mt: 3
            }}
          >
            {story.authorName}
            <VerifiedBadge verified={story.authorVerified} />
          </Typography>
          {story.authorBio ? (
            <Typography
              variant='body2'
              sx={{
                color: 'text.secondary',
                mt: 1,
                lineHeight: 1.8,
                display: '-webkit-box',
                WebkitLineClamp: 4,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden'
              }}
            >
              {story.authorBio}
            </Typography>
          ) : null}
        </Box>
        {quote ? (
          <Box
            sx={{
              mt: 8,
              p: 5,
              border: `2px solid ${GOLD}`,
              fontFamily: displayFont(story.language),
              fontStyle: story.language === 'en' ? 'italic' : 'normal',
              fontSize: '1.2rem',
              lineHeight: 1.7,
              color: maroonInk,
              display: '-webkit-box',
              WebkitLineClamp: 8,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden'
            }}
          >
            <Box
              component='span'
              sx={{ fontFamily: displayFont('en'), color: GOLD, fontSize: '2.4rem', lineHeight: 0 }}
            >
              “{' '}
            </Box>
            {quote.text.replace(/\*\*?|\[([^\]]*)\]\([^)]*\)/g, '$1')}
          </Box>
        ) : null}
      </Box>
    </Box>
  )
}

const StoryPage = () => {
  const { t, i18n } = useTranslation()
  const router = useRouter()
  const { id } = router.query
  const lang = i18n.language

  const [story, setStory] = useState(null)
  const [status, setStatus] = useState('loading') // loading | ready | missing | failed
  const [more, setMore] = useState([])
  const [following, setFollowing] = useState(false)
  const [gate, setGate] = useState(null) // the 403 answer of a followers-only or organization-only story
  const [scale, changeScale] = useReaderScale()
  const articleRef = useRef(null)

  useEffect(() => {
    if (!id) return
    setStatus('loading')
    axios
      .get(`/api/public/articles/${id}`)
      .then(({ data }) => {
        setStory(data.data)
        setStatus('ready')
        if (data.data.authorHandle) {
          axios
            .get(`/api/public/people/${data.data.authorHandle}`)
            .then(({ data: person }) => setFollowing(person.data.isFollowing))
            .catch(() => setFollowing(false))
        }
      })
      .catch(err => {
        const code = err.response?.data?.error?.code
        if (err.response?.status === 403 && ['followers_only', 'members_only', 'login_required'].includes(code)) {
          setGate({ code, target: err.response.data.target })
          setStatus('gated')
        } else {
          setStatus(err.response?.status === 404 ? 'missing' : 'failed')
        }
      })

    axios
      .get('/api/public/articles', { params: { perPage: 4 } })
      .then(({ data }) => setMore(data.data.filter(item => item.id !== id).slice(0, 3)))
      .catch(() => setMore([]))
  }, [id])

  const copyLink = () => {
    navigator.clipboard
      ?.writeText(window.location.href)
      .then(() => toast.success(t('site.story.linkCopied')))
      .catch(() => null)
  }

  if (status === 'gated') {
    return (
      <SiteShell title={t(`community.gate.${gate.code}.title`)}>
        <Box sx={{ maxWidth: 680, mx: 'auto', px: 4, py: 24, textAlign: 'center' }}>
          <Typography sx={{ fontFamily: serifFont(lang), fontSize: '2rem', fontWeight: 600, mb: 3 }}>
            {t(`community.gate.${gate.code}.title`)}
          </Typography>
          <Typography sx={{ color: 'text.secondary', mb: 6 }}>{t(`community.gate.${gate.code}.text`)}</Typography>
          {gate.target ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', gap: 3 }}>
              <FollowButton
                type={gate.target.type}
                id={gate.target.key}
                following={false}
                onChange={() => window.location.reload()}
              />
              <Button
                component={Link}
                href={gate.target.type === 'organization' ? `/org/${gate.target.key}` : `/u/${gate.target.key}`}
                variant='outlined'
                color='secondary'
                sx={{ borderRadius: 99 }}
              >
                {t('community.gate.seeProfile')}
              </Button>
            </Box>
          ) : gate.code === 'login_required' ? (
            <Button
              component={Link}
              href={`/login?returnUrl=${encodeURIComponent(router.asPath)}`}
              variant='contained'
              sx={pillSx}
            >
              {t('site.signIn')}
            </Button>
          ) : (
            <Button component={Link} href='/' variant='contained' sx={pillSx}>
              {t('site.backHome')}
            </Button>
          )}
        </Box>
      </SiteShell>
    )
  }

  if (status === 'missing' || status === 'failed') {
    return (
      <SiteShell title={t('site.story.notFound')}>
        <Box sx={{ maxWidth: 680, mx: 'auto', px: 4, py: 24, textAlign: 'center' }}>
          <Typography sx={{ fontFamily: serifFont(lang), fontSize: '2rem', fontWeight: 600, mb: 3 }}>
            {t(status === 'missing' ? 'site.story.notFound' : 'site.feed.failed')}
          </Typography>
          <Button component={Link} href='/' variant='contained' sx={pillSx}>
            {t('site.backHome')}
          </Button>
        </Box>
      </SiteShell>
    )
  }

  const org = story && (lang === 'en' ? story.tenantNameEn : story.tenantNameAr)
  const section = story && (lang === 'en' ? story.sectionNameEn : story.sectionNameAr)

  return (
    <SiteShell title={story?.title} description={story?.summary}>
      {status === 'ready' ? <ReadingProgress target={articleRef} label={t('site.story.reader.progress')} /> : null}
      <Box
        component='article'
        ref={articleRef}
        sx={{ maxWidth: { xs: 728, lg: 1140 }, mx: 'auto', px: { xs: 4, sm: 6 }, pt: { xs: 8, md: 14 }, pb: 16 }}
      >
        {status === 'loading' ? (
          <>
            <Skeleton height={64} />
            <Skeleton height={64} width='70%' />
            <Skeleton sx={{ mt: 6 }} />
            <Skeleton />
            <Skeleton width='80%' />
          </>
        ) : (
          <Box
            dir={storyDir(story.language)}
            sx={{
              textAlign: 'start',
              display: { lg: 'grid' },
              gridTemplateColumns: { lg: 'repeat(12, minmax(0, 1fr))' },
              columnGap: { lg: 8 }
            }}
          >
            <Box sx={{ gridColumn: { lg: 'span 8' }, minWidth: 0 }}>
              {section ? (
                <Typography variant='body2' sx={{ color: GOLD, fontWeight: 600, letterSpacing: 1, mb: 3 }}>
                  {section}
                </Typography>
              ) : null}
              {/* The publication data: editorial review, content type, nature of the text, editorial badge,
                institutional classification, access level. */}
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 4 }}>
                <SponsoredLabel article={story} />
                <ReviewedBadge reviewed={story.editoriallyReviewed} />
                {/* The same article in the other community's language, when its translation is published. */}
                {story.translation ? (
                  <Chip
                    size='small'
                    color='primary'
                    clickable
                    component={Link}
                    href={`/stories/${story.translation.id}`}
                    locale={story.translation.language}
                    icon={<Icon icon='tabler:language' />}
                    label={t(`site.story.readIn.${story.translation.language}`)}
                    sx={{ borderRadius: 99 }}
                  />
                ) : null}
                {story.kind && story.kind !== 'article' ? (
                  <Chip
                    size='small'
                    color='primary'
                    variant='outlined'
                    label={t(`admin.content.kind.${story.kind}`)}
                    sx={{ borderRadius: 99 }}
                  />
                ) : null}
                {story.nature && !(story.nature === 'analysis' && story.kind === 'analysis') ? (
                  <Chip
                    size='small'
                    color={story.nature === 'opinion' ? 'warning' : 'secondary'}
                    variant='outlined'
                    label={t(`admin.content.nature.${story.nature}`)}
                    sx={{ borderRadius: 99 }}
                  />
                ) : null}
                {story.editorialBadge ? (
                  <Chip
                    size='small'
                    color='info'
                    variant='outlined'
                    label={t(`admin.content.badge.${story.editorialBadge}`)}
                    sx={{ borderRadius: 99 }}
                  />
                ) : null}
                {story.classification && story.classification !== 'public' ? (
                  <Chip
                    size='small'
                    variant='outlined'
                    label={t(`admin.content.classification.${story.classification}`)}
                    sx={{ borderRadius: 99 }}
                  />
                ) : null}
                {story.accessLevel && story.accessLevel !== 'open' ? (
                  <Chip
                    size='small'
                    variant='outlined'
                    label={t(`community.audience.${story.accessLevel}`)}
                    sx={{ borderRadius: 99 }}
                  />
                ) : null}
              </Box>
              <Typography
                component='h1'
                sx={{
                  fontFamily: displayFont(story.language),
                  fontWeight: 700,
                  color: maroonInk,
                  fontSize: { xs: '2.1rem', md: '2.9rem' },
                  lineHeight: 1.3,
                  mb: 3
                }}
              >
                {story.title}
              </Typography>
              {/* The standfirst: the summary in a lighter weight, introducing the article. */}
              {story.summary ? (
                <Typography
                  sx={{
                    fontFamily: bodyFont(story.language),
                    fontWeight: 400,
                    fontSize: { xs: '1.15rem', md: '1.35rem' },
                    color: 'text.secondary',
                    lineHeight: 1.7
                  }}
                >
                  {story.summary}
                </Typography>
              ) : null}

              {story.issueNumber ? (
                <Box sx={{ mt: 4 }}>
                  <Chip
                    component={Link}
                    href={`/magazine/${story.issueNumber}`}
                    clickable
                    size='small'
                    variant='outlined'
                    label={t('magazine.inIssue', { number: story.issueNumber })}
                  />
                </Box>
              ) : null}
              {story.coverUrl ? (
                <Box
                  component='img'
                  src={story.coverUrl}
                  alt=''
                  sx={{ display: 'block', width: '100%', maxHeight: 460, objectFit: 'cover', borderRadius: 1, mt: 6 }}
                />
              ) : null}

              <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, mt: 8, mb: 6 }}>
                <Avatar
                  src={story.authorAvatarUrl || undefined}
                  sx={{ width: 44, height: 44, bgcolor: 'primary.main' }}
                >
                  {initialOf(story.authorName)}
                </Avatar>
                <Box>
                  <Typography sx={{ fontWeight: 500 }}>
                    {story.authorHandle ? (
                      <Box
                        component={Link}
                        href={`/u/${story.authorHandle}`}
                        sx={{ color: 'inherit', textDecoration: 'none' }}
                      >
                        {story.authorName}
                      </Box>
                    ) : (
                      story.authorName
                    )}
                    <VerifiedBadge verified={story.authorVerified} />
                    {org ? (
                      <Box component='span' sx={{ color: 'text.secondary', fontWeight: 400 }}>
                        {' '}
                        {t('site.story.in')}{' '}
                        {story.tenantSlug ? (
                          <Box
                            component={Link}
                            href={`/org/${story.tenantSlug}`}
                            sx={{ color: 'inherit', textDecoration: 'none' }}
                          >
                            {org}
                          </Box>
                        ) : (
                          org
                        )}
                        <VerifiedBadge verified={story.tenantVerified} kind='organization' />
                      </Box>
                    ) : null}
                  </Typography>
                  <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    {t('site.story.minutes', { count: readingMinutes(story.wordCount) })} ·{' '}
                    {formatDate(story.publishedAt, lang)}
                    {story.revisedAt
                      ? ` · ${t('site.story.updatedAt', { date: formatDate(story.revisedAt, lang) })}`
                      : ''}
                  </Typography>
                </Box>
                {story.authorHandle ? (
                  <Box sx={{ marginInlineStart: 'auto' }}>
                    <FollowButton
                      size='small'
                      type='person'
                      id={story.authorHandle}
                      following={Boolean(following)}
                      onChange={result => setFollowing(result.isFollowing)}
                    />
                  </Box>
                ) : null}
              </Box>

              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 2,
                  justifyContent: 'flex-end',
                  py: 1,
                  borderTop: theme => `1px solid ${theme.palette.divider}`,
                  borderBottom: theme => `1px solid ${theme.palette.divider}`
                }}
              >
                <Box sx={{ marginInlineEnd: 'auto' }}>
                  <ReliabilityChip reliability={story.reliability} />
                </Box>
                <ReaderTools scale={scale} onScale={changeScale} />
                <SaveButton
                  articleId={story.id}
                  saved={story.isSaved}
                  onChange={isSaved => setStory(prev => ({ ...prev, isSaved }))}
                />
                <Tooltip title={t('site.story.copyLink')}>
                  <IconButton onClick={copyLink} aria-label={t('site.story.copyLink')}>
                    <Icon icon='tabler:link' />
                  </IconButton>
                </Tooltip>
              </Box>

              <StoryBody body={story.body} language={story.language} scale={scale} />

              <SourcesList sources={story.sources} />

              <ArticleCredits credits={story.credits} />

              <ArticleDisclosure
                aiUse={story.aiUse}
                aiHumanReviewed={story.aiHumanReviewed}
                corrections={story.corrections}
              />

              {story.tags?.length ? (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mt: 12 }}>
                  {story.tags.map(tag => (
                    <Chip
                      key={tag.id}
                      label={lang === 'en' ? tag.nameEn : tag.nameAr}
                      sx={{ borderRadius: 99, backgroundColor: 'action.hover' }}
                    />
                  ))}
                </Box>
              ) : null}

              <ClosingCard
                story={story}
                following={Boolean(following)}
                onFollow={result => setFollowing(result.isFollowing)}
              />
            </Box>
            <StoryMargin story={story} />
          </Box>
        )}
      </Box>

      {more.length ? (
        <Box sx={{ backgroundColor: 'action.hover' }}>
          <Box sx={{ maxWidth: 728, mx: 'auto', px: { xs: 4, sm: 6 }, py: 12 }}>
            <Typography sx={{ fontWeight: 600, fontSize: '1.1rem' }}>{t('site.story.more')}</Typography>
            <Divider sx={{ mt: 3 }} />
            {more.map(item => (
              <StoryListItem key={item.id} story={item} />
            ))}
            <Button component={Link} href='/' variant='outlined' color='secondary' sx={{ mt: 8, borderRadius: 99 }}>
              {t('site.story.seeAll')}
            </Button>
          </Box>
        </Box>
      ) : null}
    </SiteShell>
  )
}

StoryPage.getLayout = page => page
StoryPage.authGuard = false

export default StoryPage

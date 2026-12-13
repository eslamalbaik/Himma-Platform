// A member writes a story (`/write`) or edits one of theirs (`/write/{id}`), Medium-style: a quiet page with
// a big title, an optional summary and the text. Saving keeps a draft (`/api/me/stories`); "Send for
// review" passes it to the editors, who approve and publish it from the dashboard.

// ** React Imports
import { useEffect, useRef, useState } from 'react'

// ** Next Import
import Link from 'next/link'
import { useRouter } from 'next/router'

// ** MUI Imports
import Box from '@mui/material/Box'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'
import InputBase from '@mui/material/InputBase'
import Skeleton from '@mui/material/Skeleton'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import axios from 'axios'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'

// ** Components
import SiteShell from 'src/views/site/SiteShell'
import SiteHeader, { pillSx } from 'src/views/site/SiteHeader'
import StoryEditor from 'src/views/site/StoryEditor'
import AiAssistantDialog from 'src/views/ai/AiAssistantDialog'
import SourcesEditor, { cleanSources } from 'src/views/site/sources/SourcesEditor'
import AiUseEditor, { NATURES } from 'src/views/site/disclosure/AiUseEditor'
import MediaPolicyEditor, {
  cleanMediaPolicy,
  emptyMediaPolicy,
  mediaPolicyOf
} from 'src/views/site/disclosure/MediaPolicyEditor'

// ** Hooks
import { useAuth } from 'src/hooks/useAuth'

// ** Utils
import { countWords, serifFont, storyDir, ink } from 'src/views/site/storyText'
import { EDITORIAL_BADGES, KINDS } from 'src/views/admin/content/ArticleFormDialog'

const EDITABLE = ['draft', 'in_review', 'revision_required', 'approved']
const AUDIENCES = ['public', 'followers', 'institutional']

const emptyStory = lang => ({
  title: '',
  summary: '',
  body: '',
  language: lang === 'en' ? 'en' : 'ar',
  sectionId: '',
  audience: 'public',
  kind: 'article',
  editorialBadge: '',
  nature: '',
  aiUse: [],
  sources: [],
  mediaPolicy: emptyMediaPolicy
})

const WritePage = () => {
  const { t, i18n } = useTranslation()
  const router = useRouter()
  const { user } = useAuth()
  const id = router.query.id?.[0] || null

  // A story is written in the writer's language community (the server sets it too).
  const [story, setStory] = useState(() => emptyStory(user?.community || i18n.language))
  const [status, setStatus] = useState('draft')
  const [reviewNote, setReviewNote] = useState(null)
  const [loading, setLoading] = useState(Boolean(id))
  const [missing, setMissing] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [sections, setSections] = useState([])
  const [aiOpen, setAiOpen] = useState(false)
  // StoryEditor keeps its own blocks: a new key makes it read a body the AI assistant replaced.
  const [bodyKey, setBodyKey] = useState(0)

  // The id of a draft created here: the page already holds its text, so it is not fetched again.
  const createdId = useRef(null)

  useEffect(() => {
    axios
      .get('/api/public/sections')
      .then(({ data }) => setSections(data.data))
      .catch(() => setSections([]))
  }, [])

  useEffect(() => {
    if (!router.isReady || !id || id === createdId.current) return
    setLoading(true)
    axios
      .get(`/api/me/stories/${id}`)
      .then(({ data }) => {
        const s = data.data
        setStory({
          title: s.title,
          summary: s.summary || '',
          body: s.body,
          language: s.language,
          sectionId: s.sectionId || '',
          audience: s.audience || 'public',
          kind: s.kind || 'article',
          editorialBadge: s.editorialBadge || '',
          nature: s.nature || '',
          aiUse: s.aiUse || [],
          sources: s.sources || [],
          mediaPolicy: mediaPolicyOf(s)
        })
        setStatus(s.status)
        setReviewNote(s.reviewNote)
        setDirty(false)
      })
      .catch(() => setMissing(true))
      .finally(() => setLoading(false))
  }, [router.isReady, id])

  // Leaving with unsaved text asks first.
  useEffect(() => {
    const warn = e => {
      if (!dirty) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)

    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const editable = EDITABLE.includes(status)
  const change = key => e => {
    setStory(prev => ({ ...prev, [key]: e.target.value }))
    setDirty(true)
  }

  // Creates the draft on first save, then updates it. Resolves to the story id.
  const save = async () => {
    const { mediaPolicy, ...fields } = story
    const payload = {
      ...fields,
      ...cleanMediaPolicy(mediaPolicy),
      sectionId: story.sectionId || null,
      editorialBadge: story.editorialBadge || null,
      nature: story.nature || null,
      sources: cleanSources(story.sources)
    }
    // An audience the editors set (registered members, restricted) is not one a writer can choose: leave it as it is.
    if (!AUDIENCES.includes(payload.audience)) delete payload.audience
    if (id) {
      const { data } = await axios.put(`/api/me/stories/${id}`, payload)
      setStatus(data.data.status)

      return id
    }
    const { data } = await axios.post('/api/me/stories', payload)
    createdId.current = data.data.id
    router.replace(`/write/${data.data.id}`, undefined, { shallow: true })

    return data.data.id
  }

  const run = async (submit = false) => {
    if (!story.title.trim() || !story.body.trim()) {
      setError(story.title.trim() ? 'invalid_article_body' : 'invalid_article_title')

      return
    }
    setBusy(true)
    setError(null)
    try {
      const storyId = await save()
      setDirty(false)
      if (submit) {
        await axios.post(`/api/me/stories/${storyId}/submit`, {})
        toast.success(t('site.write.submitted'))
        router.push('/me/stories')
      } else {
        toast.success(t('site.write.saved'))
      }
    } catch (err) {
      setError(err.response?.data?.error?.code || 'network_error')
    } finally {
      setBusy(false)
    }
  }

  // A suggestion the writer chose in the AI assistant (title, summary, body or section).
  const applyAi = (field, value) => {
    setStory(prev => ({ ...prev, [field]: value }))
    if (field === 'body') setBodyKey(key => key + 1)
    setDirty(true)
    toast.success(t('ai.applied'))
  }

  const canSubmit = ['draft', 'revision_required'].includes(status)
  const font = serifFont(story.language)

  const actions = (
    <>
      <Typography variant='body2' sx={{ color: 'text.secondary', display: { xs: 'none', md: 'block' } }}>
        {busy ? t('site.write.saving') : dirty ? t('site.write.unsaved') : t(`site.status.${status}`)}
      </Typography>
      {editable ? (
        <Button variant='text' size='small' onClick={() => setAiOpen(true)} sx={{ borderRadius: 99 }}>
          {t('ai.assistant')}
        </Button>
      ) : null}
      {editable ? (
        <Button
          variant='outlined'
          color='secondary'
          size='small'
          disabled={busy}
          onClick={() => run(false)}
          sx={{ borderRadius: 99 }}
        >
          {t('site.write.save')}
        </Button>
      ) : null}
      {canSubmit ? (
        <Button variant='contained' size='small' disabled={busy} onClick={() => run(true)} sx={pillSx}>
          {t('site.write.submit')}
        </Button>
      ) : null}
    </>
  )

  if (missing) {
    return (
      <SiteShell title={t('site.write.title')}>
        <Box sx={{ maxWidth: 680, mx: 'auto', px: 4, py: 24, textAlign: 'center' }}>
          <Typography sx={{ fontFamily: font, fontSize: '1.75rem', fontWeight: 600, mb: 6 }}>
            {t('site.write.notFound')}
          </Typography>
          <Button component={Link} href='/me/stories' variant='contained' sx={pillSx}>
            {t('site.myStories')}
          </Button>
        </Box>
      </SiteShell>
    )
  }

  return (
    <SiteShell title={t('site.write.title')} header={<SiteHeader actions={actions} />} footer={false}>
      <Box sx={{ maxWidth: 760, mx: 'auto', px: { xs: 4, sm: 6 }, pt: { xs: 6, md: 10 }, pb: 20 }}>
        {['revision_required', 'rejected'].includes(status) ? (
          <Alert severity={status === 'rejected' ? 'error' : 'warning'} sx={{ mb: 6 }}>
            <Typography sx={{ fontWeight: 600 }}>
              {t(status === 'rejected' ? 'site.write.rejected' : 'site.write.revisionRequired')}
            </Typography>
            {reviewNote ? <Typography variant='body2'>{reviewNote}</Typography> : null}
          </Alert>
        ) : null}
        {['in_review', 'approved'].includes(status) ? (
          <Alert severity='info' sx={{ mb: 6 }}>
            {t('site.write.inReview')}
          </Alert>
        ) : null}
        {!editable && !loading && status !== 'rejected' ? (
          <Alert
            severity='success'
            sx={{ mb: 6 }}
            action={
              status === 'published' ? (
                <Button component={Link} href={`/stories/${id}`} color='inherit' size='small'>
                  {t('site.write.read')}
                </Button>
              ) : null
            }
          >
            {t(status === 'published' ? 'site.write.published' : 'site.write.locked')}
          </Alert>
        ) : null}
        {error ? (
          <Alert severity='error' sx={{ mb: 6 }}>
            {t(`errors.${error}`)}
          </Alert>
        ) : null}

        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 3, mb: 8 }}>
          {/* Each type but the article is listed on its own tab of the magazine once published. */}
          <TextField
            select
            size='small'
            value={story.kind}
            onChange={change('kind')}
            disabled={!editable}
            label={t('site.write.kind')}
            sx={{ minWidth: 150 }}
          >
            {KINDS.map(value => (
              <MenuItem key={value} value={value}>
                {t(`admin.content.kind.${value}`)}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size='small'
            value={story.editorialBadge}
            onChange={change('editorialBadge')}
            disabled={!editable}
            label={t('admin.content.field.editorialBadge')}
            sx={{ minWidth: 170 }}
          >
            <MenuItem value=''>{t('admin.content.none')}</MenuItem>
            {EDITORIAL_BADGES.map(value => (
              <MenuItem key={value} value={value}>
                {t(`admin.content.badge.${value}`)}
              </MenuItem>
            ))}
          </TextField>
          {/* Opinion is told apart from news, information and analysis. */}
          <TextField
            select
            size='small'
            value={story.nature}
            onChange={change('nature')}
            disabled={!editable}
            label={t('admin.content.field.nature')}
            sx={{ minWidth: 140 }}
          >
            <MenuItem value=''>{t('admin.content.none')}</MenuItem>
            {NATURES.map(value => (
              <MenuItem key={value} value={value}>
                {t(`admin.content.nature.${value}`)}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size='small'
            value={story.sectionId}
            onChange={change('sectionId')}
            disabled={!editable}
            label={t('site.write.section')}
            sx={{ minWidth: 220 }}
          >
            <MenuItem value=''>{t('site.write.noSection')}</MenuItem>
            {sections.map(section => (
              <MenuItem key={section.id} value={section.id}>
                {i18n.language === 'en' ? section.nameEn : section.nameAr}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size='small'
            value={story.audience}
            onChange={change('audience')}
            disabled={!editable}
            label={t('community.audience.label')}
            sx={{ minWidth: 200 }}
          >
            <MenuItem value='public'>{t('community.audience.public')}</MenuItem>
            <MenuItem value='followers'>{t('community.audience.followers')}</MenuItem>
            {user?.tenantId ? <MenuItem value='institutional'>{t('community.audience.institutional')}</MenuItem> : null}
            {!AUDIENCES.includes(story.audience) ? (
              <MenuItem value={story.audience} disabled>
                {t(`community.audience.${story.audience}`)}
              </MenuItem>
            ) : null}
          </TextField>
          <Typography variant='body2' sx={{ color: 'text.disabled', marginInlineStart: 'auto' }}>
            {t('site.write.words', { count: countWords(story.body) })}
          </Typography>
        </Box>

        {loading ? (
          <>
            <Skeleton height={70} />
            <Skeleton sx={{ mt: 6 }} />
            <Skeleton />
            <Skeleton width='70%' />
          </>
        ) : (
          <Box dir={storyDir(story.language)}>
            <InputBase
              fullWidth
              multiline
              autoFocus={!id}
              value={story.title}
              onChange={change('title')}
              onKeyDown={e => {
                // Enter moves on to the summary, as in Medium; Shift+Enter keeps a line break.
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  e.currentTarget.closest('[dir]')?.querySelector('[data-story-summary] textarea')?.focus()
                }
              }}
              readOnly={!editable}
              placeholder={t('site.write.titlePlaceholder')}
              inputProps={{ 'aria-label': t('site.write.titlePlaceholder'), maxLength: 255 }}
              sx={{
                fontFamily: font,
                fontSize: { xs: '2rem', md: '2.6rem' },
                fontWeight: 700,
                color: ink,
                lineHeight: 1.25,
                mb: 3
              }}
            />
            <InputBase
              fullWidth
              multiline
              value={story.summary}
              onChange={change('summary')}
              data-story-summary
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  e.currentTarget.closest('[dir]')?.querySelector('[data-story-body] textarea')?.focus()
                }
              }}
              readOnly={!editable}
              placeholder={t('site.write.summaryPlaceholder')}
              inputProps={{ 'aria-label': t('site.write.summaryPlaceholder'), maxLength: 2000 }}
              sx={{ fontSize: { xs: '1.15rem', md: '1.3rem' }, color: 'text.secondary', mb: 6 }}
            />
            <StoryEditor
              key={bodyKey}
              value={story.body}
              language={story.language}
              disabled={!editable}
              onChange={body => {
                setStory(prev => ({ ...prev, body }))
                setDirty(true)
              }}
            />
            {editable ? (
              <Typography variant='body2' sx={{ color: 'text.disabled', mt: 8 }}>
                {t('site.write.formatHint')}
              </Typography>
            ) : null}
            <Box sx={{ mt: 10 }}>
              <SourcesEditor
                value={story.sources}
                disabled={!editable}
                onChange={sources => {
                  setStory(prev => ({ ...prev, sources }))
                  setDirty(true)
                }}
              />
            </Box>
            <Box sx={{ mt: 10 }}>
              <AiUseEditor
                value={story.aiUse}
                disabled={!editable}
                onChange={aiUse => {
                  setStory(prev => ({ ...prev, aiUse }))
                  setDirty(true)
                }}
              />
            </Box>
            <Box sx={{ mt: 10 }}>
              <MediaPolicyEditor
                value={story.mediaPolicy}
                disabled={!editable}
                onChange={mediaPolicy => {
                  setStory(prev => ({ ...prev, mediaPolicy }))
                  setDirty(true)
                }}
              />
            </Box>
          </Box>
        )}
      </Box>
      {editable ? (
        <AiAssistantDialog open={aiOpen} onClose={() => setAiOpen(false)} story={story} onApply={applyAi} />
      ) : null}
    </SiteShell>
  )
}

WritePage.getLayout = page => page
WritePage.acl = { action: 'create', subject: 'stories' }

export default WritePage

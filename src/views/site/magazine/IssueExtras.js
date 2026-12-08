// Under a magazine issue: its reader figures (views, visitors, comments), the PDF download for signed-in readers
// (`GET /api/public/issues/{number}/pdf`), and the comments (`/api/public/issues/{number}/comments`), which
// signed-in readers write and the editors approve in Content → Comments.

// ** React Imports
import { useCallback, useEffect, useState } from 'react'

// ** Next Import
import Link from 'next/link'
import { useRouter } from 'next/router'

// ** MUI Imports
import Box from '@mui/material/Box'
import Alert from '@mui/material/Alert'
import Avatar from '@mui/material/Avatar'
import Button from '@mui/material/Button'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import axios from 'axios'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'

// ** Hooks
import { useAuth } from 'src/hooks/useAuth'

// ** Components
import Icon from 'src/@core/components/icon'
import { formatDate, initialOf } from 'src/views/site/storyText'

const Figure = ({ icon, value, label }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, color: 'text.secondary' }}>
    <Icon icon={icon} fontSize={18} />
    <Typography variant='body2'>
      <b>{(value ?? 0).toLocaleString()}</b> {label}
    </Typography>
  </Box>
)

export const IssueFigures = ({ issue }) => {
  const { t } = useTranslation()
  const { user } = useAuth()
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  // Downloaded through axios so the request carries the community header and the session.
  const download = () => {
    setBusy(true)
    axios
      .get(`/api/public/issues/${issue.number}/pdf`, { responseType: 'blob' })
      .then(({ data }) => {
        const url = URL.createObjectURL(data)
        const link = document.createElement('a')
        link.href = url
        link.download = `${t('magazine.issue', { number: issue.number })}.pdf`
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      })
      .catch(() => toast.error(t('errors.network_error')))
      .finally(() => setBusy(false))
  }

  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        gap: { xs: 3, md: 6 },
        mt: 3
      }}
    >
      <Figure icon='tabler:eye' value={issue.views} label={t('magazine.figures.views')} />
      <Figure icon='tabler:users' value={issue.visitors} label={t('magazine.figures.visitors')} />
      <Figure icon='tabler:message-circle' value={issue.commentsCount} label={t('magazine.figures.comments')} />
      {issue.hasPdf ? (
        user ? (
          <Button
            size='small'
            variant='contained'
            disabled={busy}
            onClick={download}
            startIcon={<Icon icon='tabler:download' />}
            sx={{ borderRadius: 99 }}
          >
            {t('magazine.pdf.download')}
          </Button>
        ) : (
          <Button
            size='small'
            variant='outlined'
            component={Link}
            href={`/login?returnUrl=${encodeURIComponent(router.asPath)}`}
            startIcon={<Icon icon='tabler:lock' />}
            sx={{ borderRadius: 99 }}
          >
            {t('magazine.pdf.signIn')}
          </Button>
        )
      ) : null}
    </Box>
  )
}

export const IssueComments = ({ number }) => {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const router = useRouter()
  const [comments, setComments] = useState(null)
  const [meta, setMeta] = useState(null)
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState(null)

  const load = useCallback(
    page =>
      axios
        .get(`/api/public/issues/${number}/comments`, { params: { page, perPage: 10 } })
        .then(({ data }) => {
          setComments(prev => (page === 1 ? data.data : [...(prev || []), ...data.data]))
          setMeta(data.meta)
        })
        .catch(() => setComments([])),
    [number]
  )

  useEffect(() => {
    load(1)
  }, [load])

  const send = () => {
    setBusy(true)
    setError(null)
    axios
      .post(`/api/public/issues/${number}/comments`, { body })
      .then(() => {
        setBody('')
        setSent(true)
      })
      .catch(err => setError(err.response?.data?.error?.code || 'network_error'))
      .finally(() => setBusy(false))
  }

  return (
    <Box component='section' sx={{ maxWidth: 728, mx: 'auto', mt: 12 }}>
      <Typography component='h2' sx={{ fontWeight: 700, fontSize: '1.4rem', mb: 4 }}>
        {t('magazine.comments.title')}
      </Typography>

      {user ? (
        <Box sx={{ mb: 6 }}>
          {sent ? (
            <Alert severity='success' sx={{ mb: 3 }} onClose={() => setSent(false)}>
              {t('magazine.comments.pending')}
            </Alert>
          ) : null}
          {error ? (
            <Alert severity='error' sx={{ mb: 3 }}>
              {t(`errors.${error}`)}
            </Alert>
          ) : null}
          <TextField
            fullWidth
            multiline
            minRows={3}
            value={body}
            onChange={e => setBody(e.target.value)}
            placeholder={t('magazine.comments.placeholder')}
            inputProps={{ maxLength: 2000, 'aria-label': t('magazine.comments.placeholder') }}
          />
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
            <Button
              variant='contained'
              disabled={busy || body.trim().length < 2}
              onClick={send}
              sx={{ borderRadius: 99 }}
            >
              {t('magazine.comments.send')}
            </Button>
          </Box>
        </Box>
      ) : (
        <Alert
          severity='info'
          sx={{ mb: 6 }}
          action={
            <Button
              color='inherit'
              size='small'
              component={Link}
              href={`/login?returnUrl=${encodeURIComponent(router.asPath)}`}
            >
              {t('site.signIn')}
            </Button>
          }
        >
          {t('magazine.comments.signIn')}
        </Alert>
      )}

      {comments?.length === 0 ? (
        <Typography sx={{ color: 'text.secondary' }}>{t('magazine.comments.empty')}</Typography>
      ) : null}
      {comments?.map(comment => (
        <Box
          key={comment.id}
          sx={{ display: 'flex', gap: 3, py: 4, borderBottom: theme => `1px solid ${theme.palette.divider}` }}
        >
          <Avatar src={comment.authorAvatarUrl || undefined} sx={{ width: 36, height: 36, bgcolor: 'primary.main' }}>
            {initialOf(comment.authorName)}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 500 }}>
              {comment.authorHandle ? (
                <Box
                  component={Link}
                  href={`/u/${comment.authorHandle}`}
                  sx={{ color: 'inherit', textDecoration: 'none' }}
                >
                  {comment.authorName}
                </Box>
              ) : (
                comment.authorName
              )}
              <Box
                component='span'
                sx={{ color: 'text.secondary', fontWeight: 400, fontSize: '0.85rem', marginInlineStart: 2 }}
              >
                {formatDate(comment.createdAt, i18n.language)}
              </Box>
            </Typography>
            <Typography sx={{ whiteSpace: 'pre-line', mt: 1 }}>{comment.body}</Typography>
          </Box>
        </Box>
      ))}
      {meta && meta.currentPage < meta.lastPage ? (
        <Button variant='text' onClick={() => load(meta.currentPage + 1)} sx={{ mt: 3, borderRadius: 99 }}>
          {t('magazine.comments.more')}
        </Button>
      ) : null}
    </Box>
  )
}

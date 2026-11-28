// ** React Imports
import { useEffect, useState } from 'react'

// ** MUI Imports
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import HinnahLoader from 'src/@core/components/spinner/HinnahLoader'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import axios from 'axios'
import { useTranslation } from 'react-i18next'

// ** Custom Components
import CustomTextField from 'src/@core/components/mui/text-field'
import { formatDate, localName, pickLang } from 'src/views/admin/billing/format'

// The editor sends an article that is in review to a reviewer: the review form and its private link are created.
// An article with an open form shows it (and its link) instead of creating a second one.
const ReviewAssignDialog = ({ open, article, onClose, onOpenReview }) => {
  const { t, i18n } = useTranslation()
  const lang = pickLang(i18n)
  const [loading, setLoading] = useState(false)
  const [reviewers, setReviewers] = useState([])
  const [reviews, setReviews] = useState([])
  const [reviewerId, setReviewerId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorCode, setErrorCode] = useState(null)

  useEffect(() => {
    if (!open || !article) return
    setLoading(true)
    setReviewerId('')
    setErrorCode(null)
    Promise.all([
      axios.get('/api/admin/content/reviewers'),
      axios.get('/api/admin/content/reviews', { params: { articleId: article.id, perPage: 100 } })
    ])
      .then(([people, forms]) => {
        setReviewers(people.data.data)
        setReviews(forms.data.data)
      })
      .catch(err => setErrorCode(err.response?.data?.error?.code || 'network_error'))
      .finally(() => setLoading(false))
  }, [open, article])

  const create = () => {
    setSubmitting(true)
    setErrorCode(null)
    axios
      .post(`/api/admin/content/articles/${article.id}/reviews`, { reviewerId })
      .then(({ data }) => onOpenReview(data.data.id))
      .catch(err => setErrorCode(err.response?.data?.error?.code || 'network_error'))
      .finally(() => setSubmitting(false))
  }

  const hasOpen = reviews.some(review => review.status === 'open')

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} maxWidth='sm' fullWidth>
      <DialogTitle>{t('admin.review.assign.title')}</DialogTitle>
      <DialogContent>
        {errorCode ? (
          <Alert severity='error' sx={{ mb: 4 }}>
            {t(`errors.${errorCode}`)}
          </Alert>
        ) : null}
        <Typography variant='body2' sx={{ color: 'text.secondary', mb: 4 }} dir='auto'>
          {article?.title}
        </Typography>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
            <HinnahLoader size={44} />
          </Box>
        ) : (
          <>
            {reviews.length ? (
              <Box sx={{ mb: 4 }}>
                <Typography sx={{ fontWeight: 500, mb: 2 }}>{t('admin.review.assign.existing')}</Typography>
                {reviews.map(review => (
                  <Box key={review.id} sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 1, flexWrap: 'wrap' }}>
                    <Typography sx={{ flex: 1 }}>
                      {localName(review, 'reviewerName', lang)} ·{' '}
                      {formatDate(review.submittedAt || review.createdAt, lang)}
                    </Typography>
                    <Chip
                      size='small'
                      variant='tonal'
                      color={review.status === 'submitted' ? 'success' : 'warning'}
                      label={t(`admin.review.status.${review.status}`)}
                    />
                    <Button size='small' onClick={() => onOpenReview(review.id)}>
                      {t('admin.review.assign.open')}
                    </Button>
                  </Box>
                ))}
              </Box>
            ) : null}
            {hasOpen ? (
              <Alert severity='info'>{t('admin.review.assign.openExists')}</Alert>
            ) : reviewers.length ? (
              <CustomTextField
                select
                fullWidth
                label={t('admin.review.assign.reviewer')}
                value={reviewerId}
                onChange={e => setReviewerId(e.target.value)}
              >
                {reviewers.map(person => (
                  <MenuItem key={person.id} value={person.id}>
                    {localName(person, 'name', lang)}
                  </MenuItem>
                ))}
              </CustomTextField>
            ) : (
              <Alert severity='warning'>{t('admin.review.assign.noReviewers')}</Alert>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 6, pb: 6 }}>
        <Button variant='tonal' color='secondary' onClick={onClose} disabled={submitting}>
          {t('admin.common.close')}
        </Button>
        {!hasOpen ? (
          <Button variant='contained' onClick={create} disabled={submitting || !reviewerId}>
            {t('admin.review.assign.create')}
          </Button>
        ) : null}
      </DialogActions>
    </Dialog>
  )
}

export default ReviewAssignDialog

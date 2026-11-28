// ** React Imports
import { useCallback, useContext, useEffect, useState } from 'react'

// ** Next Import
import { useRouter } from 'next/router'

// ** MUI Imports
import Accordion from '@mui/material/Accordion'
import AccordionDetails from '@mui/material/AccordionDetails'
import AccordionSummary from '@mui/material/AccordionSummary'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CardHeader from '@mui/material/CardHeader'
import Chip from '@mui/material/Chip'
import HinnahLoader from 'src/@core/components/spinner/HinnahLoader'
import Grid from '@mui/material/Grid'
import MenuItem from '@mui/material/MenuItem'
import Rating from '@mui/material/Rating'
import Snackbar from '@mui/material/Snackbar'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import axios from 'axios'
import { useTranslation } from 'react-i18next'

// ** Custom Components
import CustomTextField from 'src/@core/components/mui/text-field'
import Icon from 'src/@core/components/icon'
import ConfirmDialog from 'src/views/admin/billing/ConfirmDialog'
import { formatDate, localName, pickLang } from 'src/views/admin/billing/format'
import { AbilityContext } from 'src/layouts/components/acl/Can'

// ** Views
import { ArticleStatusChip } from './chips'
import { CLASSIFICATIONS } from './ArticleFormDialog'

// Same items and values as App\Models\ArticleReview.
export const CRITERIA = ['originality', 'depth', 'structure', 'language', 'relevance', 'value']
export const SOURCE_ITEMS = [
  'sources_listed',
  'sources_reliable',
  'links_working',
  'citations_accurate',
  'quotes_attributed'
]
const SOURCE_VALUES = ['pass', 'warn', 'fail', 'na']
const SOURCE_COLORS = { pass: 'success', warn: 'warning', fail: 'error', na: 'standard' }
const BADGE_CHECKS = ['confirmed', 'mismatch', 'not_applicable']
const CLASSIFICATION_CHECKS = ['confirmed', 'mismatch']
export const DECISIONS = ['approve', 'revise', 'reject']
export const DECISION_COLORS = { approve: 'success', revise: 'warning', reject: 'error' }

const emptyAnswers = {
  badgeCheck: '',
  classificationCheck: '',
  suggestedClassification: '',
  criteria: {},
  sourceChecks: {},
  notes: '',
  decision: ''
}

const toAnswers = review => ({
  badgeCheck: review.badgeCheck || '',
  classificationCheck: review.classificationCheck || '',
  suggestedClassification: review.suggestedClassification || '',
  criteria: review.criteria || {},
  sourceChecks: review.sourceChecks || {},
  notes: review.notes || '',
  decision: review.decision || ''
})

const average = criteria => {
  const values = CRITERIA.map(item => criteria[item]).filter(Boolean)

  return values.length ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100) / 100 : null
}

const isComplete = answers =>
  Boolean(answers.badgeCheck && answers.classificationCheck && answers.decision) &&
  CRITERIA.every(item => answers.criteria[item]) &&
  SOURCE_ITEMS.every(item => answers.sourceChecks[item]) &&
  (answers.classificationCheck !== 'mismatch' || Boolean(answers.suggestedClassification)) &&
  (answers.decision === 'approve' || answers.notes.trim() !== '')

const Row = ({ label, children }) => (
  <Box sx={{ display: 'flex', gap: 2, py: 1, flexWrap: 'wrap' }}>
    <Typography sx={{ color: 'text.secondary', minWidth: 160 }}>{label}</Typography>
    <Box sx={{ flex: 1 }}>{children}</Box>
  </Box>
)

const Section = ({ number, title, children }) => (
  <Card>
    <CardHeader title={`${number}. ${title}`} />
    <CardContent>{children}</CardContent>
  </Card>
)

// The article review form (seven parts). Only the reviewer it was assigned to can fill it in; the editor reads it.
const ReviewForm = ({ id }) => {
  const { t, i18n } = useTranslation()
  const lang = pickLang(i18n)
  const router = useRouter()
  const ability = useContext(AbilityContext)
  const canCancel = Boolean(ability?.can('manage', 'content'))

  const [review, setReview] = useState(null)
  const [answers, setAnswers] = useState(emptyAnswers)
  const [loadError, setLoadError] = useState(null)
  const [errorCode, setErrorCode] = useState(null)
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState(null) // 'submit' | 'cancel'
  const [toast, setToast] = useState(null)

  const apply = data => {
    setReview(data)
    setAnswers(toAnswers(data))
  }

  const load = useCallback(() => {
    if (!id) return
    axios
      .get(`/api/admin/content/reviews/${id}`)
      .then(({ data }) => apply(data.data))
      .catch(err => setLoadError(err.response?.data?.error?.code || 'network_error'))
  }, [id])

  useEffect(load, [load])

  const set = patch => setAnswers(current => ({ ...current, ...patch }))
  const fail = err => setErrorCode(err.response?.data?.error?.code || 'network_error')

  const payload = () => ({
    ...answers,
    suggestedClassification: answers.classificationCheck === 'mismatch' ? answers.suggestedClassification : ''
  })

  const run = (request, toastKey) => {
    setSaving(true)
    setErrorCode(null)
    request()
      .then(({ data }) => {
        if (data?.data) apply(data.data)
        setToast(toastKey)
      })
      .catch(fail)
      .finally(() => {
        setSaving(false)
        setConfirm(null)
      })
  }

  const saveDraft = () => run(() => axios.put(`/api/admin/content/reviews/${id}`, payload()), 'admin.review.saved')
  const submit = () =>
    run(() => axios.post(`/api/admin/content/reviews/${id}/submit`, payload()), 'admin.review.submitted')

  const cancelForm = () => {
    setSaving(true)
    axios
      .delete(`/api/admin/content/reviews/${id}`, { data: {} })
      .then(() => router.replace('/admin/content/reviews/'))
      .catch(err => {
        fail(err)
        setSaving(false)
        setConfirm(null)
      })
  }

  const copyLink = () => {
    try {
      navigator.clipboard.writeText(window.location.href).then(() => setToast('admin.review.linkCopied'))
    } catch {
      // Copying is a convenience; the address bar still has the link.
    }
  }

  if (loadError) return <Alert severity='error'>{t(`errors.${loadError}`)}</Alert>
  if (!review) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 20 }}>
        <HinnahLoader size={56} />
      </Box>
    )
  }

  const article = review.article
  const disabled = !review.canFill || saving
  const avg = average(answers.criteria)
  const sep = lang === 'en' ? ', ' : '، '

  return (
    <Grid container spacing={6}>
      <Grid item xs={12}>
        <Card>
          <CardHeader
            title={t('admin.review.formTitle')}
            subheader={article.title}
            action={
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                <Chip
                  size='small'
                  variant='tonal'
                  color={review.status === 'submitted' ? 'success' : 'warning'}
                  label={t(`admin.review.status.${review.status}`)}
                />
                <Button size='small' variant='tonal' startIcon={<Icon icon='tabler:copy' />} onClick={copyLink}>
                  {t('admin.review.copyLink')}
                </Button>
              </Box>
            }
          />
          <CardContent>
            <Alert severity='info' icon={<Icon icon='tabler:lock' />} sx={{ mb: 3 }}>
              {t('admin.review.privateLink')}
            </Alert>
            {review.status === 'submitted' ? (
              <Alert severity='success'>{t('admin.review.lockedNote')}</Alert>
            ) : !review.canFill ? (
              <Alert severity='warning'>{t('admin.review.readOnlyNote')}</Alert>
            ) : null}
            {errorCode ? (
              <Alert severity='error' sx={{ mt: 3 }}>
                {t(`errors.${errorCode}`)}
              </Alert>
            ) : null}
          </CardContent>
        </Card>
      </Grid>

      <Grid item xs={12}>
        <Section number={1} title={t('admin.review.section.article')}>
          <Row label={t('admin.content.field.title')}>
            <Typography dir='auto' sx={{ fontWeight: 500 }}>
              {article.title}
            </Typography>
          </Row>
          <Row label={t('admin.content.field.authorName')}>{article.authorName}</Row>
          <Row label={t('admin.content.field.language')}>{t(`language.${article.language}`)}</Row>
          <Row label={t('admin.content.field.kind')}>{t(`admin.content.kind.${article.kind}`)}</Row>
          <Row label={t('admin.content.field.section')}>
            {article.sectionId ? localName(article, 'sectionName', lang) : t('admin.content.none')}
          </Row>
          {article.tenantId ? (
            <Row label={t('admin.content.field.tenant')}>{localName(article, 'tenantName', lang)}</Row>
          ) : null}
          <Row label={t('admin.review.field.words')}>{article.wordCount}</Row>
          <Row label={t('admin.content.column.status')}>
            <ArticleStatusChip status={article.status} />
          </Row>
          <Row label={t('admin.content.column.updated')}>{formatDate(article.updatedAt, lang)}</Row>
          <Row label={t('admin.content.field.tags')}>
            {(article.tags || []).map(tag => localName(tag, 'name', lang)).join(sep) || t('admin.content.none')}
          </Row>
          {article.summary ? (
            <Row label={t('admin.content.field.summary')}>
              <Typography dir='auto'>{article.summary}</Typography>
            </Row>
          ) : null}
          <Accordion disableGutters sx={{ mt: 3 }}>
            <AccordionSummary expandIcon={<Icon icon='tabler:chevron-down' />}>
              <Typography>{t('admin.review.readArticle')}</Typography>
            </AccordionSummary>
            <AccordionDetails>
              <Typography sx={{ whiteSpace: 'pre-line' }} dir='auto'>
                {article.body}
              </Typography>
            </AccordionDetails>
          </Accordion>
        </Section>
      </Grid>

      <Grid item xs={12}>
        <Section number={2} title={t('admin.review.section.badge')}>
          <Row label={t('admin.review.badge.author')}>
            <Chip
              size='small'
              variant='tonal'
              color={article.authorVerified ? 'success' : 'secondary'}
              label={
                !article.authorHasAccount
                  ? t('admin.review.badge.noAccount')
                  : article.authorVerified
                  ? t('admin.review.badge.verified')
                  : t('admin.review.badge.unverified')
              }
            />
          </Row>
          {article.tenantId ? (
            <Row label={t('admin.review.badge.tenant')}>
              <Chip
                size='small'
                variant='tonal'
                color={article.tenantVerified ? 'success' : 'secondary'}
                label={article.tenantVerified ? t('admin.review.badge.verified') : t('admin.review.badge.unverified')}
              />
            </Row>
          ) : null}
          <Row label={t('admin.review.classification.current')}>
            <Chip size='small' variant='outlined' label={t(`admin.content.classification.${article.classification}`)} />
          </Row>
          <Box sx={{ mt: 3 }}>
            <Typography sx={{ mb: 2 }}>{t('admin.review.badge.question')}</Typography>
            <ToggleButtonGroup
              exclusive
              size='small'
              disabled={disabled}
              value={answers.badgeCheck || null}
              onChange={(e, value) => value && set({ badgeCheck: value })}
            >
              {BADGE_CHECKS.map(value => (
                <ToggleButton key={value} value={value}>
                  {t(`admin.review.badgeCheck.${value}`)}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Box>
          <Box sx={{ mt: 4 }}>
            <Typography sx={{ mb: 2 }}>{t('admin.review.classification.question')}</Typography>
            <ToggleButtonGroup
              exclusive
              size='small'
              disabled={disabled}
              value={answers.classificationCheck || null}
              onChange={(e, value) => value && set({ classificationCheck: value })}
            >
              {CLASSIFICATION_CHECKS.map(value => (
                <ToggleButton key={value} value={value}>
                  {t(`admin.review.classificationCheck.${value}`)}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            {answers.classificationCheck === 'mismatch' ? (
              <CustomTextField
                select
                fullWidth
                disabled={disabled}
                sx={{ mt: 3, maxWidth: 360 }}
                label={t('admin.review.classification.suggested')}
                value={answers.suggestedClassification}
                onChange={e => set({ suggestedClassification: e.target.value })}
              >
                {CLASSIFICATIONS.map(value => (
                  <MenuItem key={value} value={value}>
                    {t(`admin.content.classification.${value}`)}
                  </MenuItem>
                ))}
              </CustomTextField>
            ) : null}
          </Box>
        </Section>
      </Grid>

      <Grid item xs={12}>
        <Section number={3} title={t('admin.review.section.criteria')}>
          {CRITERIA.map(item => (
            <Box
              key={item}
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 2,
                py: 1.5,
                flexWrap: 'wrap'
              }}
            >
              <Typography>{t(`admin.review.criteria.${item}`)}</Typography>
              <Rating
                value={answers.criteria[item] || null}
                disabled={disabled}
                getLabelText={value => t('admin.review.criteria.stars', { count: value })}
                emptyLabelText={t('admin.review.criteria.noStars')}
                onChange={(e, value) =>
                  setAnswers(current => ({ ...current, criteria: { ...current.criteria, [item]: value } }))
                }
              />
            </Box>
          ))}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mt: 3 }}>
            <Typography sx={{ fontWeight: 500 }}>{t('admin.review.criteria.average')}:</Typography>
            <Chip size='small' variant='tonal' color='primary' label={avg === null ? '-' : `${avg} / 5`} />
          </Box>
        </Section>
      </Grid>

      <Grid item xs={12}>
        <Section number={4} title={t('admin.review.section.sources')}>
          <Row label={t('admin.review.sources.articleSource')}>
            <Typography dir='auto'>{article.source || t('admin.content.none')}</Typography>
          </Row>
          {SOURCE_ITEMS.map(item => (
            <Box
              key={item}
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 2,
                py: 1.5,
                flexWrap: 'wrap'
              }}
            >
              <Typography>{t(`admin.review.sources.${item}`)}</Typography>
              <ToggleButtonGroup
                exclusive
                size='small'
                disabled={disabled}
                value={answers.sourceChecks[item] || null}
                onChange={(e, value) =>
                  value &&
                  setAnswers(current => ({ ...current, sourceChecks: { ...current.sourceChecks, [item]: value } }))
                }
              >
                {SOURCE_VALUES.map(value => (
                  <ToggleButton key={value} value={value} color={SOURCE_COLORS[value]}>
                    {t(`admin.review.sourceValue.${value}`)}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Box>
          ))}
        </Section>
      </Grid>

      <Grid item xs={12}>
        <Section number={5} title={t('admin.review.section.notes')}>
          <CustomTextField
            fullWidth
            multiline
            minRows={5}
            disabled={disabled}
            placeholder={t('admin.review.notes.placeholder')}
            helperText={t('admin.review.notes.hint')}
            value={answers.notes}
            onChange={e => set({ notes: e.target.value })}
            inputProps={{ maxLength: 5000, dir: 'auto' }}
          />
        </Section>
      </Grid>

      <Grid item xs={12}>
        <Section number={6} title={t('admin.review.section.decision')}>
          <ToggleButtonGroup
            exclusive
            disabled={disabled}
            value={answers.decision || null}
            onChange={(e, value) => value && set({ decision: value })}
          >
            {DECISIONS.map(value => (
              <ToggleButton key={value} value={value} color={DECISION_COLORS[value]}>
                {t(`admin.review.decision.${value}`)}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          <Typography variant='body2' sx={{ color: 'text.secondary', mt: 3 }}>
            {t('admin.review.decision.hint')}
          </Typography>
        </Section>
      </Grid>

      <Grid item xs={12}>
        <Section number={7} title={t('admin.review.section.reviewer')}>
          <Row label={t('admin.review.reviewer.name')}>{localName(review, 'reviewerName', lang)}</Row>
          <Row label={t('admin.review.reviewer.date')}>
            {review.submittedAt ? formatDate(review.submittedAt, lang) : t('admin.review.reviewer.pending')}
          </Row>
          {review.assignedByNameAr || review.assignedByNameEn ? (
            <Row label={t('admin.review.reviewer.assignedBy')}>{localName(review, 'assignedByName', lang)}</Row>
          ) : null}
        </Section>
      </Grid>

      <Grid item xs={12}>
        <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <Button variant='tonal' color='secondary' onClick={() => router.push('/admin/content/reviews/')}>
            {t('admin.review.backToList')}
          </Button>
          <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
            {canCancel && review.status === 'open' ? (
              <Button variant='tonal' color='error' disabled={saving} onClick={() => setConfirm('cancel')}>
                {t('admin.review.cancelForm')}
              </Button>
            ) : null}
            {review.canFill ? (
              <>
                <Button variant='tonal' disabled={saving} onClick={saveDraft}>
                  {t('admin.review.saveDraft')}
                </Button>
                <Button
                  variant='contained'
                  disabled={saving || !isComplete(answers)}
                  onClick={() => setConfirm('submit')}
                >
                  {t('admin.review.submit')}
                </Button>
              </>
            ) : null}
          </Box>
        </Box>
      </Grid>

      <ConfirmDialog
        open={confirm === 'submit'}
        title={t('admin.review.submit')}
        message={t('admin.review.confirmSubmit')}
        confirmLabel={t('admin.review.submit')}
        color='primary'
        submitting={saving}
        errorCode={errorCode}
        onConfirm={submit}
        onClose={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'cancel'}
        title={t('admin.review.cancelForm')}
        message={t('admin.review.confirmCancel')}
        confirmLabel={t('admin.review.cancelForm')}
        submitting={saving}
        errorCode={errorCode}
        onConfirm={cancelForm}
        onClose={() => setConfirm(null)}
      />
      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={4000}
        onClose={() => setToast(null)}
        message={toast ? t(toast) : ''}
      />
    </Grid>
  )
}

export default ReviewForm

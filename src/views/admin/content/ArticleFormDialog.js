// ** MUI Imports
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import Button from '@mui/material/Button'
import Grid from '@mui/material/Grid'
import Alert from '@mui/material/Alert'
import MenuItem from '@mui/material/MenuItem'
import Autocomplete from '@mui/material/Autocomplete'
import FormControlLabel from '@mui/material/FormControlLabel'
import Switch from '@mui/material/Switch'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'
import { useForm, Controller } from 'react-hook-form'

// ** Custom Components
import CustomTextField from 'src/@core/components/mui/text-field'
import TenantPicker from 'src/views/admin/billing/TenantPicker'
import { localName, pickLang } from 'src/views/admin/billing/format'
import { currentCommunity } from 'src/configs/community'
import SourcesEditor, { cleanSources } from 'src/views/site/sources/SourcesEditor'
import AiUseEditor, { NATURES } from 'src/views/site/disclosure/AiUseEditor'
import MediaPolicyEditor, {
  cleanMediaPolicy,
  emptyMediaPolicy,
  mediaPolicyOf
} from 'src/views/site/disclosure/MediaPolicyEditor'

// Same lists as App\Models\Article.
// The institutional classification: which kind of organization the content belongs to.
export const CLASSIFICATIONS = ['public', 'institutional', 'government', 'academic', 'professional', 'restricted']
export const TENANT_CLASSIFICATIONS = ['institutional', 'government']
// Who may read it. `followers` is only for members' own stories, so it is offered only on an article that has it.
export const ACCESS_LEVELS = ['open', 'registered', 'organization', 'restricted']
// The content type: an article, a story, or one of the magazine's tabs (research, reports, studies, analysis).
export const KINDS = ['article', 'story', 'research', 'report', 'study', 'analysis']
// The editorial badge: what the article is about.
export const EDITORIAL_BADGES = ['educational', 'cultural', 'technical', 'scientific', 'social', 'economic']
export const AUDIENCES = ['teachers', 'researchers', 'school_leaders', 'students', 'parents', 'decision_makers']

const emptyArticle = {
  title: '',
  summary: '',
  body: '',
  language: 'ar',
  kind: 'article',
  sectionId: '',
  issueId: '',
  classification: 'public',
  accessLevel: 'open',
  editorialBadge: '',
  nature: '',
  aiUse: [],
  tenant: null,
  authorName: '',
  audiences: [],
  tagIds: [],
  isSponsored: false,
  sponsorName: '',
  source: '',
  mediaPolicy: emptyMediaPolicy,
  sources: []
}

const toForm = article => ({
  ...emptyArticle,
  title: article.title,
  summary: article.summary || '',
  body: article.body || '',
  language: article.language,
  kind: article.kind || 'article',
  sectionId: article.sectionId || '',
  issueId: article.issueId || '',
  classification: article.classification,
  accessLevel: article.accessLevel || 'open',
  editorialBadge: article.editorialBadge || '',
  nature: article.nature || '',
  aiUse: article.aiUse || [],
  tenant: article.tenantId
    ? { id: article.tenantId, nameAr: article.tenantNameAr, nameEn: article.tenantNameEn }
    : null,
  authorName: article.authorName,
  audiences: article.audiences || [],
  tagIds: (article.tags || []).map(tag => tag.id),
  isSponsored: Boolean(article.isSponsored),
  sponsorName: article.sponsorName || '',
  source: article.source || '',
  mediaPolicy: mediaPolicyOf(article),
  sources: article.sources || []
})

// Create or edit an article. `article` (with its body) is null when adding.
const ArticleFormDialog = ({
  open,
  article,
  sections,
  issues,
  tags,
  defaultKind = 'article',
  submitting,
  errorCode,
  onSubmit,
  onClose
}) => {
  const { t, i18n } = useTranslation()
  const lang = pickLang(i18n)

  const {
    control,
    handleSubmit,
    watch,
    formState: { errors }
  } = useForm({
    values: article ? toForm(article) : { ...emptyArticle, kind: defaultKind, language: currentCommunity() }
  })

  const classification = watch('classification')
  const isSponsored = watch('isSponsored')
  const accessLevel = watch('accessLevel')
  const needsTenant = TENANT_CLASSIFICATIONS.includes(classification) || accessLevel === 'organization'
  const accessLevels = article?.accessLevel === 'followers' ? ['followers', ...ACCESS_LEVELS] : ACCESS_LEVELS

  const submit = data => {
    const { tenant, mediaPolicy, ...rest } = data
    onSubmit({
      ...rest,
      ...cleanMediaPolicy(mediaPolicy),
      sponsorName: rest.isSponsored ? rest.sponsorName.trim() || null : null,
      sectionId: rest.sectionId || null,
      issueId: rest.issueId || null,
      editorialBadge: rest.editorialBadge || null,
      nature: rest.nature || null,
      sources: cleanSources(rest.sources),
      tenantId: needsTenant ? tenant?.id || null : null
    })
  }

  const text = (name, props = {}) => (
    <Controller
      name={name}
      control={control}
      rules={props.required ? { required: true } : undefined}
      render={({ field }) => (
        <CustomTextField
          {...field}
          fullWidth
          label={t(`admin.content.field.${name}`)}
          error={Boolean(errors[name])}
          {...props}
          required={undefined}
        />
      )}
    />
  )

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} maxWidth='md' fullWidth>
      <DialogTitle>{t(article ? 'admin.content.editTitle' : 'admin.content.addTitle')}</DialogTitle>
      <form onSubmit={handleSubmit(submit)} noValidate>
        <DialogContent>
          {errorCode ? (
            <Alert severity='error' sx={{ mb: 4 }}>
              {t(`errors.${errorCode}`)}
            </Alert>
          ) : null}
          <Grid container spacing={4}>
            <Grid item xs={12} md={6}>
              {text('title', { required: true })}
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Controller
                name='kind'
                control={control}
                render={({ field }) => (
                  <CustomTextField {...field} select fullWidth label={t('admin.content.field.kind')}>
                    {KINDS.map(value => (
                      <MenuItem key={value} value={value}>
                        {t(`admin.content.kind.${value}`)}
                      </MenuItem>
                    ))}
                  </CustomTextField>
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Controller
                name='language'
                control={control}
                render={({ field }) => (
                  // The language is the article's community: the one chosen in the switcher, fixed afterwards.
                  <CustomTextField {...field} select fullWidth disabled label={t('admin.content.field.language')}>
                    {['ar', 'en'].map(value => (
                      <MenuItem key={value} value={value}>
                        {t(`language.${value}`)}
                      </MenuItem>
                    ))}
                  </CustomTextField>
                )}
              />
            </Grid>
            <Grid item xs={12} md={6}>
              {text('authorName', { required: true })}
            </Grid>
            <Grid item xs={12} md={3}>
              <Controller
                name='sectionId'
                control={control}
                render={({ field }) => (
                  <CustomTextField {...field} select fullWidth label={t('admin.content.field.section')}>
                    <MenuItem value=''>{t('admin.content.none')}</MenuItem>
                    {sections.map(section => (
                      <MenuItem key={section.id} value={section.id}>
                        {localName(section, 'name', lang)}
                      </MenuItem>
                    ))}
                  </CustomTextField>
                )}
              />
            </Grid>
            <Grid item xs={12} md={3}>
              <Controller
                name='issueId'
                control={control}
                render={({ field }) => (
                  <CustomTextField {...field} select fullWidth label={t('admin.content.field.issue')}>
                    <MenuItem value=''>{t('admin.content.none')}</MenuItem>
                    {issues.map(issue => (
                      <MenuItem key={issue.id} value={issue.id}>
                        {issue.number} · {localName(issue, 'title', lang)}
                      </MenuItem>
                    ))}
                  </CustomTextField>
                )}
              />
            </Grid>

            <Grid item xs={12} sm={6} md={3}>
              <Controller
                name='classification'
                control={control}
                render={({ field }) => (
                  <CustomTextField
                    {...field}
                    select
                    fullWidth
                    label={t('admin.content.field.classification')}
                    helperText={t('admin.content.classificationHint')}
                  >
                    {CLASSIFICATIONS.map(value => (
                      <MenuItem key={value} value={value}>
                        {t(`admin.content.classification.${value}`)}
                      </MenuItem>
                    ))}
                  </CustomTextField>
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Controller
                name='accessLevel'
                control={control}
                render={({ field }) => (
                  <CustomTextField
                    {...field}
                    select
                    fullWidth
                    label={t('admin.content.field.accessLevel')}
                    helperText={t('admin.content.accessLevelHint')}
                  >
                    {accessLevels.map(value => (
                      <MenuItem key={value} value={value}>
                        {t(`admin.content.accessLevel.${value}`)}
                      </MenuItem>
                    ))}
                  </CustomTextField>
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Controller
                name='editorialBadge'
                control={control}
                render={({ field }) => (
                  <CustomTextField
                    {...field}
                    select
                    fullWidth
                    label={t('admin.content.field.editorialBadge')}
                    helperText={t('admin.content.editorialBadgeHint')}
                  >
                    <MenuItem value=''>{t('admin.content.none')}</MenuItem>
                    {EDITORIAL_BADGES.map(value => (
                      <MenuItem key={value} value={value}>
                        {t(`admin.content.badge.${value}`)}
                      </MenuItem>
                    ))}
                  </CustomTextField>
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Controller
                name='nature'
                control={control}
                render={({ field }) => (
                  <CustomTextField
                    {...field}
                    select
                    fullWidth
                    label={t('admin.content.field.nature')}
                    helperText={t('admin.content.natureHint')}
                  >
                    <MenuItem value=''>{t('admin.content.none')}</MenuItem>
                    {NATURES.map(value => (
                      <MenuItem key={value} value={value}>
                        {t(`admin.content.nature.${value}`)}
                      </MenuItem>
                    ))}
                  </CustomTextField>
                )}
              />
            </Grid>
            {needsTenant ? (
              <Grid item xs={12}>
                <Controller
                  name='tenant'
                  control={control}
                  rules={{ required: true }}
                  render={({ field }) => (
                    <TenantPicker
                      value={field.value}
                      onChange={field.onChange}
                      label={t('admin.content.field.tenant')}
                      error={Boolean(errors.tenant)}
                    />
                  )}
                />
              </Grid>
            ) : null}

            <Grid item xs={12} md={6}>
              <Controller
                name='audiences'
                control={control}
                render={({ field }) => (
                  <Autocomplete
                    multiple
                    value={field.value}
                    onChange={(e, value) => field.onChange(value)}
                    options={AUDIENCES}
                    getOptionLabel={value => t(`admin.content.audience.${value}`)}
                    renderInput={params => (
                      <CustomTextField {...params} fullWidth label={t('admin.content.field.audiences')} />
                    )}
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <Controller
                name='tagIds'
                control={control}
                render={({ field }) => (
                  <Autocomplete
                    multiple
                    value={tags.filter(tag => field.value.includes(tag.id))}
                    onChange={(e, value) => field.onChange(value.map(tag => tag.id))}
                    options={tags}
                    isOptionEqualToValue={(option, selected) => option.id === selected.id}
                    getOptionLabel={tag => localName(tag, 'name', lang)}
                    renderInput={params => (
                      <CustomTextField {...params} fullWidth label={t('admin.content.field.tags')} />
                    )}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12}>
              {text('summary', { multiline: true, minRows: 2 })}
            </Grid>
            <Grid item xs={12}>
              {text('body', { required: true, multiline: true, minRows: 10 })}
            </Grid>

            <Grid item xs={12}>
              {text('source')}
            </Grid>
            <Grid item xs={12}>
              <Controller
                name='sources'
                control={control}
                render={({ field }) => <SourcesEditor value={field.value} onChange={field.onChange} />}
              />
            </Grid>
            <Grid item xs={12}>
              <Controller
                name='aiUse'
                control={control}
                render={({ field }) => <AiUseEditor value={field.value} onChange={field.onChange} />}
              />
            </Grid>
            <Grid item xs={12}>
              <Controller
                name='mediaPolicy'
                control={control}
                render={({ field }) => (
                  <MediaPolicyEditor value={field.value} onChange={field.onChange} guide='/policies/editors' />
                )}
              />
            </Grid>
            <Grid item xs={12}>
              <Controller
                name='isSponsored'
                control={control}
                render={({ field }) => (
                  <FormControlLabel
                    control={<Switch checked={Boolean(field.value)} onChange={e => field.onChange(e.target.checked)} />}
                    label={<Typography>{t('admin.content.field.isSponsored')}</Typography>}
                  />
                )}
              />
            </Grid>
            {isSponsored ? (
              <Grid item xs={12} md={6}>
                <Controller
                  name='sponsorName'
                  control={control}
                  rules={{ validate: value => Boolean(value?.trim()) }}
                  render={({ field }) => (
                    <CustomTextField
                      {...field}
                      fullWidth
                      label={t('policy.sponsored.name')}
                      error={Boolean(errors.sponsorName)}
                      helperText={t('policy.sponsored.hint')}
                      inputProps={{ maxLength: 255, dir: 'auto' }}
                    />
                  )}
                />
              </Grid>
            ) : null}
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 6, pb: 6 }}>
          <Button variant='tonal' color='secondary' onClick={onClose} disabled={submitting}>
            {t('admin.common.cancel')}
          </Button>
          <Button type='submit' variant='contained' disabled={submitting}>
            {t('admin.common.save')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}

export default ArticleFormDialog

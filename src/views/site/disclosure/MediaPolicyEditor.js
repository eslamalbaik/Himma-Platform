// ** Next Import
import Link from 'next/link'

// ** MUI Imports
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import IconButton from '@mui/material/IconButton'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Custom Components
import CustomTextField from 'src/@core/components/mui/text-field'
import Icon from 'src/@core/components/icon'

// Same lists as App\Models\Article (editorial and media policy, 2026-12-13).
export const CREDIT_ROLES = ['writer', 'photographer', 'illustrator', 'videographer', 'translator', 'source']
export const MEDIA_CONSENTS = ['not_applicable', 'obtained', 'pending']
export const RIGHTS_STATUSES = ['original', 'licensed', 'permission', 'public_domain']
const RIGHTS_NEEDING_NOTE = ['licensed', 'permission']
const MAX_CREDITS = 20

export const emptyMediaPolicy = {
  credits: [],
  mediaConsent: '',
  involvesMinors: false,
  guardianConsent: false,
  rightsStatus: '',
  rightsNote: ''
}

export const mediaPolicyOf = article => ({
  credits: article?.credits || [],
  mediaConsent: article?.mediaConsent || '',
  involvesMinors: Boolean(article?.involvesMinors),
  guardianConsent: Boolean(article?.guardianConsent),
  rightsStatus: article?.rightsStatus || '',
  rightsNote: article?.rightsNote || ''
})

// What the API takes: empty credit rows are dropped and empty choices are sent as null.
export const cleanMediaPolicy = policy => ({
  credits: (policy.credits || [])
    .map(credit => ({ role: credit.role, name: (credit.name || '').trim() }))
    .filter(credit => credit.name),
  mediaConsent: policy.mediaConsent || null,
  involvesMinors: Boolean(policy.involvesMinors),
  guardianConsent: Boolean(policy.involvesMinors && policy.guardianConsent),
  rightsStatus: policy.rightsStatus || null,
  rightsNote: (policy.rightsNote || '').trim() || null
})

// The writer's declarations under the media policy: who made the text and its media, the consent of the people
// shown, children in the content, and the rights to what is used. The dashboard's article form and /write.
// `guide`: the policies page the link under the title opens (writers by default).
const MediaPolicyEditor = ({ value, onChange, disabled, guide = '/policies/writers' }) => {
  const { t } = useTranslation()
  const policy = value || emptyMediaPolicy
  const set = (key, next) => onChange({ ...policy, [key]: next })

  const setCredit = (index, key, next) =>
    set(
      'credits',
      policy.credits.map((credit, i) => (i === index ? { ...credit, [key]: next } : credit))
    )

  return (
    <Box>
      <Typography variant='h6' sx={{ mb: 1 }}>
        {t('policy.editor.title')}
      </Typography>
      <Typography variant='body2' sx={{ mb: 4, color: 'text.secondary' }}>
        {t('policy.editor.hint')}{' '}
        <Link href={guide} target='_blank' style={{ color: 'inherit', fontWeight: 600 }}>
          {t('policies.readGuide')}
        </Link>
      </Typography>

      <Typography sx={{ fontWeight: 500, mb: 2 }}>{t('policy.credits.title')}</Typography>
      <Box sx={{ display: 'grid', gap: 3, mb: 2 }}>
        {policy.credits.map((credit, index) => (
          <Box key={index} sx={{ display: 'flex', gap: 2, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <CustomTextField
              select
              disabled={disabled}
              sx={{ minWidth: 160 }}
              label={t('policy.credits.role')}
              value={credit.role}
              onChange={e => setCredit(index, 'role', e.target.value)}
            >
              {CREDIT_ROLES.map(role => (
                <MenuItem key={role} value={role}>
                  {t(`policy.credits.roles.${role}`)}
                </MenuItem>
              ))}
            </CustomTextField>
            <CustomTextField
              disabled={disabled}
              sx={{ flex: '1 1 200px' }}
              label={t('policy.credits.name')}
              value={credit.name}
              inputProps={{ maxLength: 255, dir: 'auto' }}
              onChange={e => setCredit(index, 'name', e.target.value)}
            />
            <IconButton
              disabled={disabled}
              aria-label={t('policy.credits.remove')}
              onClick={() =>
                set(
                  'credits',
                  policy.credits.filter((_, i) => i !== index)
                )
              }
            >
              <Icon icon='tabler:trash' fontSize='1.25rem' />
            </IconButton>
          </Box>
        ))}
      </Box>
      <Button
        size='small'
        variant='tonal'
        disabled={disabled || policy.credits.length >= MAX_CREDITS}
        startIcon={<Icon icon='tabler:plus' />}
        onClick={() => set('credits', [...policy.credits, { role: 'photographer', name: '' }])}
        sx={{ mb: 5 }}
      >
        {t('policy.credits.add')}
      </Button>

      <Box sx={{ display: 'grid', gap: 4, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <CustomTextField
          select
          fullWidth
          disabled={disabled}
          label={t('policy.consent.label')}
          helperText={t('policy.consent.hint')}
          value={policy.mediaConsent}
          onChange={e => set('mediaConsent', e.target.value)}
        >
          <MenuItem value=''>{t('policy.notDeclared')}</MenuItem>
          {MEDIA_CONSENTS.map(consent => (
            <MenuItem key={consent} value={consent}>
              {t(`policy.consent.values.${consent}`)}
            </MenuItem>
          ))}
        </CustomTextField>
        <CustomTextField
          select
          fullWidth
          disabled={disabled}
          label={t('policy.rights.label')}
          helperText={t('policy.rights.hint')}
          value={policy.rightsStatus}
          onChange={e => set('rightsStatus', e.target.value)}
        >
          <MenuItem value=''>{t('policy.notDeclared')}</MenuItem>
          {RIGHTS_STATUSES.map(status => (
            <MenuItem key={status} value={status}>
              {t(`policy.rights.values.${status}`)}
            </MenuItem>
          ))}
        </CustomTextField>
      </Box>
      <CustomTextField
        fullWidth
        multiline
        minRows={2}
        disabled={disabled}
        sx={{ mt: 4 }}
        label={t('policy.rights.note')}
        helperText={
          RIGHTS_NEEDING_NOTE.includes(policy.rightsStatus)
            ? t('policy.rights.noteRequired')
            : t('policy.rights.noteHint')
        }
        error={RIGHTS_NEEDING_NOTE.includes(policy.rightsStatus) && !policy.rightsNote.trim()}
        value={policy.rightsNote}
        inputProps={{ maxLength: 2000, dir: 'auto' }}
        onChange={e => set('rightsNote', e.target.value)}
      />

      <Box sx={{ mt: 4 }}>
        <FormControlLabel
          disabled={disabled}
          control={
            <Checkbox
              checked={policy.involvesMinors}
              onChange={e => onChange({ ...policy, involvesMinors: e.target.checked, guardianConsent: false })}
            />
          }
          label={t('policy.minors.involves')}
        />
        {policy.involvesMinors ? (
          <Box sx={{ ps: 8 }}>
            <FormControlLabel
              disabled={disabled}
              control={
                <Checkbox checked={policy.guardianConsent} onChange={e => set('guardianConsent', e.target.checked)} />
              }
              label={t('policy.minors.guardian')}
            />
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
              {t('policy.minors.hint')}
            </Typography>
          </Box>
        ) : null}
      </Box>
    </Box>
  )
}

export default MediaPolicyEditor

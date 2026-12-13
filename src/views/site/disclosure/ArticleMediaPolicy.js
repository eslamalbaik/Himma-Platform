// ** MUI Imports
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

const CONSENT_COLORS = { not_applicable: 'secondary', obtained: 'success', pending: 'warning' }

// For staff (article details, the publishing checklist): what the writer declared under the media policy.
const ArticleMediaPolicy = ({ article, sx }) => {
  const { t } = useTranslation()

  if (!article) return null

  const row = (label, content) => (
    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', py: 0.75 }}>
      <Typography variant='body2' sx={{ color: 'text.secondary', minWidth: 140 }}>
        {label}
      </Typography>
      {content}
    </Box>
  )

  const declared = value => (value ? null : <Chip size='small' variant='outlined' label={t('policy.notDeclared')} />)

  return (
    <Box sx={sx}>
      {row(
        t('policy.consent.label'),
        declared(article.mediaConsent) || (
          <Chip
            size='small'
            variant='tonal'
            color={CONSENT_COLORS[article.mediaConsent]}
            label={t(`policy.consent.values.${article.mediaConsent}`)}
          />
        )
      )}
      {row(
        t('policy.rights.label'),
        declared(article.rightsStatus) || (
          <Typography variant='body2'>{t(`policy.rights.values.${article.rightsStatus}`)}</Typography>
        )
      )}
      {article.rightsNote
        ? row(
            t('policy.rights.note'),
            <Typography variant='body2' dir='auto'>
              {article.rightsNote}
            </Typography>
          )
        : null}
      {row(
        t('policy.minors.title'),
        article.involvesMinors ? (
          <Chip
            size='small'
            variant='tonal'
            color={article.guardianConsent ? 'success' : 'error'}
            label={t(article.guardianConsent ? 'policy.minors.withConsent' : 'policy.minors.withoutConsent')}
          />
        ) : (
          <Typography variant='body2'>{t('policy.minors.none')}</Typography>
        )
      )}
      {article.isSponsored
        ? row(
            t('policy.sponsored.label'),
            <Chip size='small' color='warning' variant='tonal' label={article.sponsorName || t('policy.notDeclared')} />
          )
        : null}
      {row(
        t('policy.credits.title'),
        article.credits?.length ? (
          <Typography variant='body2' dir='auto'>
            {article.credits.map(credit => `${t(`policy.credits.roles.${credit.role}`)}: ${credit.name}`).join(' · ')}
          </Typography>
        ) : (
          declared(null)
        )
      )}
    </Box>
  )
}

export default ArticleMediaPolicy

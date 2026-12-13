// ** MUI Imports
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Custom Components
import Icon from 'src/@core/components/icon'

// Above an article: paid content is labelled with who paid for it (editorial and media policy, 2026-12-13).
export const SponsoredLabel = ({ article, sx }) => {
  const { t } = useTranslation()

  if (!article?.isSponsored) return null

  return (
    <Chip
      size='small'
      color='warning'
      variant='tonal'
      icon={<Icon icon='tabler:speakerphone' />}
      label={
        article.sponsorName ? t('policy.sponsored.by', { name: article.sponsorName }) : t('policy.sponsored.label')
      }
      sx={sx}
    />
  )
}

// Under an article: who made the text and its media (writer, photographer, illustrator, ...), so every name
// is documented where readers see the work.
const ArticleCredits = ({ credits, sx }) => {
  const { t } = useTranslation()

  if (!credits?.length) return null

  return (
    <Box component='section' sx={{ mt: 8, pt: 6, borderTop: 1, borderColor: 'divider', ...sx }}>
      <Typography variant='h5' sx={{ mb: 4, display: 'flex', alignItems: 'center', gap: 2 }}>
        <Icon icon='tabler:users' />
        {t('policy.credits.title')}
      </Typography>
      <Box
        component='dl'
        sx={{ m: 0, display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: 4, rowGap: 2 }}
      >
        {credits.map((credit, index) => (
          <Box key={index} sx={{ display: 'contents' }}>
            <Typography component='dt' variant='body2' sx={{ color: 'text.secondary' }}>
              {t(`policy.credits.roles.${credit.role}`)}
            </Typography>
            <Typography component='dd' sx={{ m: 0 }} dir='auto'>
              {credit.name}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  )
}

export default ArticleCredits

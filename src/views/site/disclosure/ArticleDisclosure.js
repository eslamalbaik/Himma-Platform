// ** MUI Imports
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Custom Components
import Icon from 'src/@core/components/icon'

// ** Utils
import { formatDate } from 'src/views/site/storyText'

// Under an article: what the writer declared about AI tools, and the updates and corrections made after it was
// first published, newest first (governance document 2.0, §6 and §7). `aiHumanReviewed`: an editor confirmed the
// human review of the AI-assisted text (media policy, 2026-12-13).
const ArticleDisclosure = ({ aiUse, aiHumanReviewed, corrections, sx }) => {
  const { t, i18n } = useTranslation()

  if (!aiUse?.length && !corrections?.length) return null

  const uses = (aiUse || []).map(use => t(`ai.disclosure.use.${use}`)).join(i18n.language === 'en' ? ', ' : '، ')

  return (
    <Box component='section' sx={{ mt: 8, pt: 6, borderTop: 1, borderColor: 'divider', ...sx }}>
      {aiUse?.length ? (
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, color: 'text.secondary' }}>
          <Icon icon='tabler:sparkles' fontSize='1.25rem' />
          <Typography variant='body2' sx={{ color: 'inherit' }}>
            {t('ai.disclosure.reader', { uses })}
            {aiHumanReviewed ? ` ${t('policy.aiHumanReviewed')}` : ''}
          </Typography>
        </Box>
      ) : null}
      {corrections?.length ? (
        <Box sx={{ mt: aiUse?.length ? 6 : 0 }}>
          <Typography variant='h5' sx={{ mb: 4, display: 'flex', alignItems: 'center', gap: 2 }}>
            <Icon icon='tabler:history' />
            {t('corrections.title')}
          </Typography>
          <Box component='ul' sx={{ m: 0, ps: 6, display: 'grid', gap: 3 }}>
            {[...corrections].reverse().map((item, index) => (
              <li key={index}>
                <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                  {formatDate(item.at, i18n.language)}
                </Typography>
                <Typography dir='auto'>{item.note}</Typography>
              </li>
            ))}
          </Box>
        </Box>
      ) : null}
    </Box>
  )
}

export default ArticleDisclosure

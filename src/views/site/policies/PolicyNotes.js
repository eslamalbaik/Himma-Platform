// ** MUI Imports
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Utils
import { formatDate } from 'src/views/site/storyText'
import { POLICIES_REVIEWED } from './policies'

// Under every policies page: when the texts were last reviewed, that the law's official text prevails, and how to
// flag something published.
const PolicyNotes = () => {
  const { t, i18n } = useTranslation()

  return (
    <Box sx={{ mt: 12, pt: 6, borderTop: 1, borderColor: 'divider', display: 'grid', gap: 2 }}>
      <Typography variant='body2' sx={{ color: 'text.secondary' }}>
        {t('policies.reviewed', { date: formatDate(POLICIES_REVIEWED, i18n.language) })}
      </Typography>
      <Typography variant='body2' sx={{ color: 'text.secondary' }}>
        {t('policies.disclaimer')}
      </Typography>
      <Typography variant='body2' sx={{ color: 'text.disabled' }}>
        {t('policies.contact')}
      </Typography>
    </Box>
  )
}

export default PolicyNotes

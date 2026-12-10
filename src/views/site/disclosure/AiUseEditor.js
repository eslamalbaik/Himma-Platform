// ** MUI Imports
import Box from '@mui/material/Box'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// Same lists as App\Models\Article (governance document 2.0, §6 and §7).
// The nature of the text: personal opinion told apart from news, information and analysis.
export const NATURES = ['opinion', 'news', 'information', 'analysis']
// What AI tools were used for, when the use was substantial. None ticked means no substantial use.
export const AI_USES = ['writing', 'editing', 'translation', 'media']

// The writer's AI disclosure: the dashboard's article form and the member's editor.
const AiUseEditor = ({ value, onChange, disabled }) => {
  const { t } = useTranslation()
  const uses = value || []

  const toggle = use => onChange(AI_USES.filter(item => (item === use ? !uses.includes(item) : uses.includes(item))))

  return (
    <Box>
      <Typography variant='h6' sx={{ mb: 1 }}>
        {t('ai.disclosure.title')}
      </Typography>
      <Typography variant='body2' sx={{ mb: 2, color: 'text.secondary' }}>
        {t('ai.disclosure.hint')}
      </Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 4 }}>
        {AI_USES.map(use => (
          <FormControlLabel
            key={use}
            disabled={disabled}
            control={<Checkbox checked={uses.includes(use)} onChange={() => toggle(use)} />}
            label={t(`ai.disclosure.use.${use}`)}
          />
        ))}
      </Box>
    </Box>
  )
}

export default AiUseEditor

// ** MUI Imports
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Custom Components
import Icon from 'src/@core/components/icon'
import CustomTextField from 'src/@core/components/mui/text-field'

// Same limit as App\Models\Article::MAX_SOURCES.
export const MAX_SOURCES = 30

export const emptySource = () => ({ title: '', url: '' })

// Drops empty rows before sending: the server keeps {title, url}.
export const cleanSources = sources =>
  (sources || [])
    .filter(source => source.title?.trim())
    .map(source => ({ title: source.title.trim(), url: source.url?.trim() || null }))

// The sources an article was written from, each a title and a link: the dashboard's article form and the
// member's editor.
const SourcesEditor = ({ value, onChange, disabled }) => {
  const { t } = useTranslation()
  const sources = value || []

  const update = (index, field, fieldValue) =>
    onChange(sources.map((source, i) => (i === index ? { ...source, [field]: fieldValue } : source)))

  return (
    <Box>
      <Typography variant='h6' sx={{ mb: 1 }}>
        {t('sources.title')}
      </Typography>
      <Typography variant='body2' sx={{ mb: 3, color: 'text.secondary' }}>
        {t('sources.hint')}
      </Typography>
      {sources.map((source, index) => (
        <Box
          key={index}
          sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, mb: 3, flexWrap: { xs: 'wrap', sm: 'nowrap' } }}
        >
          <CustomTextField
            fullWidth
            disabled={disabled}
            label={t('sources.field.title')}
            value={source.title}
            onChange={e => update(index, 'title', e.target.value)}
          />
          <CustomTextField
            fullWidth
            disabled={disabled}
            type='url'
            label={t('sources.field.url')}
            placeholder='https://'
            value={source.url || ''}
            onChange={e => update(index, 'url', e.target.value)}
            inputProps={{ dir: 'ltr' }}
          />
          <IconButton
            aria-label={t('sources.remove')}
            disabled={disabled}
            onClick={() => onChange(sources.filter((_, i) => i !== index))}
            sx={{ mt: 4 }}
          >
            <Icon icon='tabler:trash' fontSize={20} />
          </IconButton>
        </Box>
      ))}
      <Button
        variant='tonal'
        startIcon={<Icon icon='tabler:plus' />}
        disabled={disabled || sources.length >= MAX_SOURCES}
        onClick={() => onChange([...sources, emptySource()])}
      >
        {t('sources.add')}
      </Button>
    </Box>
  )
}

export default SourcesEditor

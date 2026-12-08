// ** MUI Imports
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Grid from '@mui/material/Grid'
import IconButton from '@mui/material/IconButton'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Custom Components
import Icon from 'src/@core/components/icon'
import CustomTextField from 'src/@core/components/mui/text-field'

// Same list and limit as App\Models\Article (SOURCE_KINDS, MAX_SOURCES).
export const SOURCE_KINDS = ['book', 'article', 'research', 'website', 'report', 'interview', 'other']
export const MAX_SOURCES = 30

export const emptySource = () => ({ kind: 'book', title: '', author: '', url: '', quote: '' })

// Drops empty rows and blank fields before sending: the server keeps {kind, title, author, url, quote}.
export const cleanSources = sources =>
  (sources || [])
    .filter(source => source.title?.trim())
    .map(source => ({
      kind: source.kind,
      title: source.title.trim(),
      author: source.author?.trim() || null,
      url: source.url?.trim() || null,
      quote: source.quote?.trim() || null
    }))

// The sources and quotations an article was written from: the dashboard's article form and the member's editor.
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
        <Box key={index} sx={{ p: 3, mb: 3, border: 1, borderColor: 'divider', borderRadius: 1 }}>
          <Grid container spacing={3}>
            <Grid item xs={12} sm={4}>
              <CustomTextField
                select
                fullWidth
                disabled={disabled}
                label={t('sources.field.kind')}
                value={source.kind}
                onChange={e => update(index, 'kind', e.target.value)}
              >
                {SOURCE_KINDS.map(kind => (
                  <MenuItem key={kind} value={kind}>
                    {t(`sources.kind.${kind}`)}
                  </MenuItem>
                ))}
              </CustomTextField>
            </Grid>
            <Grid item xs={12} sm={8}>
              <CustomTextField
                fullWidth
                disabled={disabled}
                label={t('sources.field.title')}
                value={source.title}
                onChange={e => update(index, 'title', e.target.value)}
              />
            </Grid>
            <Grid item xs={12} sm={5}>
              <CustomTextField
                fullWidth
                disabled={disabled}
                label={t('sources.field.author')}
                value={source.author || ''}
                onChange={e => update(index, 'author', e.target.value)}
              />
            </Grid>
            <Grid item xs={12} sm={7}>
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
            </Grid>
            <Grid item xs={12}>
              <CustomTextField
                fullWidth
                multiline
                minRows={2}
                disabled={disabled}
                label={t('sources.field.quote')}
                value={source.quote || ''}
                onChange={e => update(index, 'quote', e.target.value)}
              />
            </Grid>
          </Grid>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1 }}>
            <IconButton
              aria-label={t('sources.remove')}
              disabled={disabled}
              onClick={() => onChange(sources.filter((_, i) => i !== index))}
            >
              <Icon icon='tabler:trash' fontSize={20} />
            </IconButton>
          </Box>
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

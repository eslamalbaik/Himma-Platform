// ** MUI Imports
import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Custom Components
import Icon from 'src/@core/components/icon'

// The sources and quotations under an article, numbered, each with its kind, author, link and quoted words.
const SourcesList = ({ sources, sx }) => {
  const { t } = useTranslation()

  if (!sources?.length) return null

  return (
    <Box component='section' sx={{ mt: 8, pt: 6, borderTop: 1, borderColor: 'divider', ...sx }}>
      <Typography variant='h5' sx={{ mb: 4, display: 'flex', alignItems: 'center', gap: 2 }}>
        <Icon icon='tabler:books' />
        {t('sources.title')}
      </Typography>
      <Box component='ol' sx={{ m: 0, ps: 6, display: 'grid', gap: 3 }}>
        {sources.map((source, index) => (
          <li key={index}>
            <Typography sx={{ fontWeight: 500 }}>
              {source.url ? (
                <Link href={source.url} target='_blank' rel='noopener noreferrer nofollow'>
                  {source.title}
                </Link>
              ) : (
                source.title
              )}
            </Typography>
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
              {t(`sources.kind.${source.kind}`)}
              {source.author ? ` · ${source.author}` : ''}
            </Typography>
            {source.quote ? (
              <Typography
                component='blockquote'
                variant='body2'
                sx={{ m: 0, mt: 1, ps: 3, borderInlineStart: 3, borderColor: 'primary.main', fontStyle: 'italic' }}
              >
                {source.quote}
              </Typography>
            ) : null}
          </li>
        ))}
      </Box>
    </Box>
  )
}

export default SourcesList

// One page of the "Media and editorial policies" section (/policies/{slug}): its numbered sections, and on the UAE
// law page how Hinnah applies each law. The other pages are listed at the end.

// ** Next Import
import Link from 'next/link'
import { useRouter } from 'next/router'

// ** MUI Imports
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Custom Components
import Icon from 'src/@core/components/icon'
import SiteShell from 'src/views/site/SiteShell'
import { POLICY_PAGES, policyPage } from 'src/views/site/policies/policies'
import PolicyNotes from 'src/views/site/policies/PolicyNotes'
import Error404 from 'src/pages/404'

const PolicyPage = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const page = policyPage(router.query.slug)

  if (!router.isReady) return null
  if (!page) return <Error404 />

  const base = `policies.${page.slug}`

  return (
    <SiteShell title={t(`${base}.title`)} description={t(`${base}.summary`)}>
      <Box sx={{ mx: 'auto', maxWidth: 880, px: { xs: 4, md: 6 }, py: { xs: 8, md: 12 } }}>
        <Button
          component={Link}
          href='/policies'
          size='small'
          startIcon={<Icon icon='tabler:list' />}
          sx={{ mb: 4, px: 0, '& .MuiButton-startIcon': { me: 1 } }}
        >
          {t('policies.back')}
        </Button>
        <Typography variant='h3' component='h1' sx={{ mb: 3, display: 'flex', alignItems: 'center', gap: 3 }}>
          <Icon icon={page.icon} fontSize='2rem' />
          {t(`${base}.title`)}
        </Typography>
        <Typography sx={{ color: 'text.secondary', mb: 10, fontSize: '1.0625rem' }}>{t(`${base}.summary`)}</Typography>

        <Box component='ol' sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid', gap: 8 }}>
          {page.sections.map((section, index) => (
            <Box component='li' key={section}>
              <Typography variant='h5' component='h2' sx={{ mb: 1.5 }}>
                {index + 1}. {t(`${base}.${section}.title`)}
              </Typography>
              <Typography sx={{ lineHeight: 1.9 }}>{t(`${base}.${section}.text`)}</Typography>
              {page.practice ? (
                <Box
                  sx={{
                    mt: 3,
                    p: 4,
                    borderRadius: 1,
                    bgcolor: 'action.hover',
                    borderInlineStart: '3px solid',
                    borderColor: 'primary.main'
                  }}
                >
                  <Typography variant='body2' sx={{ fontWeight: 600, mb: 1 }}>
                    {t('policies.onHinnah')}
                  </Typography>
                  <Typography variant='body2' sx={{ lineHeight: 1.8 }}>
                    {t(`${base}.${section}.practice`)}
                  </Typography>
                </Box>
              ) : null}
            </Box>
          ))}
        </Box>

        <Typography variant='h6' component='h2' sx={{ mt: 12, mb: 3 }}>
          {t('policies.all')}
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
          {POLICY_PAGES.filter(other => other.slug !== page.slug).map(other => (
            <Chip
              key={other.slug}
              clickable
              component={Link}
              href={`/policies/${other.slug}`}
              icon={<Icon icon={other.icon} />}
              label={t(`policies.${other.slug}.title`)}
              variant='outlined'
            />
          ))}
        </Box>

        <PolicyNotes />
      </Box>
    </SiteShell>
  )
}

PolicyPage.getLayout = page => page
PolicyPage.authGuard = false

export default PolicyPage

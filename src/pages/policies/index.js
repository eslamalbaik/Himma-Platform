// The "Media and editorial policies" section's home (/policies): who each page is for, and every policy page.

// ** Next Import
import Link from 'next/link'

// ** MUI Imports
import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardActionArea from '@mui/material/CardActionArea'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Custom Components
import Icon from 'src/@core/components/icon'
import SiteShell from 'src/views/site/SiteShell'
import { POLICY_AUDIENCES, POLICY_PAGES } from 'src/views/site/policies/policies'
import PolicyNotes from 'src/views/site/policies/PolicyNotes'

const LinkCard = ({ href, icon, title, text }) => (
  <Card variant='outlined' sx={{ height: '100%' }}>
    <CardActionArea
      component={Link}
      href={href}
      sx={{ p: 5, height: '100%', display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-start', gap: 3 }}
    >
      <Box
        sx={{
          flexShrink: 0,
          width: 40,
          height: 40,
          borderRadius: '50%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: 'action.hover'
        }}
      >
        <Icon icon={icon} fontSize='1.25rem' />
      </Box>
      <Box>
        <Typography sx={{ fontWeight: 600, mb: text ? 1 : 0 }}>{title}</Typography>
        {text ? (
          <Typography variant='body2' sx={{ color: 'text.secondary' }}>
            {text}
          </Typography>
        ) : null}
      </Box>
    </CardActionArea>
  </Card>
)

const PoliciesPage = () => {
  const { t } = useTranslation()

  return (
    <SiteShell title={t('policies.title')} description={t('policies.intro')}>
      <Box sx={{ mx: 'auto', maxWidth: 1080, px: { xs: 4, md: 6 }, py: { xs: 8, md: 12 } }}>
        <Typography variant='h3' component='h1' sx={{ mb: 3 }}>
          {t('policies.title')}
        </Typography>
        <Typography sx={{ color: 'text.secondary', mb: 10, fontSize: '1.0625rem', maxWidth: 760 }}>
          {t('policies.intro')}
        </Typography>

        <Typography variant='h5' component='h2' sx={{ mb: 4 }}>
          {t('policies.audience.title')}
        </Typography>
        <Box sx={{ display: 'grid', gap: 4, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, mb: 12 }}>
          {POLICY_AUDIENCES.map(({ key, icon }) => (
            <LinkCard
              key={key}
              href={`/policies/${key}`}
              icon={icon}
              title={t(`policies.audience.${key}`)}
              text={t(`policies.${key}.title`)}
            />
          ))}
        </Box>

        <Typography variant='h5' component='h2' sx={{ mb: 4 }}>
          {t('policies.all')}
        </Typography>
        <Box sx={{ display: 'grid', gap: 4, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' } }}>
          {POLICY_PAGES.map(({ slug, icon }) => (
            <LinkCard
              key={slug}
              href={`/policies/${slug}`}
              icon={icon}
              title={t(`policies.${slug}.title`)}
              text={t(`policies.${slug}.summary`)}
            />
          ))}
        </Box>

        <PolicyNotes />
      </Box>
    </SiteShell>
  )
}

PoliciesPage.getLayout = page => page
PoliciesPage.authGuard = false

export default PoliciesPage

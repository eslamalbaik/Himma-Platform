// The knowledge repository (`/library`, مستودع المعرفة / Knowledge Repository – Articles): the Arabic and English
// articles with smart and advanced search, specialties, sources and reliability (`?tab=articles`, the default),
// the reader's saved articles (`?tab=saved`), and the books and references (`?tab=books`). The knowledge
// assistant sits above the articles.

// ** React Imports
import { useEffect, useState } from 'react'

// ** Next Import
import { useRouter } from 'next/router'

// ** MUI Imports
import Box from '@mui/material/Box'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Hooks
import { useAuth } from 'src/hooks/useAuth'

// ** Components
import SiteShell from 'src/views/site/SiteShell'
import LibraryBooks from 'src/views/site/library/LibraryBooks'
import ArticleRepository from 'src/views/site/repository/ArticleRepository'
import KnowledgeAssistant from 'src/views/site/repository/KnowledgeAssistant'

// ** Utils
import { serifFont } from 'src/views/site/storyText'

const TABS = ['articles', 'saved', 'books']

const RepositoryPage = () => {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const router = useRouter()
  const lang = i18n.language
  const tab = TABS.includes(router.query.tab) && (router.query.tab !== 'saved' || user) ? router.query.tab : 'articles'

  // The repository opens on the community's own language; the reader can widen it to both.
  const [language, setLanguage] = useState(lang === 'en' ? 'en' : 'ar')
  useEffect(() => setLanguage(lang === 'en' ? 'en' : 'ar'), [lang])
  const [savedLanguage, setSavedLanguage] = useState('all')

  const go = value =>
    router.replace({ pathname: '/library', query: value === 'articles' ? {} : { tab: value } }, undefined, {
      shallow: true,
      scroll: false
    })

  return (
    <SiteShell title={t('library.title')} description={t('library.intro')}>
      <Box sx={{ maxWidth: 1080, mx: 'auto', width: '100%', px: { xs: 4, sm: 6 }, py: { xs: 8, md: 12 } }}>
        <Typography variant='body2' sx={{ color: 'primary.main', letterSpacing: 1, mb: 1 }}>
          {t('library.nav')}
        </Typography>
        <Typography
          component='h1'
          sx={{ fontFamily: serifFont(lang), fontSize: { xs: '2.1rem', md: '3rem' }, fontWeight: 600 }}
        >
          {t('library.title')}
        </Typography>
        <Typography sx={{ color: 'text.secondary', mt: 2, mb: 6, maxWidth: 720 }}>{t('library.intro')}</Typography>

        <Tabs
          value={tab}
          onChange={(e, value) => go(value)}
          variant='scrollable'
          allowScrollButtonsMobile
          sx={{ mb: 6, borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab value='articles' label={t('repository.tab.articles')} />
          {user ? <Tab value='saved' label={t('repository.tab.saved')} /> : null}
          <Tab value='books' label={t('repository.tab.books')} />
        </Tabs>

        {tab === 'articles' ? (
          <>
            <KnowledgeAssistant language={language} />
            <ArticleRepository language={language} onLanguage={setLanguage} />
          </>
        ) : null}
        {tab === 'saved' ? <ArticleRepository language={savedLanguage} onLanguage={setSavedLanguage} saved /> : null}
        {tab === 'books' ? <LibraryBooks /> : null}
      </Box>
    </SiteShell>
  )
}

RepositoryPage.getLayout = page => page
RepositoryPage.authGuard = false

export default RepositoryPage

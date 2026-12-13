// The "Media and editorial policies" section (السياسات والضوابط الإعلامية والتحريرية, owner's request 2026-12-13):
// a reference for writers, editors and contributors, at /policies and /policies/{slug}. Texts
// `policies.{slug}.title|summary` and `policies.{slug}.{section}.title|text|practice` (`practice`: how Hinnah applies
// a law, on the UAE law page). The rules themselves live in App\Models\Article and the article forms.

// The date the texts were last checked against the law; change it whenever they are reviewed.
export const POLICIES_REVIEWED = '2026-12-13'

export const POLICY_PAGES = [
  {
    slug: 'editorial',
    icon: 'tabler:clipboard-check',
    sections: ['review', 'sources', 'consent', 'children', 'credits', 'copyright', 'advertising', 'ai', 'record']
  },
  {
    slug: 'uae-law',
    icon: 'tabler:scale',
    sections: ['media', 'data', 'privacy', 'copyright', 'children', 'hate', 'ads'],
    practice: true
  },
  {
    slug: 'writers',
    icon: 'tabler:pencil',
    sections: ['original', 'sources', 'people', 'credits', 'ai', 'forbidden', 'path']
  },
  {
    slug: 'editors',
    icon: 'tabler:user-check',
    sections: ['flow', 'compliance', 'checklist', 'independence', 'corrections', 'record']
  },
  {
    slug: 'contributors',
    icon: 'tabler:camera',
    sections: ['credit', 'licence', 'subjects', 'translation', 'organizations']
  },
  { slug: 'advertising', icon: 'tabler:speakerphone', sections: ['label', 'independence', 'truth', 'permits'] },
  { slug: 'ai', icon: 'tabler:sparkles', sections: ['disclose', 'human', 'nofabrication', 'assistant', 'data'] }
]

// The hub's "start from your role" cards.
export const POLICY_AUDIENCES = [
  { key: 'writers', icon: 'tabler:pencil' },
  { key: 'editors', icon: 'tabler:user-check' },
  { key: 'contributors', icon: 'tabler:camera' }
]

export const policyPage = slug => POLICY_PAGES.find(page => page.slug === slug) || null

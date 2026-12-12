// The pages of one magazine issue, designed at 560 x 784 after the magazine's design system (design.js): the cover,
// the inside cover (colophon), the contents, a two-page spread for every feature article (an opener with its picture,
// headline and standfirst facing its text with a drop cap and a margin for the writer and a pull quote), card pages
// for the short pieces, and the back cover. Every inner page has the standard footer: the logo, the section and
// the page number. `buildPages` returns an even number of pages for the FlipBook.

// ** MUI Imports
import Box from '@mui/material/Box'
import Avatar from '@mui/material/Avatar'

// ** Next Import
import Link from 'next/link'

// ** Utils
import { formatDate, initialOf, readingMinutes } from 'src/views/site/storyText'
import {
  MAROON,
  GOLD,
  CHARCOAL,
  WHITE,
  MUTED,
  RULE,
  displayFont,
  bodyFont,
  labelFont,
  splitDropCap,
  DropCap
} from 'src/views/site/magazine/design'

export const PAGE_W = 560
export const PAGE_H = 784

// The page is a 12-column grid inside 40px margins: 480px wide, 16px gutters.
const MARGIN = 40
const GUTTER = 16
const COL = (PAGE_W - 2 * MARGIN - 11 * GUTTER) / 12
const cols = n => n * COL + (n - 1) * GUTTER

// Pieces shorter than this go on the short pieces' card pages (when there are at least two of them).
const SHORT_WORDS = 400
const CARDS_PER_PAGE = 6

const LOGO = '/images/logos/hinnah-logo.png'
const fill = { position: 'absolute', inset: 0, width: '100%', height: '100%' }
const clamp = lines => ({
  display: '-webkit-box',
  WebkitLineClamp: lines,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden'
})

const sectionOf = (article, lang) => (lang === 'en' ? article.sectionNameEn : article.sectionNameAr) || ''

// A picture that always fills its frame, or a maroon field with the first letter when there is none.
const Picture = ({ src, label, sx }) =>
  src ? (
    <Box component='img' src={src} alt='' sx={{ ...fill, objectFit: 'cover', ...sx }} />
  ) : (
    <Box
      sx={{
        ...fill,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: `linear-gradient(135deg, ${MAROON}, #3B0815)`,
        color: 'rgba(255,255,255,.85)',
        fontFamily: displayFont('ar'),
        fontSize: 120,
        ...sx
      }}
    >
      {initialOf(label)}
    </Box>
  )

const Page = ({ children, sx }) => (
  <Box sx={{ position: 'relative', width: PAGE_W, height: PAGE_H, overflow: 'hidden', bgcolor: WHITE, ...sx }}>
    {children}
  </Box>
)

// The standard footer of every inner page: the logo, the section (or the page's name) and the page number.
const Footer = ({ n, label, lang }) => (
  <Box
    sx={{
      position: 'absolute',
      bottom: 0,
      insetInline: `${MARGIN}px`,
      height: 52,
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      borderTop: `1px solid ${RULE}`,
      fontFamily: labelFont(lang),
      fontSize: 12,
      color: MUTED,
      bgcolor: WHITE
    }}
  >
    <Box component='img' src={LOGO} alt='' sx={{ height: 24 }} />
    <Box sx={{ flex: 1, minWidth: 0, textAlign: 'center', letterSpacing: 1, ...clamp(1) }}>{label}</Box>
    <Box sx={{ fontFamily: displayFont('en'), fontSize: 16, fontWeight: 700, color: MAROON, minWidth: 24 }}>{n}</Box>
  </Box>
)

// A small gold heading over a short gold rule.
const Kicker = ({ children, lang, sx }) => (
  <Box sx={{ mb: '14px', ...sx }}>
    <Box sx={{ fontFamily: labelFont(lang), fontSize: 13, fontWeight: 600, letterSpacing: 2, color: GOLD }}>
      {children}
    </Box>
    <Box sx={{ width: 44, height: 3, bgcolor: GOLD, mt: '8px' }} />
  </Box>
)

// The cover: the logo at the top centre with the issue number and date, one large picture with room around the
// texts, then a single large maroon headline in the lower third and two or three cover lines.
const CoverPage = ({ issue, articles, t, lang }) => {
  const title = lang === 'en' ? issue.titleEn : issue.titleAr
  const theme = lang === 'en' ? issue.themeEn : issue.themeAr
  const lines = articles.slice(0, 3).map(article => article.title)

  return (
    <Page>
      <Box sx={{ position: 'absolute', top: 26, insetInline: 0, textAlign: 'center' }}>
        <Box component='img' src={LOGO} alt={t('magazine.masthead')} sx={{ height: 96 }} />
        <Box
          sx={{
            mt: '10px',
            mx: `${MARGIN}px`,
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            fontFamily: labelFont(lang),
            fontSize: 13,
            letterSpacing: 1.5,
            color: CHARCOAL
          }}
        >
          <Box sx={{ flex: 1, height: '1px', bgcolor: GOLD }} />
          <Box component='span' sx={{ fontWeight: 700, color: MAROON }}>
            {t('magazine.issue', { number: issue.number })}
          </Box>
          <Box component='span' sx={{ color: GOLD }}>
            ◆
          </Box>
          <Box component='span'>{formatDate(issue.publishedAt, lang)}</Box>
          <Box sx={{ flex: 1, height: '1px', bgcolor: GOLD }} />
        </Box>
      </Box>
      <Box sx={{ position: 'absolute', top: 172, insetInline: 0, height: 384, bgcolor: '#2a1520' }}>
        <Picture src={issue.coverUrl} label={title} />
      </Box>
      <Box sx={{ position: 'absolute', top: 576, insetInline: `${MARGIN}px`, textAlign: 'center' }}>
        <Box
          sx={{
            fontFamily: displayFont(lang),
            fontWeight: 700,
            fontSize: 44,
            lineHeight: 1.25,
            color: MAROON,
            ...clamp(2)
          }}
        >
          {theme || title}
        </Box>
        {lines.length ? (
          <Box
            sx={{
              mt: '14px',
              fontFamily: bodyFont(lang),
              fontSize: 14.5,
              lineHeight: 1.7,
              color: CHARCOAL,
              ...clamp(2)
            }}
          >
            {lines.map((line, i) => (
              <Box component='span' key={i}>
                {i ? (
                  <Box component='span' sx={{ color: GOLD, mx: '8px' }}>
                    ●
                  </Box>
                ) : null}
                {line}
              </Box>
            ))}
          </Box>
        ) : null}
      </Box>
    </Page>
  )
}

const ColophonPage = ({ issue, articles, t, lang, n }) => {
  const authors = [...new Set(articles.map(article => article.authorName).filter(Boolean))]
  const title = lang === 'en' ? issue.titleEn : issue.titleAr

  return (
    <Page sx={{ px: `${MARGIN + 16}px`, pt: '96px' }}>
      <Kicker lang={lang}>{t('magazine.issue', { number: issue.number })}</Kicker>
      <Box sx={{ fontFamily: displayFont(lang), fontWeight: 700, fontSize: 40, color: MAROON, mb: '10px' }}>
        {t('magazine.colophon')}
      </Box>
      <Box sx={{ fontFamily: labelFont(lang), fontSize: 14.5, color: MUTED, mb: '34px' }}>
        {title} · {formatDate(issue.publishedAt, lang)} · {t('magazine.count', { count: articles.length })}
      </Box>
      <Box
        sx={{ fontFamily: labelFont(lang), fontSize: 13, fontWeight: 600, letterSpacing: 2, color: GOLD, mb: '10px' }}
      >
        {t('magazine.writers')}
      </Box>
      <Box sx={{ fontFamily: bodyFont(lang), fontSize: 18, lineHeight: 2, color: CHARCOAL, ...clamp(6) }}>
        {authors.join(' · ')}
      </Box>
      <Box
        sx={{
          mt: '40px',
          pt: '22px',
          borderTop: `1px solid ${RULE}`,
          fontFamily: bodyFont(lang),
          fontSize: 17,
          lineHeight: 2,
          color: MUTED
        }}
      >
        {t('magazine.about')}
      </Box>
      <Footer n={n} label={t('magazine.colophon')} lang={lang} />
    </Page>
  )
}

// The contents in two columns: a narrow one for the sections and a wide one for the titles, their summaries and
// their page numbers in gold, each opening its page.
const ContentsPage = ({ articles, t, lang, pageOf, goTo, number, n }) => {
  const groups = []
  articles.forEach(article => {
    const section = sectionOf(article, lang) || t('magazine.otherSection')
    const group = groups.find(g => g.section === section)
    group ? group.items.push(article) : groups.push({ section, items: [article] })
  })
  const compact = articles.length > 6

  return (
    <Page sx={{ px: `${MARGIN}px`, pt: '56px' }}>
      <Kicker lang={lang}>{t('magazine.issue', { number })}</Kicker>
      <Box sx={{ fontFamily: displayFont(lang), fontWeight: 700, fontSize: 42, color: MAROON, mb: '22px' }}>
        {t('magazine.contents')}
      </Box>
      <Box sx={{ borderTop: `2px solid ${MAROON}`, maxHeight: 560, overflow: 'hidden' }}>
        {groups.map(group => (
          <Box
            key={group.section}
            sx={{ display: 'flex', gap: `${GUTTER}px`, py: '10px', borderBottom: `1px solid ${RULE}` }}
          >
            <Box
              sx={{
                width: cols(3),
                flexShrink: 0,
                pt: '4px',
                fontFamily: displayFont(lang),
                fontWeight: 700,
                fontSize: 17,
                lineHeight: 1.35,
                color: MAROON
              }}
            >
              {group.section}
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              {group.items.map(article => {
                const page = pageOf(article.id)

                return (
                  <Box
                    key={article.id}
                    role='button'
                    tabIndex={0}
                    onClick={() => goTo(page)}
                    onKeyDown={e => e.key === 'Enter' && goTo(page)}
                    sx={{
                      display: 'flex',
                      gap: '12px',
                      py: compact ? '4px' : '6px',
                      cursor: 'pointer',
                      '&:hover .t': { color: MAROON }
                    }}
                  >
                    <Box
                      sx={{
                        width: 30,
                        flexShrink: 0,
                        fontFamily: displayFont('en'),
                        fontWeight: 700,
                        fontSize: 20,
                        lineHeight: 1.3,
                        color: GOLD
                      }}
                    >
                      {String(page + 1).padStart(2, '0')}
                    </Box>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Box
                        className='t'
                        sx={{
                          fontFamily: displayFont(article.language),
                          fontWeight: 700,
                          fontSize: 16.5,
                          lineHeight: 1.45,
                          color: CHARCOAL,
                          ...clamp(2)
                        }}
                      >
                        {article.title}
                      </Box>
                      {!compact && article.summary ? (
                        <Box
                          sx={{
                            fontFamily: bodyFont(article.language),
                            fontSize: 12.5,
                            lineHeight: 1.6,
                            color: MUTED,
                            mt: '2px',
                            ...clamp(2)
                          }}
                        >
                          {article.summary}
                        </Box>
                      ) : null}
                      <Box sx={{ fontFamily: labelFont(lang), fontSize: 11.5, color: MUTED, mt: '2px' }}>
                        {article.authorName}
                      </Box>
                    </Box>
                  </Box>
                )
              })}
            </Box>
          </Box>
        ))}
      </Box>
      <Footer n={n} label={t('magazine.contents')} lang={lang} />
    </Page>
  )
}

// A feature's first page: its picture over the top half, then the section, a large headline and the standfirst.
const OpenerPage = ({ article, lang, n }) => {
  const section = sectionOf(article, lang)
  const dir = article.language === 'en' ? 'ltr' : 'rtl'

  return (
    <Page>
      <Box sx={{ position: 'absolute', top: 0, insetInline: 0, height: 372 }}>
        <Picture src={article.coverUrl} label={article.title} />
      </Box>
      <Box dir={dir} sx={{ position: 'absolute', top: 372, insetInline: 0, bottom: 52, px: `${MARGIN}px`, pt: '26px' }}>
        {section ? <Kicker lang={article.language}>{section}</Kicker> : null}
        <Box
          sx={{
            fontFamily: displayFont(article.language),
            fontWeight: 700,
            fontSize: 34,
            lineHeight: 1.3,
            color: MAROON,
            ...clamp(3)
          }}
        >
          {article.title}
        </Box>
        {article.summary ? (
          <Box
            sx={{
              mt: '12px',
              fontFamily: bodyFont(article.language),
              fontWeight: 400,
              fontSize: 16.5,
              lineHeight: 1.75,
              color: MUTED,
              ...clamp(section ? 3 : 4)
            }}
          >
            {article.summary}
          </Box>
        ) : null}
      </Box>
      <Footer n={n} label={section} lang={lang} />
    </Page>
  )
}

// A feature's text: eight columns of text opening with a drop cap, and a four-column margin for the writer and a
// pull quote in a gold frame.
const TextPage = ({ article, t, lang, n }) => {
  const dir = article.language === 'en' ? 'ltr' : 'rtl'
  const paragraphs = (article.excerpt || '').split(/\n\s*\n/).filter(Boolean)
  const drop = paragraphs.length ? splitDropCap(paragraphs[0], article.language) : null

  return (
    <Page sx={{ px: `${MARGIN}px`, pt: '52px' }}>
      <Box dir={dir} sx={{ display: 'flex', gap: `${GUTTER}px`, height: 600 }}>
        <Box sx={{ width: cols(8), flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              overflow: 'hidden',
              fontFamily: bodyFont(article.language),
              fontSize: 15.5,
              lineHeight: 1.95,
              color: CHARCOAL,
              textAlign: 'justify',
              maskImage: 'linear-gradient(180deg, #000 80%, transparent 100%)',
              WebkitMaskImage: 'linear-gradient(180deg, #000 80%, transparent 100%)'
            }}
          >
            {paragraphs.map((paragraph, i) => (
              <Box key={i} sx={{ mb: '12px', whiteSpace: 'pre-line' }}>
                {i === 0 && drop ? (
                  <>
                    <DropCap letter={drop.first} lang={article.language} lines={3} lineHeight={1.95} />
                    {drop.rest}
                  </>
                ) : (
                  paragraph
                )}
              </Box>
            ))}
          </Box>
          <Box
            component={Link}
            href={`/stories/${article.id}`}
            sx={{
              alignSelf: 'flex-start',
              mt: '18px',
              px: '24px',
              py: '11px',
              borderRadius: '99px',
              bgcolor: MAROON,
              color: WHITE,
              fontFamily: labelFont(lang),
              fontSize: 14.5,
              textDecoration: 'none',
              '&:hover': { bgcolor: CHARCOAL }
            }}
          >
            {t('magazine.read')}
          </Box>
        </Box>
        <Box sx={{ width: cols(4), flexShrink: 0, pt: '6px' }}>
          <Avatar src={article.authorAvatarUrl || undefined} sx={{ width: 54, height: 54, bgcolor: MAROON }}>
            {initialOf(article.authorName)}
          </Avatar>
          <Box
            sx={{
              mt: '10px',
              fontFamily: displayFont(article.language),
              fontWeight: 700,
              fontSize: 16,
              color: CHARCOAL
            }}
          >
            {article.authorName}
          </Box>
          <Box sx={{ fontFamily: labelFont(lang), fontSize: 12, color: MUTED, mt: '2px' }}>
            {t('site.story.minutes', { count: readingMinutes(article.wordCount) })}
          </Box>
          {article.pullQuote ? (
            <Box
              sx={{
                mt: '30px',
                p: '16px',
                pt: '8px',
                border: `2px solid ${GOLD}`,
                bgcolor: '#FBF6EC',
                fontFamily: displayFont(article.language),
                fontSize: 16,
                lineHeight: 1.6,
                color: MAROON
              }}
            >
              <Box sx={{ fontFamily: displayFont('en'), fontSize: 54, lineHeight: 0.9, color: GOLD, height: 34 }}>
                “
              </Box>
              <Box sx={clamp(9)}>{article.pullQuote}</Box>
            </Box>
          ) : null}
        </Box>
      </Box>
      <Footer n={n} label={sectionOf(article, lang)} lang={lang} />
    </Page>
  )
}

// The short pieces (experiences and initiatives): cards on three columns, each with a square picture, a title,
// a three-line summary and a link to the full piece.
const CardsPage = ({ articles, t, lang, n, first }) => (
  <Page sx={{ px: `${MARGIN}px`, pt: '52px' }}>
    {first ? (
      <>
        <Kicker lang={lang}>{t('magazine.snapshots.kicker')}</Kicker>
        <Box sx={{ fontFamily: displayFont(lang), fontWeight: 700, fontSize: 32, color: MAROON, mb: '20px' }}>
          {t('magazine.snapshots.title')}
        </Box>
      </>
    ) : (
      <Box sx={{ height: 24 }} />
    )}
    <Box
      sx={{ display: 'grid', gridTemplateColumns: `repeat(3, ${cols(4)}px)`, columnGap: `${GUTTER}px`, rowGap: '22px' }}
    >
      {articles.map(article => (
        <Box
          key={article.id}
          component={Link}
          href={`/stories/${article.id}`}
          dir={article.language === 'en' ? 'ltr' : 'rtl'}
          sx={{ display: 'block', textDecoration: 'none', color: 'inherit', '&:hover .t': { color: MAROON } }}
        >
          <Box sx={{ position: 'relative', width: cols(4), height: cols(4), bgcolor: RULE }}>
            <Picture src={article.coverUrl} label={article.title} sx={{ fontSize: 56 }} />
          </Box>
          <Box
            className='t'
            sx={{
              mt: '8px',
              fontFamily: displayFont(article.language),
              fontWeight: 700,
              fontSize: 14.5,
              lineHeight: 1.4,
              color: CHARCOAL,
              ...clamp(2)
            }}
          >
            {article.title}
          </Box>
          <Box
            sx={{
              mt: '4px',
              fontFamily: bodyFont(article.language),
              fontSize: 12,
              lineHeight: 1.65,
              color: MUTED,
              ...clamp(3)
            }}
          >
            {article.summary || article.excerpt}
          </Box>
        </Box>
      ))}
    </Box>
    <Footer n={n} label={t('magazine.snapshots.title')} lang={lang} />
  </Page>
)

// Fills the spread when the pages before the back cover are an odd number.
const NotesPage = ({ t, lang, n }) => (
  <Page sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', px: '70px' }}>
    <Box component='img' src={LOGO} alt='' sx={{ height: 120 }} />
    <Box sx={{ width: 60, height: 3, bgcolor: GOLD, my: '30px' }} />
    <Box sx={{ fontFamily: bodyFont(lang), fontSize: 18, lineHeight: 2, color: MUTED, textAlign: 'center' }}>
      {t('magazine.about')}
    </Box>
    <Footer n={n} label={t('magazine.tagline')} lang={lang} />
  </Page>
)

const BackCover = ({ t, lang, nextIssue }) => (
  <Box
    sx={{
      position: 'relative',
      width: PAGE_W,
      height: PAGE_H,
      bgcolor: MAROON,
      color: WHITE,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      textAlign: 'center',
      px: '60px'
    }}
  >
    <Box
      component='img'
      src={LOGO}
      alt={t('magazine.masthead')}
      sx={{ height: 130, filter: 'brightness(0) invert(1)' }}
    />
    <Box sx={{ fontFamily: labelFont(lang), fontSize: 14, letterSpacing: 3, color: GOLD, mt: '18px' }}>
      {t('magazine.tagline')}
    </Box>
    <Box sx={{ width: 60, height: 3, bgcolor: GOLD, my: '34px' }} />
    <Box sx={{ fontFamily: displayFont(lang), fontSize: 24, lineHeight: 1.8, color: 'rgba(255,255,255,.92)' }}>
      {t('magazine.thanks')}
    </Box>
    <Box sx={{ display: 'flex', gap: '12px', mt: '40px', flexWrap: 'wrap', justifyContent: 'center' }}>
      <Box
        component={Link}
        href='/magazine'
        sx={{
          px: '24px',
          py: '11px',
          borderRadius: '99px',
          border: '1px solid rgba(255,255,255,.6)',
          color: WHITE,
          fontFamily: labelFont(lang),
          fontSize: 14.5,
          textDecoration: 'none',
          '&:hover': { bgcolor: 'rgba(255,255,255,.12)' }
        }}
      >
        {t('magazine.allIssues')}
      </Box>
      {nextIssue ? (
        <Box
          component={Link}
          href={`/magazine/${nextIssue}`}
          sx={{
            px: '24px',
            py: '11px',
            borderRadius: '99px',
            bgcolor: GOLD,
            color: CHARCOAL,
            fontFamily: labelFont(lang),
            fontSize: 14.5,
            fontWeight: 600,
            textDecoration: 'none'
          }}
        >
          {t('magazine.nextIssue', { number: nextIssue })}
        </Box>
      ) : null}
    </Box>
  </Box>
)

// Which articles are features (a spread each) and which are short pieces (cards). The first article always opens
// as a feature; short pieces get cards only when there are at least two of them.
const splitArticles = articles => {
  const short = articles.filter((article, i) => i > 0 && (article.wordCount || 0) < SHORT_WORDS)
  const cards = short.length >= 2 ? short : []

  return { features: articles.filter(article => !cards.includes(article)), cards }
}

// 0 cover, 1 colophon, 2 contents, then a spread per feature (its opener on an odd page, the left page of a
// spread, facing its text), the card pages, a notes page when needed and the back cover.
export const buildPages = ({ issue, t, lang, goTo, nextIssue }) => {
  const articles = issue.articles
  const { features, cards } = splitArticles(articles)
  const start = {}
  features.forEach((article, i) => (start[article.id] = 3 + i * 2))
  const cardPages = []
  for (let i = 0; i < cards.length; i += CARDS_PER_PAGE) cardPages.push(cards.slice(i, i + CARDS_PER_PAGE))
  cardPages.forEach((group, p) => group.forEach(article => (start[article.id] = 3 + features.length * 2 + p)))
  const pageOf = id => start[id] ?? 2

  const pages = [
    <CoverPage key='cover' issue={issue} articles={articles} t={t} lang={lang} />,
    <ColophonPage key='colophon' issue={issue} articles={articles} t={t} lang={lang} n={2} />,
    <ContentsPage
      key='contents'
      articles={articles}
      t={t}
      lang={lang}
      number={issue.number}
      pageOf={pageOf}
      goTo={goTo}
      n={3}
    />
  ]
  features.forEach(article => {
    const n = pages.length + 1
    pages.push(<OpenerPage key={`${article.id}-a`} article={article} lang={lang} n={n} />)
    pages.push(<TextPage key={`${article.id}-b`} article={article} t={t} lang={lang} n={n + 1} />)
  })
  cardPages.forEach((group, p) =>
    pages.push(<CardsPage key={`cards-${p}`} articles={group} t={t} lang={lang} n={pages.length + 1} first={p === 0} />)
  )
  if (pages.length % 2 === 0) pages.push(<NotesPage key='notes' t={t} lang={lang} n={pages.length + 1} />)
  pages.push(<BackCover key='back' t={t} lang={lang} nextIssue={nextIssue} />)

  return pages
}

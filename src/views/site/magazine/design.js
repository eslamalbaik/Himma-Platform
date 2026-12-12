// Hinnah's magazine design system (owner's guide "HINNA Editorial Design System", 2026-12-12): the brand colours
// taken from the logo, the display and body fonts of each language, and the drop cap. Used by the issue's pages
// (IssuePages.js), the shelf of covers and the article page. Fonts load in src/pages/_document.js.

// ** MUI Imports
import Box from '@mui/material/Box'

export const MAROON = '#6B0F26' // headings, logo, drop caps, progress bar
export const GOLD = '#C5A059' // pull quotes, contents numbers, ornamental rules
export const CHARCOAL = '#1A1A1A' // body text, softer on the eye than pure black
export const WHITE = '#FFFFFF' // page backgrounds and negative space
export const MUTED = '#6E6862'
export const RULE = '#E6DFD3'

// The maroon for text on the site's own pages, which follow the reader's day or night mode: on a dark page it is
// lightened so it stays readable.
export const maroonInk = theme => (theme.palette.mode === 'dark' ? '#E4A3B2' : MAROON)

// Headlines: Amiri (Arabic) or Playfair Display (English). Body: Noto Naskh Arabic or Source Serif 4.
export const displayFont = lang =>
  lang === 'en'
    ? '"Playfair Display", Georgia, "Times New Roman", serif'
    : 'Amiri, "Noto Naskh Arabic", "Traditional Arabic", serif'
export const bodyFont = lang =>
  lang === 'en'
    ? '"Source Serif 4", Georgia, "Times New Roman", serif'
    : '"Noto Naskh Arabic", "IBM Plex Sans Arabic", serif'
export const labelFont = lang =>
  lang === 'en' ? '"Public Sans", "Segoe UI", sans-serif' : '"IBM Plex Sans Arabic", "Segoe UI", Tahoma, sans-serif'

// Arabic letters that never join the letter after them: a drop cap of one of these needs no joiner.
const NON_JOINING = 'ءآأؤإاٱةدذرزوى'
const MARKS = /^[ً-ٰٟ]+/
const ZWJ = '‍'

// Splits a paragraph into its first letter (with its diacritics) and the rest. Arabic letters join their
// neighbours, so a joining letter gets a zero-width joiner on both sides: the big letter keeps its initial
// form and the next one its connected form.
export const splitDropCap = (text, lang) => {
  const match = (text || '').match(/^\p{L}/u)
  if (!match) return null
  let first = match[0]
  let rest = text.slice(first.length)
  const marks = rest.match(MARKS)
  if (marks) {
    first += marks[0]
    rest = rest.slice(marks[0].length)
  }
  if (lang !== 'en' && /^[ؠ-ي]/.test(first) && !NON_JOINING.includes(first[0]) && /^[ؠ-ي]/.test(rest)) {
    return { first: first + ZWJ, rest: ZWJ + rest }
  }

  return { first, rest }
}

// The big first letter, floated over `lines` lines of text in the brand's maroon.
export const DropCap = ({ letter, lang, lines = 3, lineHeight = 2, color = MAROON }) => (
  <Box
    component='span'
    aria-hidden='true'
    sx={{
      float: 'inline-start',
      fontFamily: displayFont(lang),
      fontWeight: 700,
      color,
      fontSize: `${lines * lineHeight * 0.95}em`,
      lineHeight: lang === 'en' ? 0.82 : 1,
      marginInlineEnd: '0.12em',
      marginTop: lang === 'en' ? '0.08em' : '-0.05em'
    }}
  >
    {letter}
  </Box>
)

// A story's text, block by block (paragraphs, subheadings and quotes; see toBlocks in storyText.js), set after the
// magazine's design system (design.js): the first paragraph opens with a maroon drop cap, quotes are pull quotes in
// a gold frame, subheadings use the headline font. `scale` is the reader's text size (the article's reading tools).

// ** MUI Imports
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

// ** Utils
import { serifFont, toBlocks, videoEmbed, ink } from 'src/views/site/storyText'
import StoryInline from 'src/views/site/StoryInline'
import { GOLD, DropCap, displayFont, maroonInk, splitDropCap } from 'src/views/site/magazine/design'

const StoryBody = ({ body, language, scale = 1 }) => {
  const font = serifFont(language)
  const blocks = toBlocks(body)

  // The drop cap opens the text: the first block, when it is a paragraph that starts with a letter.
  const drop = blocks[0]?.type === 'paragraph' ? splitDropCap(blocks[0].text, language) : null

  return blocks.map((block, i) => {
    if (block.type === 'image') {
      return (
        <Box key={i} component='figure' sx={{ m: 0, my: 8 }}>
          <Box
            component='img'
            src={block.url}
            alt={block.alt}
            loading='lazy'
            sx={{ width: '100%', display: 'block' }}
          />
          {block.alt ? (
            <Typography variant='body2' sx={{ color: 'text.secondary', textAlign: 'center', mt: 2 }}>
              {block.alt}
            </Typography>
          ) : null}
        </Box>
      )
    }
    if (block.type === 'video') {
      return (
        <Box key={i} sx={{ my: 8, position: 'relative', pt: '56.25%' }}>
          <Box
            component='iframe'
            src={videoEmbed(block.url)}
            title='video'
            loading='lazy'
            allow='accelerometer; encrypted-media; picture-in-picture; fullscreen'
            allowFullScreen
            referrerPolicy='strict-origin-when-cross-origin'
            sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
          />
        </Box>
      )
    }
    if (block.type === 'heading') {
      return (
        <Typography
          key={i}
          component='h2'
          sx={{
            fontFamily: displayFont(language),
            fontWeight: 700,
            fontSize: `${1.65 * scale}rem`,
            color: maroonInk,
            mt: 10,
            mb: 2
          }}
        >
          <StoryInline text={block.text} />
        </Typography>
      )
    }
    if (block.type === 'quote') {
      return (
        <Box
          key={i}
          component='blockquote'
          sx={{
            position: 'relative',
            m: 0,
            my: 10,
            px: { xs: 5, md: 8 },
            pt: 9,
            pb: 6,
            border: `2px solid ${GOLD}`,
            backgroundColor: theme => (theme.palette.mode === 'light' ? '#FBF6EC' : 'rgba(197,160,89,.08)'),
            fontFamily: displayFont(language),
            fontStyle: language === 'en' ? 'italic' : 'normal',
            fontSize: `${1.4 * scale}rem`,
            lineHeight: 1.7,
            color: maroonInk,
            whiteSpace: 'pre-line'
          }}
        >
          <Box
            component='span'
            aria-hidden='true'
            sx={{
              position: 'absolute',
              top: 4,
              insetInlineStart: 18,
              fontFamily: displayFont('en'),
              fontStyle: 'normal',
              fontSize: '4.5rem',
              lineHeight: 1,
              color: GOLD
            }}
          >
            “
          </Box>
          <StoryInline text={block.text} />
        </Box>
      )
    }

    return (
      <Typography
        key={i}
        sx={{
          fontFamily: font,
          fontSize: { xs: `${1.125 * scale}rem`, md: `${1.25 * scale}rem` },
          lineHeight: language === 'en' ? 1.65 : 1.95,
          color: ink,
          mt: 7,
          whiteSpace: 'pre-line',
          '&::after': i === 0 && drop ? { content: '""', display: 'block', clear: 'both' } : undefined
        }}
      >
        {i === 0 && drop ? (
          <>
            <DropCap
              letter={drop.first}
              lang={language}
              lines={3}
              lineHeight={language === 'en' ? 1.65 : 1.95}
              color={maroonInk}
            />
            <StoryInline text={drop.rest} />
          </>
        ) : (
          <StoryInline text={block.text} />
        )}
      </Typography>
    )
  })
}

export default StoryBody

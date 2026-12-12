// The card that closes an article (magazine design system, digital reading): the writer's photo, a few words about
// them and a follow button, then the next article of the same issue (or the way back to the issue).

// ** Next Import
import Link from 'next/link'

// ** MUI Imports
import Box from '@mui/material/Box'
import Avatar from '@mui/material/Avatar'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Components
import Icon from 'src/@core/components/icon'
import FollowButton from 'src/views/site/FollowButton'
import VerifiedBadge from 'src/views/site/VerifiedBadge'

// ** Utils
import { initialOf } from 'src/views/site/storyText'
import { GOLD, MAROON, displayFont, maroonInk } from 'src/views/site/magazine/design'

const ClosingCard = ({ story, following, onFollow }) => {
  const { t } = useTranslation()
  const next = story.nextInIssue

  return (
    <Box component='aside' sx={{ mt: 14, borderTop: `3px solid ${MAROON}` }}>
      <Box sx={{ display: 'flex', gap: 4, alignItems: 'flex-start', pt: 6 }}>
        <Avatar src={story.authorAvatarUrl || undefined} sx={{ width: 72, height: 72, bgcolor: MAROON, fontSize: 28 }}>
          {initialOf(story.authorName)}
        </Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant='body2' sx={{ color: GOLD, fontWeight: 600, letterSpacing: 1 }}>
            {t('site.story.closing.writer')}
          </Typography>
          <Typography
            sx={{ fontFamily: displayFont(story.language), fontWeight: 700, fontSize: '1.35rem', color: maroonInk }}
          >
            {story.authorHandle ? (
              <Box component={Link} href={`/u/${story.authorHandle}`} sx={{ color: 'inherit', textDecoration: 'none' }}>
                {story.authorName}
              </Box>
            ) : (
              story.authorName
            )}
            <VerifiedBadge verified={story.authorVerified} />
          </Typography>
          {story.authorBio ? (
            <Typography sx={{ color: 'text.secondary', mt: 1, lineHeight: 1.8, whiteSpace: 'pre-line' }}>
              {story.authorBio}
            </Typography>
          ) : null}
        </Box>
        {story.authorHandle ? (
          <FollowButton size='small' type='person' id={story.authorHandle} following={following} onChange={onFollow} />
        ) : null}
      </Box>

      {next || story.issueNumber ? (
        <Box
          component={Link}
          href={next ? `/stories/${next.id}` : `/magazine/${story.issueNumber}`}
          sx={{
            mt: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            p: 4,
            border: `1px solid ${GOLD}`,
            color: 'inherit',
            textDecoration: 'none',
            transition: 'background-color .2s',
            '&:hover': { backgroundColor: 'action.hover' }
          }}
        >
          {next?.coverUrl ? (
            <Box component='img' src={next.coverUrl} alt='' sx={{ width: 84, height: 84, objectFit: 'cover' }} />
          ) : null}
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant='body2' sx={{ color: GOLD, fontWeight: 600, letterSpacing: 1 }}>
              {t(next ? 'site.story.closing.next' : 'site.story.closing.backToIssue', { number: story.issueNumber })}
            </Typography>
            {next ? (
              <Typography
                sx={{ fontFamily: displayFont(story.language), fontWeight: 700, fontSize: '1.2rem', color: maroonInk }}
              >
                {next.title}
              </Typography>
            ) : null}
          </Box>
          <Box
            sx={{
              color: maroonInk,
              display: 'flex',
              transform: theme => (theme.direction === 'rtl' ? 'scaleX(-1)' : 'none')
            }}
          >
            <Icon icon='tabler:arrow-narrow-right' fontSize='1.6rem' />
          </Box>
        </Box>
      ) : null}
    </Box>
  )
}

export default ClosingCard

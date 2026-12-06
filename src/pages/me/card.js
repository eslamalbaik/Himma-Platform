// A member's own membership cards (`GET /api/me/cards`): each card with its QR code, what it allows and where it was
// used. A card is issued, suspended and renewed by the platform team. Under each card the holder manages their own
// branch of the membership tree: they add sub-members (who can add their own), edit and move them, and export it.

// ** React Imports
import { useEffect, useState } from 'react'

// ** MUI Imports
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import Skeleton from '@mui/material/Skeleton'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import axios from 'axios'
import { useTranslation } from 'react-i18next'

// ** Components
import SiteShell from 'src/views/site/SiteShell'
import MembershipCardVisual from 'src/views/admin/memberships/MembershipCardVisual'
import MembershipTree from 'src/views/admin/memberships/MembershipTree'
import { formatDateTime } from 'src/views/admin/memberships/helpers'

const MyCardPage = () => {
  const { t, i18n } = useTranslation()
  const lang = i18n.language === 'en' ? 'en' : 'ar'
  const [cards, setCards] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    axios
      .get('/api/me/cards')
      .then(({ data }) => setCards(data.data))
      .catch(() => setFailed(true))
  }, [])

  return (
    <SiteShell title={t('membership.mine.title')}>
      <Box sx={{ maxWidth: 760, mx: 'auto', px: 4, py: 8 }}>
        <Typography component='h1' sx={{ fontWeight: 700, fontSize: '2rem', mb: 2 }}>
          {t('membership.mine.title')}
        </Typography>
        <Typography sx={{ color: 'text.secondary', mb: 6 }}>{t('membership.mine.subtitle')}</Typography>
        {failed ? <Alert severity='error'>{t('errors.network_error')}</Alert> : null}
        {!cards && !failed ? <Skeleton variant='rounded' height={200} sx={{ borderRadius: 3 }} /> : null}
        {cards && cards.length === 0 ? <Alert severity='info'>{t('membership.mine.empty')}</Alert> : null}
        {(cards || []).map(card => (
          <Box key={card.id} sx={{ mb: 10 }}>
            <MembershipCardVisual card={card} />
            {card.level === 'sub' ? (
              <Typography variant='body2' sx={{ color: 'text.secondary', mt: 3 }}>
                {t('membership.tree.mine.subOf')}
                {card.relationship ? ` (${t(`membership.tree.relationship.${card.relationship}`)})` : ''}
              </Typography>
            ) : null}
            <Typography sx={{ fontWeight: 700, mt: 5, mb: 2 }}>{t('membership.capabilities')}</Typography>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
              {card.capabilities.map(capability => (
                <Chip key={capability} label={t(`membership.capability.${capability}`)} />
              ))}
            </Box>
            <Typography sx={{ fontWeight: 700, mt: 5, mb: 1 }}>{t('membership.tree.mine.title')}</Typography>
            <Typography variant='body2' sx={{ color: 'text.secondary', mb: 3 }}>
              {t('membership.tree.mine.help')}
            </Typography>
            <MembershipTree api='/api/me/cards' cardId={card.id} />
            <Typography sx={{ fontWeight: 700, mt: 5, mb: 2 }}>{t('membership.history')}</Typography>
            {card.history.length === 0 ? (
              <Typography sx={{ color: 'text.secondary' }}>{t('membership.noHistory')}</Typography>
            ) : (
              card.history.map((line, index) => (
                <Box
                  key={index}
                  sx={{ display: 'flex', gap: 3, py: 1.5, borderBottom: theme => `1px solid ${theme.palette.divider}` }}
                >
                  <Typography variant='body2' sx={{ flex: 1 }}>
                    {t(`membership.log.${line.kind}`)}
                    {line.targetTitle ? ` — ${line.targetTitle}` : ''}
                  </Typography>
                  <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    {formatDateTime(line.createdAt, lang)}
                  </Typography>
                </Box>
              ))
            )}
          </Box>
        ))}
      </Box>
    </SiteShell>
  )
}

MyCardPage.getLayout = page => page
MyCardPage.acl = { action: 'read', subject: 'profile' }

export default MyCardPage

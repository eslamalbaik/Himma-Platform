// The page a membership card's QR code opens (no sign-in): is the card valid, what kind is it, until when and what
// it allows. No name and no email are shown. Data: GET /api/public/membership/{code}.

// ** React Imports
import { useEffect, useState } from 'react'

// ** Next Import
import { useRouter } from 'next/router'

// ** MUI Imports
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import axios from 'axios'
import { useTranslation } from 'react-i18next'

// ** Components
import Icon from 'src/@core/components/icon'
import CardFrame from 'src/views/site/cards/CardFrame'
import CardMissing from 'src/views/site/cards/CardMissing'
import { TYPE_COLORS, TYPE_ICONS } from 'src/views/admin/memberships/helpers'

const MembershipCheckPage = () => {
  const { t, i18n } = useTranslation()
  const router = useRouter()
  const code = router.query.code
  const [card, setCard] = useState(null)
  const [status, setStatus] = useState('loading') // loading | ready | missing | failed

  useEffect(() => {
    if (!code) return
    setStatus('loading')
    axios
      .get(`/api/public/membership/${encodeURIComponent(code)}`)
      .then(({ data }) => {
        setCard(data.data)
        setStatus('ready')
      })
      .catch(err => setStatus(err.response?.status === 404 ? 'missing' : 'failed'))
  }, [code])

  if (status !== 'ready') return <CardMissing status={status} />

  const color = TYPE_COLORS[card.type]
  const until = new Date(card.expiresAt).toLocaleDateString(i18n.language === 'en' ? 'en-GB' : 'ar-EG')

  return (
    <CardFrame title={t(`membership.types.${card.type}`)} color={color}>
      <Box
        sx={{
          mt: 4,
          p: 6,
          borderRadius: 4,
          textAlign: 'center',
          color: '#fff',
          background: `linear-gradient(135deg, ${color} 0%, ${color}CC 100%)`
        }}
      >
        <Icon icon={TYPE_ICONS[card.type]} fontSize='3rem' />
        <Typography component='h1' sx={{ color: 'inherit', fontWeight: 700, fontSize: '1.5rem', mt: 2 }}>
          {t(`membership.types.${card.type}`)}
        </Typography>
        <Typography dir='ltr' sx={{ color: 'inherit', letterSpacing: 2, fontFamily: 'monospace', mt: 1 }}>
          {card.code}
        </Typography>
      </Box>
      <Box
        role='status'
        sx={{
          mt: 4,
          p: 4,
          borderRadius: 3,
          display: 'flex',
          alignItems: 'center',
          gap: 3,
          backgroundColor: card.valid ? 'rgba(46,125,107,0.12)' : 'rgba(211,47,47,0.1)'
        }}
      >
        <Icon
          icon={card.valid ? 'tabler:circle-check' : 'tabler:circle-x'}
          fontSize='2rem'
          color={card.valid ? '#2E7D6B' : '#D32F2F'}
        />
        <Box>
          <Typography sx={{ fontWeight: 700 }}>
            {t(card.valid ? 'membership.check.valid' : 'membership.check.invalid')}
          </Typography>
          <Typography variant='body2'>
            {t(`membership.status.${card.status}`)} · {t('membership.validUntil', { date: until })}
          </Typography>
        </Box>
      </Box>
      <Typography sx={{ fontWeight: 700, mt: 6, mb: 2 }}>{t('membership.capabilities')}</Typography>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        {card.capabilities.map(capability => (
          <Chip key={capability} label={t(`membership.capability.${capability}`)} />
        ))}
      </Box>
    </CardFrame>
  )
}

MembershipCheckPage.getLayout = page => page
MembershipCheckPage.authGuard = false

export default MembershipCheckPage

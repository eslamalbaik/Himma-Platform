// The card as its holder sees it: type, holder, code, end date and the QR code that opens its check page.

// ** React Imports
import { useEffect, useState } from 'react'

// ** MUI Imports
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import QRCode from 'qrcode'
import { useTranslation } from 'react-i18next'

// ** Custom Components
import Icon from 'src/@core/components/icon'
import { formatDate, localName, pickLang } from 'src/views/admin/billing/format'
import { STATUS_COLORS, TYPE_COLORS, TYPE_ICONS, memberUrl } from './helpers'

const MembershipCardVisual = ({ card }) => {
  const { t, i18n } = useTranslation()
  const lang = pickLang(i18n)
  const [svg, setSvg] = useState('')
  const color = TYPE_COLORS[card.type]
  const faded = !card.valid

  useEffect(() => {
    QRCode.toString(memberUrl(card.code), {
      type: 'svg',
      margin: 0,
      errorCorrectionLevel: 'M',
      color: { dark: '#1F1A14' }
    })
      .then(setSvg)
      .catch(() => setSvg(''))
  }, [card.code])

  return (
    <Box
      sx={{
        width: '100%',
        maxWidth: 440,
        borderRadius: 3,
        p: 5,
        color: '#fff',
        background: `linear-gradient(135deg, ${color} 0%, ${color}CC 100%)`,
        opacity: faded ? 0.6 : 1,
        filter: faded ? 'grayscale(0.5)' : 'none',
        boxShadow: 6
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 6 }}>
        <Icon icon={TYPE_ICONS[card.type]} fontSize='1.6rem' />
        <Typography sx={{ color: 'inherit', fontWeight: 700, flex: 1 }}>
          {t(`membership.types.${card.type}`)}
        </Typography>
        <Chip size='small' color={STATUS_COLORS[card.status]} label={t(`membership.status.${card.status}`)} />
      </Box>
      <Box sx={{ display: 'flex', gap: 4, alignItems: 'flex-end' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ color: 'inherit', fontWeight: 700, fontSize: '1.25rem', overflowWrap: 'anywhere' }}>
            {localName(card.holder, 'name', lang)}
          </Typography>
          <Typography
            dir='ltr'
            sx={{ color: 'inherit', letterSpacing: 2, mt: 2, fontFamily: 'monospace', textAlign: 'start' }}
          >
            {card.code}
          </Typography>
          <Typography variant='body2' sx={{ color: 'inherit', opacity: 0.85, mt: 2 }}>
            {t('membership.validUntil', { date: formatDate(card.expiresAt, lang) })}
          </Typography>
        </Box>
        {svg ? (
          <Box
            aria-label={t('membership.qr')}
            sx={{
              width: 96,
              height: 96,
              p: 1.5,
              borderRadius: 1.5,
              backgroundColor: '#fff',
              '& svg': { width: '100%', height: '100%' }
            }}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        ) : null}
      </Box>
    </Box>
  )
}

export default MembershipCardVisual

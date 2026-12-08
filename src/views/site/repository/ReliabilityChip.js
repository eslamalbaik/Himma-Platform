// An article's reliability (high, medium, basic), worked out on the server from four checks
// (App\Models\Article::reliability). The tooltip lists which checks it passed.

// ** MUI Imports
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import Tooltip from '@mui/material/Tooltip'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Components
import Icon from 'src/@core/components/icon'

const COLORS = { high: 'success', medium: 'info', basic: 'default' }
const ICONS = { high: 'tabler:shield-check', medium: 'tabler:shield-half', basic: 'tabler:shield' }

const ReliabilityChip = ({ reliability, size = 'small' }) => {
  const { t } = useTranslation()

  if (!reliability) return null

  const checks = Object.entries(reliability.checks || {})

  return (
    <Tooltip
      title={
        <Box sx={{ p: 0.5 }}>
          <Box sx={{ mb: 1 }}>{t('repository.reliability.explain')}</Box>
          {checks.map(([key, passed]) => (
            <Box key={key} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Icon icon={passed ? 'tabler:check' : 'tabler:minus'} fontSize={14} />
              {t(`repository.reliability.checks.${key}`)}
            </Box>
          ))}
        </Box>
      }
    >
      <Chip
        size={size}
        variant='outlined'
        color={COLORS[reliability.level]}
        icon={<Icon icon={ICONS[reliability.level]} fontSize={16} />}
        label={t(`repository.reliability.${reliability.level}`)}
        sx={{ borderRadius: 99 }}
      />
    </Tooltip>
  )
}

export default ReliabilityChip

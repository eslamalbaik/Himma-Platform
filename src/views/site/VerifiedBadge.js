// The small blue tick next to the name of a verified person or organization. Its tooltip names the badge and
// what was verified (governance document 2.0, §6): `kind` 'person' (Verified Author) or 'organization'
// (Verified Institution).

// ** MUI Imports
import Tooltip from '@mui/material/Tooltip'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Custom Components
import Icon from 'src/@core/components/icon'

const VerifiedBadge = ({ verified, kind = 'person', size = '1.1rem' }) => {
  const { t } = useTranslation()
  if (!verified) return null

  const badge = kind === 'organization' ? 'badges.verifiedInstitution' : 'badges.verifiedAuthor'

  return (
    <Tooltip
      title={
        <>
          <strong>{t(`${badge}.label`)}</strong>
          <br />
          {t(`${badge}.text`)}
        </>
      }
    >
      <span style={{ display: 'inline-flex', verticalAlign: 'middle', marginInlineStart: 4 }}>
        <Icon
          icon='tabler:rosette-discount-check-filled'
          fontSize={size}
          color='#1D9BF0'
          aria-label={t(`${badge}.label`)}
        />
      </span>
    </Tooltip>
  )
}

export default VerifiedBadge

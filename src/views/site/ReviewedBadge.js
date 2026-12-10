// The "Editorially reviewed" badge of a published article, with what it means and what it does not mean
// (governance document 2.0, §6). Separate from the writer's and the organization's verification.

// ** MUI Imports
import Chip from '@mui/material/Chip'
import Tooltip from '@mui/material/Tooltip'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Custom Components
import Icon from 'src/@core/components/icon'

const ReviewedBadge = ({ reviewed }) => {
  const { t } = useTranslation()
  if (!reviewed) return null

  return (
    <Tooltip title={t('badges.editoriallyReviewed.text')}>
      <Chip
        size='small'
        color='success'
        variant='outlined'
        icon={<Icon icon='tabler:clipboard-check' fontSize='1rem' />}
        label={t('badges.editoriallyReviewed.label')}
        sx={{ borderRadius: 99 }}
      />
    </Tooltip>
  )
}

export default ReviewedBadge

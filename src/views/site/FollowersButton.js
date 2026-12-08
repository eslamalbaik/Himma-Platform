// The followers count on a public profile; it opens the list of who follows that person or organization.

// ** React Imports
import { useState } from 'react'

// ** MUI Imports
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import IconButton from '@mui/material/IconButton'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Components
import Icon from 'src/@core/components/icon'
import FollowersList from 'src/views/site/FollowersList'

const FollowersButton = ({ type, id, count }) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  return (
    <>
      <Typography
        component='button'
        type='button'
        variant='body2'
        onClick={() => setOpen(true)}
        sx={{
          p: 0,
          border: 0,
          background: 'none',
          cursor: 'pointer',
          color: 'inherit',
          font: 'inherit',
          '&:hover': { textDecoration: 'underline' }
        }}
      >
        <b>{count}</b> {t('community.followers')}
      </Typography>
      <Dialog open={open} onClose={() => setOpen(false)} maxWidth='xs' fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          {t('community.followersTitle')}
          <IconButton aria-label={t('admin.common.close')} onClick={() => setOpen(false)}>
            <Icon icon='tabler:x' />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          {open ? <FollowersList endpoint={`/api/public/followers/${type}/${encodeURIComponent(id)}`} /> : null}
        </DialogContent>
      </Dialog>
    </>
  )
}

export default FollowersButton

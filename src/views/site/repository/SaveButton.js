// Save an article to the reader's favourites in the knowledge repository (`/api/public/repository/{id}/save`).
// Guests are sent to sign in and come back to the same page.

// ** React Imports
import { useState } from 'react'

// ** Next Import
import { useRouter } from 'next/router'

// ** MUI Imports
import Button from '@mui/material/Button'

// ** Third Party Imports
import axios from 'axios'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'

// ** Hooks
import { useAuth } from 'src/hooks/useAuth'

// ** Components
import Icon from 'src/@core/components/icon'

const SaveButton = ({ articleId, saved, onChange, size = 'small' }) => {
  const { t } = useTranslation()
  const { user } = useAuth()
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  const toggle = () => {
    if (!user) {
      router.push(`/login?returnUrl=${encodeURIComponent(router.asPath)}`)

      return
    }
    setBusy(true)
    const url = `/api/public/repository/${articleId}/save`
    const request = saved ? axios.delete(url) : axios.post(url, {})
    request
      .then(({ data }) => onChange?.(data.data.isSaved))
      .catch(err => toast.error(t(`errors.${err.response?.data?.error?.code || 'network_error'}`)))
      .finally(() => setBusy(false))
  }

  return (
    <Button
      size={size}
      variant={saved ? 'contained' : 'outlined'}
      color={saved ? 'primary' : 'secondary'}
      disabled={busy}
      onClick={toggle}
      aria-pressed={Boolean(saved)}
      startIcon={<Icon icon={saved ? 'tabler:bookmark-filled' : 'tabler:bookmark'} />}
      sx={{ borderRadius: 99 }}
    >
      {t(saved ? 'repository.saved' : 'repository.save')}
    </Button>
  )
}

export default SaveButton

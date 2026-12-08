// Who follows a member or an organization: `/api/me/followers` for the member's own list, or
// `/api/public/followers/{type}/{key}` on a public profile. Newest first, twenty at a time.

// ** React Imports
import { useCallback, useEffect, useState } from 'react'

// ** Next Import
import Link from 'next/link'

// ** MUI Imports
import Box from '@mui/material/Box'
import Avatar from '@mui/material/Avatar'
import Button from '@mui/material/Button'
import Skeleton from '@mui/material/Skeleton'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import axios from 'axios'
import { useTranslation } from 'react-i18next'

// ** Components
import FollowButton from 'src/views/site/FollowButton'
import VerifiedBadge from 'src/views/site/VerifiedBadge'
import { initialOf } from 'src/views/site/storyText'

const FollowersList = ({ endpoint }) => {
  const { t, i18n } = useTranslation()
  const [items, setItems] = useState(null)
  const [meta, setMeta] = useState(null)
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(false)

  const load = useCallback(
    page => {
      setLoading(true)
      axios
        .get(endpoint, { params: { page, perPage: 20 } })
        .then(({ data }) => {
          setItems(prev => (page === 1 ? data.data : [...(prev || []), ...data.data]))
          setMeta(data.meta)
        })
        .catch(() => setFailed(true))
        .finally(() => setLoading(false))
    },
    [endpoint]
  )

  useEffect(() => {
    setItems(null)
    load(1)
  }, [load])

  const setFollowing = (handle, isFollowing) =>
    setItems(prev => prev.map(item => (item.handle === handle ? { ...item, isFollowing } : item)))

  if (failed) return <Typography sx={{ color: 'text.secondary' }}>{t('site.feed.failed')}</Typography>
  if (items === null) return <Skeleton height={56} />
  if (!items.length) return <Typography sx={{ color: 'text.secondary' }}>{t('community.followersEmpty')}</Typography>

  return (
    <Box>
      {items.map(item => {
        const name = i18n.language === 'en' ? item.nameEn || item.nameAr : item.nameAr || item.nameEn

        return (
          <Box
            key={item.handle}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 3,
              py: 2.5,
              borderBottom: theme => `1px solid ${theme.palette.divider}`
            }}
          >
            <Avatar src={item.avatarUrl || undefined} sx={{ width: 36, height: 36, bgcolor: 'primary.main' }}>
              {initialOf(name)}
            </Avatar>
            <Box
              component={Link}
              href={`/u/${item.handle}`}
              sx={{ flex: 1, minWidth: 0, color: 'inherit', textDecoration: 'none' }}
            >
              <Typography sx={{ fontWeight: 500 }} noWrap>
                {name}
                <VerifiedBadge verified={item.verified} />
              </Typography>
              <Typography variant='body2' sx={{ color: 'text.secondary' }} dir='ltr' align='start'>
                @{item.handle}
              </Typography>
            </Box>
            {item.isSelf ? null : (
              <FollowButton
                size='small'
                type='person'
                id={item.handle}
                following={item.isFollowing}
                onChange={result => setFollowing(item.handle, result.isFollowing)}
              />
            )}
          </Box>
        )
      })}
      {meta && meta.currentPage < meta.lastPage ? (
        <Button
          variant='text'
          disabled={loading}
          onClick={() => load(meta.currentPage + 1)}
          sx={{ mt: 3, borderRadius: 99 }}
        >
          {t('community.followersMore')}
        </Button>
      ) : null}
    </Box>
  )
}

export default FollowersList

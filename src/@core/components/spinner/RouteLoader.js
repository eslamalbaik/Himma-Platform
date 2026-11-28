// ** React Imports
import { useEffect, useState } from 'react'

// ** Next Imports
import { Router } from 'next/router'

// ** MUI Imports
import Box from '@mui/material/Box'

// ** Components
import HinnahLoader from './HinnahLoader'

// Shown while the browser moves from one page to another (it replaces the thin bar across the top): the loading mark
// in a small round badge at the top centre. It waits a moment first, so a quick page change shows nothing.
const DELAY = 150

const RouteLoader = () => {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let timer = null
    const start = () => {
      clearTimeout(timer)
      timer = setTimeout(() => setVisible(true), DELAY)
    }
    const stop = () => {
      clearTimeout(timer)
      setVisible(false)
    }

    Router.events.on('routeChangeStart', start)
    Router.events.on('routeChangeComplete', stop)
    Router.events.on('routeChangeError', stop)

    return () => {
      clearTimeout(timer)
      Router.events.off('routeChangeStart', start)
      Router.events.off('routeChangeComplete', stop)
      Router.events.off('routeChangeError', stop)
    }
  }, [])

  if (!visible) return null

  return (
    <Box
      sx={{
        position: 'fixed',
        top: 12,
        insetInline: 0,
        mx: 'auto',
        width: 'fit-content',
        zIndex: 2000,
        p: 1.5,
        borderRadius: '50%',
        bgcolor: 'background.paper',
        boxShadow: theme => theme.shadows[6],
        pointerEvents: 'none'
      }}
    >
      <HinnahLoader size={40} />
    </Box>
  )
}

export default RouteLoader

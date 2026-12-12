// The thin maroon bar at the top of the screen that shows how much of an article or an issue has been read.
// Given a `value` (0 to 1) it shows that, as the issue's page; without one it follows the page's scroll down to
// the bottom of `target` (an element ref), as the article's text.

// ** React Imports
import { useEffect, useState } from 'react'

// ** MUI Imports
import Box from '@mui/material/Box'

// ** Utils
import { MAROON } from 'src/views/site/magazine/design'

const ReadingProgress = ({ value, target, label }) => {
  const [scrolled, setScrolled] = useState(0)

  useEffect(() => {
    if (value !== undefined) return
    const measure = () => {
      const el = target?.current
      const end = el ? el.getBoundingClientRect().bottom + window.scrollY : document.documentElement.scrollHeight
      const span = end - window.innerHeight
      setScrolled(span > 0 ? Math.min(1, Math.max(0, window.scrollY / span)) : 1)
    }
    measure()
    window.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)

    return () => {
      window.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [value, target])

  const progress = value !== undefined ? value : scrolled

  return (
    <Box
      role='progressbar'
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      sx={{ position: 'fixed', top: 0, insetInline: 0, height: 3, zIndex: 1300, pointerEvents: 'none' }}
    >
      <Box
        sx={{
          height: '100%',
          width: `${progress * 100}%`,
          bgcolor: MAROON,
          transition: 'width .25s ease-out'
        }}
      />
    </Box>
  )
}

export default ReadingProgress

// The article's reading tools (magazine design system, digital reading): smaller and larger text, and day or night
// mode. The text size is the reader's own choice, kept in this browser only; the mode is the site's setting.

// ** React Imports
import { useCallback, useEffect, useState } from 'react'

// ** MUI Imports
import Box from '@mui/material/Box'
import Tooltip from '@mui/material/Tooltip'
import IconButton from '@mui/material/IconButton'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Components
import Icon from 'src/@core/components/icon'

// ** Hooks
import { useSettings } from 'src/@core/hooks/useSettings'

const SCALES = [0.9, 1, 1.12, 1.25, 1.4]
const KEY = 'hinnah.readerScale'

// The reader's text size, read once from this browser and saved on every change.
export const useReaderScale = () => {
  const [scale, setScale] = useState(1)

  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(KEY))
      if (SCALES.includes(saved)) setScale(saved)
    } catch (e) {
      // Storage can be blocked; the default size is fine.
    }
  }, [])

  const change = useCallback(step => {
    setScale(current => {
      const next = SCALES[Math.min(SCALES.length - 1, Math.max(0, SCALES.indexOf(current) + step))]
      try {
        window.localStorage.setItem(KEY, String(next))
      } catch (e) {
        // Not saved; it still applies on this page.
      }

      return next
    })
  }, [])

  return [scale, change]
}

const ReaderTools = ({ scale, onScale }) => {
  const { t } = useTranslation()
  const { settings, saveSettings } = useSettings()
  const night = settings.mode === 'dark'
  const index = SCALES.indexOf(scale)

  const tool = (label, icon, onClick, disabled) => (
    <Tooltip title={label}>
      <span>
        <IconButton onClick={onClick} disabled={disabled} aria-label={label}>
          <Icon icon={icon} />
        </IconButton>
      </span>
    </Tooltip>
  )

  return (
    <Box role='group' aria-label={t('site.story.reader.tools')} sx={{ display: 'flex', alignItems: 'center' }}>
      {tool(t('site.story.reader.smaller'), 'tabler:text-decrease', () => onScale(-1), index <= 0)}
      {tool(t('site.story.reader.larger'), 'tabler:text-increase', () => onScale(1), index >= SCALES.length - 1)}
      {tool(
        t(night ? 'site.story.reader.day' : 'site.story.reader.night'),
        night ? 'tabler:sun' : 'tabler:moon-stars',
        () => saveSettings({ ...settings, mode: night ? 'light' : 'dark' })
      )}
    </Box>
  )
}

export default ReaderTools

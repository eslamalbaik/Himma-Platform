// ** React Imports
import { useId } from 'react'

// ** MUI Imports
import { useTheme } from '@mui/material/styles'
import Box from '@mui/material/Box'
import { keyframes } from '@mui/system'

// The loading mark (owner's drawing, 2026-11-29): two outlined capsules crossing like a "Y", the left one short and
// the right one long with a small bend where they meet. Each capsule is a thick line with a thinner line cut out of
// it (an SVG mask), which leaves only its outline and a see-through inside on any background. A lit stretch of the
// outline runs along each capsule over a faint copy of the whole mark.
const CAPSULES = ['M127 143 L238 255 Q252 268 268 266', 'M410 137 L279 268 Q296 282 284 298 L164 424']

const run = keyframes`
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
`

const lines = (width, stroke, animated) =>
  CAPSULES.map(d => (
    <Box
      key={d}
      component='path'
      d={d}
      fill='none'
      stroke={stroke}
      strokeWidth={width}
      strokeLinecap='round'
      strokeLinejoin='round'
      {...(animated ? { strokeDasharray: '0.55 0.45', pathLength: 1 } : {})}
      sx={animated ? { animation: `${run} 1.6s linear infinite` } : undefined}
    />
  ))

const HinnahLoader = ({ size = 84, sx }) => {
  const theme = useTheme()
  const id = useId().replace(/:/g, '')
  const color = theme.palette.primary.main

  return (
    <Box
      role='progressbar'
      aria-busy='true'
      sx={{
        display: 'inline-flex',
        width: size,
        height: size,
        // People who ask their system for less motion get the still mark.
        '@media (prefers-reduced-motion: reduce)': { '& .lit': { display: 'none' } },
        ...sx
      }}
    >
      <svg width='100%' height='100%' viewBox='90 100 360 350' fill='none' xmlns='http://www.w3.org/2000/svg'>
        <defs>
          <mask id={`${id}-track`} maskUnits='userSpaceOnUse' x='0' y='0' width='568' height='555'>
            {lines(34, '#fff')}
            {lines(14, '#000')}
          </mask>
          <mask id={`${id}-lit`} maskUnits='userSpaceOnUse' x='0' y='0' width='568' height='555'>
            {lines(34, '#fff', true)}
            {lines(14, '#000', true)}
          </mask>
        </defs>
        <rect x='0' y='0' width='568' height='555' fill={color} opacity={0.32} mask={`url(#${id}-track)`} />
        <rect className='lit' x='0' y='0' width='568' height='555' fill={color} mask={`url(#${id}-lit)`} />
      </svg>
    </Box>
  )
}

export default HinnahLoader

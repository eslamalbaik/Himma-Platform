// ** MUI Imports
import Box from '@mui/material/Box'

// ** Components
import HinnahLoader from './HinnahLoader'

// Full-page loading: the Hinnah loading mark, centred.
const FallbackSpinner = ({ sx }) => {
  return (
    <Box
      sx={{
        height: '100vh',
        display: 'flex',
        alignItems: 'center',
        flexDirection: 'column',
        justifyContent: 'center',
        ...sx
      }}
    >
      <HinnahLoader size={96} />
    </Box>
  )
}

export default FallbackSpinner

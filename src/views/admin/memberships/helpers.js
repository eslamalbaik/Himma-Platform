// Shared by the membership-card pages (dashboard, the holder's page and the public check page).

// ** Third Party Imports
import axios from 'axios'

export const TYPES = ['visitor', 'creator', 'institution']

export const TYPE_ICONS = {
  visitor: 'tabler:ticket',
  creator: 'tabler:palette',
  institution: 'tabler:building-community'
}

// One colour per type, on the card itself and on the dashboard's tabs.
export const TYPE_COLORS = { visitor: '#2E7D6B', creator: '#9A5B13', institution: '#2F4B7C' }

export const STATUSES = ['active', 'expired', 'suspended', 'revoked']

export const STATUS_COLORS = { active: 'success', expired: 'warning', suspended: 'error', revoked: 'secondary' }

// What a card's QR code opens: the public page that says whether the card is valid.
export const memberUrl = code => {
  const origin = typeof window === 'undefined' ? '' : window.location.origin

  return `${origin}/m/${code}/`
}

// Date and time for the history lines.
export const formatDateTime = (value, lang) =>
  value
    ? new Date(value).toLocaleString(lang === 'en' ? 'en-GB' : 'ar-EG', { dateStyle: 'medium', timeStyle: 'short' })
    : '-'

// Runs one of the dashboard's card actions and returns the updated card; the caller shows the error code on failure.
export const postCard = (path, body) =>
  axios.post(`/api/admin/memberships${path}`, body).then(response => response.data.data)

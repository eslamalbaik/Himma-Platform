// ** MUI Imports
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Views
import { localName, pickLang } from 'src/views/admin/billing/format'

export const formatDateTime = (value, lang) =>
  value
    ? new Date(value).toLocaleString(lang === 'en' ? 'en-GB' : 'ar-EG', { dateStyle: 'medium', timeStyle: 'short' })
    : '-'

// What one row of the editorial log says, beyond who did what: the move between statuses, the reason, the
// checklist ticks and the declarations that changed.
export const EditorialLogDetails = ({ row }) => {
  const { t, i18n } = useTranslation()
  const sep = pickLang(i18n) === 'en' ? ', ' : '، '
  const meta = row.metadata || {}

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
      {meta.from && meta.to ? (
        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
          {t(`admin.content.status.${meta.from}`)} {pickLang(i18n) === 'en' ? '→' : '←'}{' '}
          {t(`admin.content.status.${meta.to}`)}
        </Typography>
      ) : null}
      {meta.reason ? (
        <Typography variant='body2' dir='auto' sx={{ flexBasis: '100%' }}>
          {meta.reason}
        </Typography>
      ) : null}
      {meta.updateNote ? (
        <Typography variant='body2' dir='auto' sx={{ flexBasis: '100%' }}>
          {meta.updateNote}
        </Typography>
      ) : null}
      {(meta.policyChecks || []).map(item => (
        <Chip key={item} size='small' color='success' variant='tonal' label={t(`policy.check.${item}.label`)} />
      ))}
      {meta.policyChanged?.length ? (
        <Typography variant='body2' sx={{ color: 'text.secondary', flexBasis: '100%' }}>
          {t('editorialLog.policyChanged', {
            fields: meta.policyChanged.map(field => t(`editorialLog.field.${field}`)).join(sep)
          })}
        </Typography>
      ) : null}
      {meta.result ? (
        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
          {t(`admin.content.compliance.result.${meta.result}`)}
        </Typography>
      ) : null}
    </Box>
  )
}

// The action's name, the person and the time.
const EditorialLogRow = ({ row, showTitle = false }) => {
  const { t, i18n } = useTranslation()
  const lang = pickLang(i18n)

  return (
    <Box sx={{ py: 2.5, borderBottom: 1, borderColor: 'divider' }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'baseline', mb: 1 }}>
        <Typography sx={{ fontWeight: 500 }}>
          {t(`editorialLog.action.${row.action}`, { defaultValue: row.action })}
        </Typography>
        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
          {row.actorNameAr || row.actorNameEn
            ? localName(row, 'actorName', lang)
            : row.actorEmail || t('editorialLog.system')}{' '}
          · {formatDateTime(row.createdAt, lang)}
        </Typography>
      </Box>
      {showTitle && row.title ? (
        <Typography variant='body2' dir='auto' sx={{ mb: 1 }}>
          {row.title}
        </Typography>
      ) : null}
      <EditorialLogDetails row={row} />
    </Box>
  )
}

export default EditorialLogRow

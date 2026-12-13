// ** React Imports
import { useEffect, useState } from 'react'

// ** MUI Imports
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import axios from 'axios'
import { useTranslation } from 'react-i18next'

// ** Views
import EditorialLogRow from './EditorialLogRow'

// One article's editorial record (media policy, 2026-12-13): who created, edited, checked, reviewed, approved,
// published or withdrew it, and when. Newest first, 20 at a time.
const ArticleHistory = ({ articleId }) => {
  const { t } = useTranslation()
  const [rows, setRows] = useState([])
  const [meta, setMeta] = useState(null)
  const [failed, setFailed] = useState(false)

  const load = page =>
    axios
      .get(`/api/admin/content/articles/${articleId}/history`, { params: { page, perPage: 20 } })
      .then(response => {
        setRows(current => (page === 1 ? response.data.data : [...current, ...response.data.data]))
        setMeta(response.data.meta)
      })
      .catch(() => setFailed(true))

  useEffect(() => {
    setRows([])
    setMeta(null)
    setFailed(false)
    if (articleId) load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [articleId])

  return (
    <Box>
      <Typography variant='h6' sx={{ mb: 2 }}>
        {t('editorialLog.history')}
      </Typography>
      {failed ? (
        <Typography sx={{ color: 'error.main' }}>{t('errors.network_error')}</Typography>
      ) : meta && !rows.length ? (
        <Typography sx={{ color: 'text.secondary' }}>{t('editorialLog.empty')}</Typography>
      ) : (
        rows.map(row => <EditorialLogRow key={row.id} row={row} />)
      )}
      {meta && meta.currentPage < meta.lastPage ? (
        <Button size='small' sx={{ mt: 2 }} onClick={() => load(meta.currentPage + 1)}>
          {t('editorialLog.more')}
        </Button>
      ) : null}
    </Box>
  )
}

export default ArticleHistory

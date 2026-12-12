// Reports → AI usage (`GET /api/admin/ai/usage`, REQUIREMENTS.md AI-P-02): every AI Center run in this community,
// who ran it, for which task and article, and what was generated (the text sent is never kept).

// ** React Imports
import { useEffect, useState } from 'react'

// ** MUI Imports
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CardHeader from '@mui/material/CardHeader'
import Chip from '@mui/material/Chip'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Grid from '@mui/material/Grid'
import MenuItem from '@mui/material/MenuItem'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TablePagination from '@mui/material/TablePagination'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import axios from 'axios'
import { useTranslation } from 'react-i18next'

// ** Custom Components
import CustomTextField from 'src/@core/components/mui/text-field'
import HinnahLoader from 'src/@core/components/spinner/HinnahLoader'
import AiResult from 'src/views/ai/AiResult'

// Same as App\Ai\AiAssistant::TASKS.
const TASKS = [
  'titles',
  'improve',
  'summary',
  'tags',
  'questions',
  'quiz',
  'worksheet',
  'precheck',
  'review',
  'rights',
  'compliance',
  'editor_report',
  'issue_draft'
]
const FIGURES = ['total', 'today', 'failed', 'members', 'tokens']

const errorOf = err => err.response?.data?.error?.code || 'network_error'

const AiUsagePage = () => {
  const { t, i18n } = useTranslation()
  const lang = i18n.language === 'en' ? 'en' : 'ar'

  const [rows, setRows] = useState(null)
  const [meta, setMeta] = useState({ total: 0, figures: {} })
  const [task, setTask] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [perPage, setPerPage] = useState(25)
  const [errorCode, setErrorCode] = useState(null)
  const [viewing, setViewing] = useState(null)

  useEffect(() => {
    axios
      .get('/api/admin/ai/usage', {
        params: { task: task || undefined, status: status || undefined, page: page + 1, perPage }
      })
      .then(({ data }) => {
        setRows(data.data)
        setMeta(data.meta)
      })
      .catch(err => setErrorCode(errorOf(err)))
  }, [task, status, page, perPage])

  const view = row =>
    axios
      .get(`/api/admin/ai/usage/${row.id}`)
      .then(({ data }) => setViewing(data.data))
      .catch(err => setErrorCode(errorOf(err)))

  const date = iso =>
    new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-AE-u-nu-latn', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(iso))

  return (
    <Grid container spacing={6}>
      <Grid item xs={12}>
        <Card>
          <CardHeader title={t('admin.reports.ai.title')} subheader={t('admin.reports.ai.subtitle')} />
          <CardContent>
            <Grid container spacing={4}>
              {FIGURES.map(key => (
                <Grid item xs={6} sm={4} md={2.4} key={key}>
                  <Typography variant='h5'>{(meta.figures?.[key] ?? 0).toLocaleString('en')}</Typography>
                  <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    {t(`admin.reports.ai.figure.${key}`)}
                  </Typography>
                </Grid>
              ))}
            </Grid>
          </CardContent>
        </Card>
      </Grid>
      <Grid item xs={12}>
        <Card>
          <CardContent sx={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            <CustomTextField
              select
              SelectProps={{ displayEmpty: true }}
              label={t('admin.reports.ai.col.task')}
              value={task}
              onChange={e => {
                setTask(e.target.value)
                setPage(0)
              }}
              sx={{ minWidth: 220 }}
            >
              <MenuItem value=''>{t('admin.common.all')}</MenuItem>
              {TASKS.map(value => (
                <MenuItem key={value} value={value}>
                  {t(`ai.task.${value}`)}
                  {meta.figures?.byTask?.[value] ? ` (${meta.figures.byTask[value]})` : ''}
                </MenuItem>
              ))}
            </CustomTextField>
            <CustomTextField
              select
              SelectProps={{ displayEmpty: true }}
              label={t('admin.reports.ai.col.status')}
              value={status}
              onChange={e => {
                setStatus(e.target.value)
                setPage(0)
              }}
              sx={{ minWidth: 160 }}
            >
              <MenuItem value=''>{t('admin.common.all')}</MenuItem>
              <MenuItem value='ok'>{t('admin.reports.ai.status.ok')}</MenuItem>
              <MenuItem value='failed'>{t('admin.reports.ai.status.failed')}</MenuItem>
            </CustomTextField>
          </CardContent>
          {errorCode ? (
            <Alert severity='error' sx={{ mx: 6, mb: 4 }}>
              {t(`errors.${errorCode}`)}
            </Alert>
          ) : null}
          {!rows ? (
            errorCode ? null : (
              <HinnahLoader size={44} />
            )
          ) : (
            <>
              <TableContainer>
                <Table size='small'>
                  <TableHead>
                    <TableRow>
                      {['date', 'user', 'task', 'article', 'source', 'status', 'duration', 'tokens'].map(col => (
                        <TableCell key={col}>{t(`admin.reports.ai.col.${col}`)}</TableCell>
                      ))}
                      <TableCell />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} sx={{ textAlign: 'center', color: 'text.secondary', py: 8 }}>
                          {t('admin.reports.ai.empty')}
                        </TableCell>
                      </TableRow>
                    ) : (
                      rows.map(row => (
                        <TableRow key={row.id} hover>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>{date(row.createdAt)}</TableCell>
                          <TableCell>
                            {row.user ? (lang === 'en' ? row.user.nameEn : row.user.nameAr) || row.user.email : '-'}
                          </TableCell>
                          <TableCell>{t(`ai.task.${row.task}`)}</TableCell>
                          <TableCell sx={{ maxWidth: 260 }}>
                            <Typography variant='body2' noWrap>
                              {row.article?.title || t('admin.reports.ai.pastedText')}
                            </Typography>
                          </TableCell>
                          <TableCell>{t(`admin.reports.ai.source.${row.source}`)}</TableCell>
                          <TableCell>
                            <Chip
                              size='small'
                              color={row.status === 'ok' ? 'success' : 'error'}
                              label={
                                row.status === 'ok' ? t('admin.reports.ai.status.ok') : t(`errors.${row.errorCode}`)
                              }
                            />
                          </TableCell>
                          <TableCell>
                            {t('admin.reports.ai.seconds', { count: (row.durationMs / 1000).toFixed(1) })}
                          </TableCell>
                          <TableCell>{(row.promptTokens + row.outputTokens).toLocaleString('en')}</TableCell>
                          <TableCell>
                            {row.status === 'ok' ? (
                              <Button size='small' onClick={() => view(row)}>
                                {t('admin.reports.ai.view')}
                              </Button>
                            ) : null}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
              <TablePagination
                component='div'
                count={meta.total || 0}
                page={page}
                rowsPerPage={perPage}
                onPageChange={(e, value) => setPage(value)}
                onRowsPerPageChange={e => {
                  setPerPage(Number(e.target.value))
                  setPage(0)
                }}
                labelRowsPerPage={t('admin.common.rowsPerPage')}
              />
            </>
          )}
        </Card>
      </Grid>
      <Dialog open={Boolean(viewing)} onClose={() => setViewing(null)} fullWidth maxWidth='md' scroll='paper'>
        <DialogTitle>{viewing ? t(`ai.task.${viewing.task}`) : ''}</DialogTitle>
        <DialogContent dividers>
          {viewing ? (
            <Box>
              <Typography variant='body2' sx={{ color: 'text.secondary', mb: 4 }}>
                {viewing.article?.title || t('admin.reports.ai.pastedText')} · {date(viewing.createdAt)}
              </Typography>
              <AiResult
                answer={{
                  task: viewing.task,
                  result: viewing.result,
                  model: viewing.model,
                  language: viewing.community
                }}
              />
            </Box>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setViewing(null)}>{t('admin.common.close')}</Button>
        </DialogActions>
      </Dialog>
    </Grid>
  )
}

AiUsagePage.acl = { action: 'read', subject: 'reports' }

export default AiUsagePage

// Settings → AI (`GET|PUT /api/admin/settings/ai`): on or off, the Gemini model, the writer's assistant, the daily
// limit per person and the tasks offered. The API key itself lives in backend/.env and is never shown here.

// ** React Imports
import { useContext, useEffect, useState } from 'react'

// ** MUI Imports
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CardHeader from '@mui/material/CardHeader'
import Checkbox from '@mui/material/Checkbox'
import Chip from '@mui/material/Chip'
import Divider from '@mui/material/Divider'
import FormControlLabel from '@mui/material/FormControlLabel'
import Grid from '@mui/material/Grid'
import MenuItem from '@mui/material/MenuItem'
import Snackbar from '@mui/material/Snackbar'
import Switch from '@mui/material/Switch'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import axios from 'axios'
import { useTranslation } from 'react-i18next'

// ** Custom Components
import CustomTextField from 'src/@core/components/mui/text-field'
import HinnahLoader from 'src/@core/components/spinner/HinnahLoader'
import { AbilityContext } from 'src/layouts/components/acl/Can'

const errorOf = err => err.response?.data?.error?.code || 'network_error'

const AiSettingsPage = () => {
  const { t } = useTranslation()
  const ability = useContext(AbilityContext)
  const canUpdate = Boolean(ability?.can('update', 'settings'))

  const [values, setValues] = useState(null)
  const [errorCode, setErrorCode] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [toast, setToast] = useState(false)

  useEffect(() => {
    axios
      .get('/api/admin/settings/ai')
      .then(response => setValues(response.data.data))
      .catch(err => setErrorCode(errorOf(err)))
  }, [])

  const set = (name, value) => setValues({ ...values, [name]: value })

  const toggleTask = task => e =>
    set('tasks', e.target.checked ? [...values.tasks, task] : values.tasks.filter(value => value !== task))

  const save = () => {
    setSubmitting(true)
    setErrorCode(null)
    const { enabled, membersEnabled, model, dailyLimit, tasks } = values
    axios
      .put('/api/admin/settings/ai', { enabled, membersEnabled, model, dailyLimit: Number(dailyLimit), tasks })
      .then(response => {
        setValues(response.data.data)
        setToast(true)
      })
      .catch(err => setErrorCode(errorOf(err)))
      .finally(() => setSubmitting(false))
  }

  return (
    <Card>
      <CardHeader title={t('admin.settings.ai.title')} subheader={t('admin.settings.ai.subtitle')} />
      <CardContent>
        {errorCode ? (
          <Alert severity='error' sx={{ mb: 4 }}>
            {t(`errors.${errorCode}`)}
          </Alert>
        ) : null}
        {!values ? (
          errorCode ? null : (
            <HinnahLoader size={44} />
          )
        ) : (
          <Grid container spacing={4}>
            <Grid item xs={12}>
              <Alert severity={values.configured ? 'success' : 'warning'}>
                {t(values.configured ? 'admin.settings.ai.configured' : 'admin.settings.ai.notConfigured')}
              </Alert>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControlLabel
                control={
                  <Switch
                    checked={Boolean(values.enabled)}
                    onChange={e => set('enabled', e.target.checked)}
                    disabled={!canUpdate}
                  />
                }
                label={t('admin.settings.ai.enabled')}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControlLabel
                control={
                  <Switch
                    checked={Boolean(values.membersEnabled)}
                    onChange={e => set('membersEnabled', e.target.checked)}
                    disabled={!canUpdate}
                  />
                }
                label={t('admin.settings.ai.membersEnabled')}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <CustomTextField
                select
                fullWidth
                label={t('admin.settings.ai.model')}
                helperText={t('admin.settings.ai.modelHelp')}
                value={values.model}
                onChange={e => set('model', e.target.value)}
                disabled={!canUpdate}
                SelectProps={{ dir: 'ltr' }}
              >
                {/* The lite models answer in seconds, the others take up to a minute or more (measured 2026-12-17). */}
                {values.models.map(model => (
                  <MenuItem key={model} value={model} dir='ltr'>
                    {model} · {t(model.includes('-lite') ? 'admin.settings.ai.fast' : 'admin.settings.ai.slow')}
                  </MenuItem>
                ))}
              </CustomTextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <CustomTextField
                fullWidth
                type='number'
                label={t('admin.settings.ai.dailyLimit')}
                helperText={t('admin.settings.ai.dailyLimitHelp')}
                value={values.dailyLimit}
                onChange={e => set('dailyLimit', e.target.value)}
                disabled={!canUpdate}
                inputProps={{ min: 0, max: 1000, dir: 'ltr' }}
              />
            </Grid>
            <Grid item xs={12}>
              <Divider />
            </Grid>
            <Grid item xs={12}>
              <Typography variant='h6'>{t('admin.settings.ai.tasks')}</Typography>
            </Grid>
            {values.allTasks.map(task => (
              <Grid item xs={12} sm={6} md={4} key={task}>
                <FormControlLabel
                  control={
                    <Checkbox checked={values.tasks.includes(task)} onChange={toggleTask(task)} disabled={!canUpdate} />
                  }
                  label={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                      {t(`ai.task.${task}`)}
                      {values.writerTasks.includes(task) ? (
                        <Chip size='small' variant='outlined' label={t('admin.settings.ai.writerToo')} />
                      ) : null}
                    </Box>
                  }
                />
              </Grid>
            ))}
            <Grid item xs={12}>
              <Alert severity='info' icon={false}>
                <Typography sx={{ fontWeight: 600 }}>{t('ai.policyTitle')}</Typography>
                <Typography variant='body2'>«{t('ai.policy')}»</Typography>
              </Alert>
            </Grid>
            {canUpdate ? (
              <Grid item xs={12}>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button variant='contained' onClick={save} disabled={submitting}>
                    {t('admin.common.save')}
                  </Button>
                </Box>
              </Grid>
            ) : null}
          </Grid>
        )}
      </CardContent>
      <Snackbar
        open={toast}
        autoHideDuration={4000}
        onClose={() => setToast(false)}
        message={t('admin.common.saved')}
      />
    </Card>
  )
}

AiSettingsPage.acl = { action: 'read', subject: 'settings' }

export default AiSettingsPage

// The AI Center (مركز الذكاء الاصطناعي, REQUIREMENTS.md §8.8): one page with the writer's assistant, the content
// check, compliance, audio, the issue builder and a link to the usage figures. It works on the community of
// this dashboard (`/admin` Arabic, `/en/admin` English). Every run is logged (Reports → AI usage).

// ** React Imports
import { useContext, useEffect, useMemo, useState } from 'react'

// ** Next Import
import Link from 'next/link'

// ** MUI Imports
import Alert from '@mui/material/Alert'
import Autocomplete from '@mui/material/Autocomplete'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CardHeader from '@mui/material/CardHeader'
import Grid from '@mui/material/Grid'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import axios from 'axios'
import { useTranslation } from 'react-i18next'

// ** Custom Components
import CustomTextField from 'src/@core/components/mui/text-field'
import HinnahLoader from 'src/@core/components/spinner/HinnahLoader'
import Icon from 'src/@core/components/icon'
import { AbilityContext } from 'src/layouts/components/acl/Can'
import AiResult from 'src/views/ai/AiResult'
import ListenButton from 'src/views/ai/ListenButton'
import useAiRun from 'src/views/ai/useAiRun'

// The groups of §8.8 and the tasks in each (App\Ai\AiAssistant::TASKS).
const GROUPS = [
  { key: 'writer', tasks: ['titles', 'improve', 'summary', 'tags'] },
  { key: 'education', tasks: ['questions', 'quiz', 'worksheet'] },
  { key: 'check', tasks: ['precheck', 'review', 'rights', 'editor_report'] },
  { key: 'compliance', tasks: ['compliance'] },
  { key: 'audio', tasks: [] },
  { key: 'issue', tasks: ['issue_draft'] },
  { key: 'analytics', tasks: [] }
]

const AiCenterPage = () => {
  const { t, i18n } = useTranslation()
  const ability = useContext(AbilityContext)
  const canRun = Boolean(ability?.can('create', 'ai_agent'))
  const canReports = Boolean(ability?.can('read', 'reports'))
  const canSettings = Boolean(ability?.can('read', 'settings'))
  const language = i18n.language === 'en' ? 'en' : 'ar'

  const [status, setStatus] = useState(null)
  const [group, setGroup] = useState('writer')
  const [source, setSource] = useState('article')
  const [search, setSearch] = useState('')
  const [options, setOptions] = useState([])
  const [article, setArticle] = useState(null)
  const [articleBody, setArticleBody] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [figures, setFigures] = useState(null)
  const { answer, errorCode, running, run, clear } = useAiRun('/api/admin/ai/run')

  useEffect(() => {
    axios
      .get('/api/admin/ai/status')
      .then(({ data }) => setStatus(data.data))
      .catch(() => setStatus({ configured: false }))
  }, [])

  // Articles of this community, searched by title.
  useEffect(() => {
    if (source !== 'article') return
    const timer = setTimeout(() => {
      axios
        .get('/api/admin/content/articles', { params: { search: search || undefined, perPage: 15 } })
        .then(({ data }) => setOptions(data.data))
        .catch(() => setOptions([]))
    }, 300)

    return () => clearTimeout(timer)
  }, [search, source])

  // The audio tab reads the article's text, so it is fetched when an article is picked.
  useEffect(() => {
    setArticleBody('')
    if (!article) return
    axios
      .get(`/api/admin/content/articles/${article.id}`)
      .then(({ data }) => setArticleBody(data.data.body || ''))
      .catch(() => setArticleBody(''))
  }, [article])

  useEffect(() => {
    if (group !== 'analytics' || !canReports || figures) return
    axios
      .get('/api/admin/ai/usage', { params: { perPage: 1 } })
      .then(({ data }) => setFigures(data.meta.figures))
      .catch(() => setFigures({}))
  }, [group, canReports, figures])

  const current = GROUPS.find(g => g.key === group)
  const tasks = current.tasks.filter(task => status?.tasks?.includes(task))
  const available = status?.configured && status.enabled
  const needsText = !['issue', 'analytics'].includes(group)
  const input = source === 'article' ? { articleId: article?.id } : { title, body }
  const hasInput = source === 'article' ? Boolean(article) : Boolean(body.trim())

  const audioText = useMemo(
    () => (source === 'article' ? [article?.title, articleBody] : [title, body]).filter(Boolean).join('\n\n'),
    [source, article, articleBody, title, body]
  )

  const changeGroup = (e, value) => {
    setGroup(value)
    clear()
  }

  return (
    <Grid container spacing={6}>
      <Grid item xs={12}>
        <Card>
          <CardHeader
            avatar={<Icon icon='tabler:robot' fontSize='2rem' />}
            title={t('admin.ai.title')}
            subheader={t('admin.ai.subtitle')}
            action={
              <Box sx={{ display: 'flex', gap: 2 }}>
                {canReports ? (
                  <Button component={Link} href='/admin/reports/ai' size='small' variant='tonal'>
                    {t('admin.ai.usageLink')}
                  </Button>
                ) : null}
                {canSettings ? (
                  <Button component={Link} href='/admin/settings/ai' size='small' variant='tonal' color='secondary'>
                    {t('admin.ai.settingsLink')}
                  </Button>
                ) : null}
              </Box>
            }
          />
          <CardContent>
            <Alert severity='info' icon={<Icon icon='tabler:shield-lock' />}>
              <Typography sx={{ fontWeight: 600 }}>{t('ai.policyTitle')}</Typography>
              <Typography variant='body2'>«{t('ai.policy')}»</Typography>
            </Alert>
            {status && !available ? (
              <Alert severity='warning' sx={{ mt: 4 }}>
                {t(status.configured ? 'ai.disabled' : 'ai.notConfigured')}
              </Alert>
            ) : null}
            {status && !canRun ? (
              <Alert severity='info' sx={{ mt: 4 }}>
                {t('admin.ai.readOnly')}
              </Alert>
            ) : null}
          </CardContent>
          <Tabs value={group} onChange={changeGroup} variant='scrollable' scrollButtons='auto' sx={{ px: 4 }}>
            {GROUPS.map(g => (
              <Tab key={g.key} value={g.key} label={t(`admin.ai.group.${g.key}`)} />
            ))}
          </Tabs>
        </Card>
      </Grid>

      {!status ? (
        <Grid item xs={12}>
          <HinnahLoader size={44} />
        </Grid>
      ) : (
        <>
          {needsText ? (
            <Grid item xs={12} md={5}>
              <Card>
                <CardContent>
                  <ToggleButtonGroup
                    exclusive
                    size='small'
                    value={source}
                    onChange={(e, value) => value && setSource(value)}
                    sx={{ mb: 4 }}
                  >
                    <ToggleButton value='article'>{t('admin.ai.source.article')}</ToggleButton>
                    <ToggleButton value='paste'>{t('admin.ai.source.paste')}</ToggleButton>
                  </ToggleButtonGroup>
                  {source === 'article' ? (
                    <Autocomplete
                      options={options}
                      value={article}
                      onChange={(e, value) => setArticle(value)}
                      onInputChange={(e, value) => setSearch(value)}
                      getOptionLabel={option => option.title || ''}
                      isOptionEqualToValue={(a, b) => a.id === b.id}
                      filterOptions={x => x}
                      renderInput={params => (
                        <CustomTextField
                          {...params}
                          label={t('admin.ai.article')}
                          helperText={t('admin.ai.articleHelp')}
                        />
                      )}
                    />
                  ) : (
                    <>
                      <CustomTextField
                        fullWidth
                        label={t('admin.ai.titleField')}
                        value={title}
                        onChange={e => setTitle(e.target.value)}
                        inputProps={{ maxLength: 300 }}
                        sx={{ mb: 4 }}
                      />
                      <CustomTextField
                        fullWidth
                        multiline
                        minRows={10}
                        label={t('admin.ai.bodyField')}
                        value={body}
                        onChange={e => setBody(e.target.value)}
                      />
                    </>
                  )}
                </CardContent>
              </Card>
            </Grid>
          ) : null}

          <Grid item xs={12} md={needsText ? 7 : 12}>
            <Card>
              <CardContent>
                {group === 'audio' ? (
                  <>
                    <Typography variant='body2' sx={{ color: 'text.secondary', mb: 4 }}>
                      {t('admin.ai.audio.help')}
                    </Typography>
                    <ListenButton text={audioText} language={language} />
                  </>
                ) : group === 'analytics' ? (
                  <>
                    <Typography variant='body2' sx={{ color: 'text.secondary', mb: 4 }}>
                      {t('admin.ai.analytics.help')}
                    </Typography>
                    {canReports && figures ? (
                      <Grid container spacing={4} sx={{ mb: 4 }}>
                        {['total', 'today', 'failed', 'members', 'tokens'].map(key => (
                          <Grid item xs={6} sm={4} md={2.4} key={key}>
                            <Typography variant='h5'>{(figures[key] ?? 0).toLocaleString('en')}</Typography>
                            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                              {t(`admin.reports.ai.figure.${key}`)}
                            </Typography>
                          </Grid>
                        ))}
                      </Grid>
                    ) : null}
                    {canReports ? (
                      <Button component={Link} href='/admin/reports/ai' variant='contained'>
                        {t('admin.ai.usageLink')}
                      </Button>
                    ) : null}
                  </>
                ) : (
                  <>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3, mb: 4 }}>
                      {tasks.map(task => (
                        <Box key={task} sx={{ flex: '1 1 220px' }}>
                          <Button
                            fullWidth
                            variant={answer?.task === task ? 'contained' : 'outlined'}
                            disabled={!canRun || !available || Boolean(running) || (needsText && !hasInput)}
                            onClick={() => run(task, needsText ? input : {})}
                          >
                            {t(`ai.task.${task}`)}
                          </Button>
                          <Typography variant='caption' sx={{ color: 'text.secondary', display: 'block', mt: 1 }}>
                            {t(`ai.taskHelp.${task}`)}
                          </Typography>
                        </Box>
                      ))}
                    </Box>
                    {errorCode ? (
                      <Alert severity='error' sx={{ mb: 4 }}>
                        {t(`errors.${errorCode}`)}
                      </Alert>
                    ) : null}
                    {running ? (
                      <Box sx={{ textAlign: 'center', py: 8 }}>
                        <HinnahLoader size={48} />
                        <Typography variant='body2' sx={{ color: 'text.secondary', mt: 2 }}>
                          {t('ai.running')}
                        </Typography>
                      </Box>
                    ) : answer ? (
                      <>
                        <Alert severity='info' icon={false} sx={{ mb: 4 }}>
                          {t('ai.disclaimer')}
                        </Alert>
                        <AiResult answer={answer} />
                      </>
                    ) : null}
                  </>
                )}
              </CardContent>
            </Card>
          </Grid>
        </>
      )}
    </Grid>
  )
}

AiCenterPage.acl = { action: 'read', subject: 'ai_agent' }

export default AiCenterPage

// Shows the answer of one AI Center task (App\Ai\AiAssistant). Used in the AI Center (`/admin/ai-agent`) and in
// the writer's assistant (`/write`). `onApply(field, value)` (optional) puts a suggestion into the form:
// title, summary, body or sectionId. `onAgain` (optional) asks the model for a new answer instead of the saved one.

// ** MUI Imports
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import LinearProgress from '@mui/material/LinearProgress'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'

const copy = (text, t) => {
  navigator.clipboard?.writeText(text).then(() => toast.success(t('ai.copied')))
}

const Heading = ({ children }) => (
  <Typography variant='subtitle2' sx={{ fontWeight: 600, mt: 4, mb: 1.5 }}>
    {children}
  </Typography>
)

const List = ({ items, t }) =>
  items?.length ? (
    <Box component='ul' sx={{ m: 0, paddingInlineStart: '20px' }}>
      {items.map((item, i) => (
        <Typography component='li' variant='body2' key={i} sx={{ mb: 1 }}>
          {item}
        </Typography>
      ))}
    </Box>
  ) : (
    <Typography variant='body2' sx={{ color: 'text.disabled' }}>
      {t('ai.none')}
    </Typography>
  )

const Actions = ({ text, field, value, onApply, t }) => (
  <Box sx={{ display: 'flex', gap: 1, flexShrink: 0 }}>
    <Button size='small' onClick={() => copy(text, t)}>
      {t('ai.copy')}
    </Button>
    {onApply && field ? (
      <Button size='small' variant='tonal' onClick={() => onApply(field, value ?? text)}>
        {t('ai.use')}
      </Button>
    ) : null}
  </Box>
)

const STATUS_COLOR = { pass: 'success', warn: 'warning', fail: 'error' }
const RESULT_SEVERITY = { ready: 'success', human_review: 'warning', needs_changes: 'error' }
const REVIEW_SEVERITY = { clean: 'success', minor: 'warning', major: 'error' }
const RIGHTS_SEVERITY = { pass: 'success', warn: 'warning', fail: 'error' }
const FINDING_COLOR = { repetition: 'info', contradiction: 'error', error: 'warning' }

// The worksheet as plain text a teacher can paste into a document: objectives, activities, questions, then the
// answers on their own.
const worksheetText = (result, t) =>
  [
    `${t('ai.result.level')}: ${result.level}`,
    '',
    t('ai.result.objectives'),
    ...(result.objectives || []).map(o => `- ${o}`),
    '',
    t('ai.result.activities'),
    ...(result.activities || []).flatMap(a => [
      `${a.title}${a.minutes ? ` (${t('ai.result.minutes', { count: a.minutes })})` : ''}`,
      ...a.steps.map((s, i) => `  ${i + 1}. ${s}`),
      ...(a.materials ? [`  ${t('ai.result.materials')}: ${a.materials}`] : [])
    ]),
    '',
    t('ai.result.worksheet'),
    ...(result.questions || []).map((q, i) => `${i + 1}. ${q.question}`),
    '',
    t('ai.result.answers'),
    ...(result.questions || []).map((q, i) => `${i + 1}. ${q.answer}`)
  ].join('\n')

const AiResult = ({ answer, onApply, onAgain }) => {
  const { t } = useTranslation()
  if (!answer) return null
  const { task, result } = answer
  const dir = answer.language === 'en' ? 'ltr' : 'rtl'

  const body = () => {
    switch (task) {
      case 'titles':
        return (result.titles || []).map((item, i) => (
          <Box
            key={i}
            sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 2, borderBottom: 1, borderColor: 'divider' }}
          >
            <Box sx={{ flex: 1 }}>
              <Typography sx={{ fontWeight: 600 }}>{item.title}</Typography>
              <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                {item.subtitle}
              </Typography>
            </Box>
            <Actions text={item.title} field='title' onApply={onApply} t={t} />
          </Box>
        ))
      case 'improve':
        return (
          <>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Heading>{t('ai.result.improvedText')}</Heading>
              <Actions text={result.improvedText} field='body' onApply={onApply} t={t} />
            </Box>
            <Typography variant='body2' sx={{ whiteSpace: 'pre-wrap', p: 3, borderRadius: 1, bgcolor: 'action.hover' }}>
              {result.improvedText}
            </Typography>
            <Heading>{t('ai.result.changes')}</Heading>
            <List items={result.changes} t={t} />
          </>
        )
      case 'summary':
        return (
          <>
            <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2 }}>
              <Typography sx={{ flex: 1 }}>{result.summary}</Typography>
              <Actions text={result.summary} field='summary' onApply={onApply} t={t} />
            </Box>
            <Heading>{t('ai.result.keyPoints')}</Heading>
            <List items={result.keyPoints} t={t} />
          </>
        )
      case 'tags':
        return (
          <>
            <Heading>{t('ai.result.sections')}</Heading>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
              {(result.sections || []).length
                ? result.sections.map(section => (
                    <Chip
                      key={section.id}
                      label={section.name}
                      color='primary'
                      variant='outlined'
                      onClick={onApply ? () => onApply('sectionId', section.id) : undefined}
                    />
                  ))
                : t('ai.none')}
            </Box>
            <Heading>{t('ai.result.tags')}</Heading>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
              {(result.tags || []).map(tag => (
                <Chip key={tag} label={`#${tag}`} size='small' />
              ))}
              {(result.tags || []).length ? (
                <Button size='small' onClick={() => copy(result.tags.join('، '), t)}>
                  {t('ai.copy')}
                </Button>
              ) : null}
            </Box>
          </>
        )
      case 'questions':
        return (
          <>
            <List items={result.questions} t={t} />
            <Box sx={{ mt: 2 }}>
              <Button size='small' onClick={() => copy((result.questions || []).join('\n'), t)}>
                {t('ai.copy')}
              </Button>
            </Box>
          </>
        )
      case 'quiz':
        return (result.questions || []).map((q, i) => (
          <Box key={i} sx={{ mb: 4 }}>
            <Typography sx={{ fontWeight: 600, mb: 1 }}>
              {i + 1}. {q.question}
            </Typography>
            {q.options.map((option, j) => (
              <Typography
                key={j}
                variant='body2'
                sx={{
                  paddingInlineStart: '16px',
                  color: j === q.answerIndex ? 'success.main' : 'text.primary',
                  fontWeight: j === q.answerIndex ? 600 : 400
                }}
              >
                {j === q.answerIndex ? '✓ ' : '○ '}
                {option}
              </Typography>
            ))}
            <Typography variant='caption' sx={{ color: 'text.secondary', paddingInlineStart: '16px' }}>
              {t('ai.result.explanation')}: {q.explanation}
            </Typography>
          </Box>
        ))
      case 'precheck':
        return (
          <>
            <Alert severity={RESULT_SEVERITY[result.result] || 'info'} sx={{ mb: 3 }}>
              <Typography sx={{ fontWeight: 600 }}>{t(`ai.precheck.result.${result.result}`)}</Typography>
              <Typography variant='body2'>{result.summary}</Typography>
            </Alert>
            {(result.items || []).map(item => (
              <Box key={item.item} sx={{ display: 'flex', gap: 3, py: 1.5, borderBottom: 1, borderColor: 'divider' }}>
                <Chip
                  size='small'
                  color={STATUS_COLOR[item.status] || 'default'}
                  label={t(`ai.precheck.status.${item.status}`)}
                  sx={{ minWidth: 90 }}
                />
                <Box sx={{ flex: 1 }}>
                  <Typography variant='body2' sx={{ fontWeight: 600 }}>
                    {t(`ai.precheck.item.${item.item}`)}
                  </Typography>
                  <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    {item.note}
                  </Typography>
                </Box>
              </Box>
            ))}
          </>
        )
      case 'worksheet':
        return (
          <>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
              <Chip color='primary' label={`${t('ai.result.level')}: ${result.level}`} />
              <Button size='small' onClick={() => copy(worksheetText(result, t), t)}>
                {t('ai.copy')}
              </Button>
            </Box>
            <Heading>{t('ai.result.objectives')}</Heading>
            <List items={result.objectives} t={t} />
            <Heading>{t('ai.result.activities')}</Heading>
            {(result.activities || []).map((activity, i) => (
              <Box key={i} sx={{ mb: 3, p: 3, borderRadius: 1, bgcolor: 'action.hover' }}>
                <Typography sx={{ fontWeight: 600 }}>
                  {activity.title}
                  {activity.minutes ? (
                    <Typography
                      component='span'
                      variant='caption'
                      sx={{ color: 'text.secondary', marginInlineStart: 2 }}
                    >
                      {t('ai.result.minutes', { count: activity.minutes })}
                    </Typography>
                  ) : null}
                </Typography>
                <Box component='ol' sx={{ m: 0, mt: 1, paddingInlineStart: '20px' }}>
                  {activity.steps.map((step, j) => (
                    <Typography component='li' variant='body2' key={j}>
                      {step}
                    </Typography>
                  ))}
                </Box>
                {activity.materials ? (
                  <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                    {t('ai.result.materials')}: {activity.materials}
                  </Typography>
                ) : null}
              </Box>
            ))}
            <Heading>{t('ai.result.worksheet')}</Heading>
            {(result.questions || []).map((q, i) => (
              <Box key={i} sx={{ mb: 2.5 }}>
                <Typography variant='body2' sx={{ fontWeight: 600 }}>
                  {i + 1}. {q.question}
                  <Typography component='span' variant='caption' sx={{ color: 'text.secondary', marginInlineStart: 2 }}>
                    ({t(`ai.worksheet.type.${q.type}`)})
                  </Typography>
                </Typography>
                <Typography variant='caption' sx={{ color: 'success.main', paddingInlineStart: '16px' }}>
                  {t('ai.result.answer')}: {q.answer}
                </Typography>
              </Box>
            ))}
          </>
        )
      case 'review':
        return (
          <>
            <Alert severity={REVIEW_SEVERITY[result.result] || 'info'} sx={{ mb: 3 }}>
              <Typography sx={{ fontWeight: 600 }}>{t(`ai.review.result.${result.result}`)}</Typography>
              <Typography variant='body2'>{result.summary}</Typography>
            </Alert>
            {(result.findings || []).map((finding, i) => (
              <Box key={i} sx={{ display: 'flex', gap: 3, py: 2, borderBottom: 1, borderColor: 'divider' }}>
                <Chip
                  size='small'
                  color={FINDING_COLOR[finding.type] || 'default'}
                  label={t(`ai.review.type.${finding.type}`)}
                  sx={{ minWidth: 90 }}
                />
                <Box sx={{ flex: 1 }}>
                  <Typography variant='body2' sx={{ fontStyle: 'italic', mb: 0.5 }}>
                    «{finding.excerpt}»
                  </Typography>
                  <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    {finding.explanation}
                  </Typography>
                  {finding.suggestion ? (
                    <Typography variant='body2' sx={{ color: 'success.main' }}>
                      {t('ai.result.suggestion')}: {finding.suggestion}
                    </Typography>
                  ) : null}
                </Box>
              </Box>
            ))}
          </>
        )
      case 'rights':
        return (
          <>
            <Alert severity={RIGHTS_SEVERITY[result.result] || 'info'} sx={{ mb: 3 }}>
              <Typography sx={{ fontWeight: 600 }}>{t(`ai.rights.result.${result.result}`)}</Typography>
              <Typography variant='body2'>{result.summary}</Typography>
            </Alert>
            <Heading>{t('ai.result.similarity')}</Heading>
            {(result.matches || []).length ? (
              result.matches.map(match => (
                <Box key={match.id} sx={{ py: 1.5, borderBottom: 1, borderColor: 'divider' }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <Chip
                      size='small'
                      color={match.percent >= 60 ? 'error' : match.percent >= 30 ? 'warning' : 'default'}
                      label={`${match.percent}%`}
                    />
                    <Typography variant='body2' sx={{ fontWeight: 600 }}>
                      {match.title}
                    </Typography>
                  </Box>
                  {match.excerpt ? (
                    <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                      «{match.excerpt}»
                    </Typography>
                  ) : null}
                </Box>
              ))
            ) : (
              <Typography variant='body2' sx={{ color: 'success.main' }}>
                {t('ai.result.noSimilarity')}
              </Typography>
            )}
            <Heading>{t('ai.result.quotes')}</Heading>
            {(result.quotes || []).length ? (
              result.quotes.map((q, i) => (
                <Box key={i} sx={{ display: 'flex', gap: 3, py: 1.5, borderBottom: 1, borderColor: 'divider' }}>
                  <Chip
                    size='small'
                    color={q.attributed ? 'success' : 'warning'}
                    label={t(q.attributed ? 'ai.result.attributed' : 'ai.result.notAttributed')}
                    sx={{ minWidth: 90 }}
                  />
                  <Box sx={{ flex: 1 }}>
                    <Typography variant='body2' sx={{ fontStyle: 'italic' }}>
                      «{q.quote}»
                    </Typography>
                    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                      {[q.source, q.note].filter(Boolean).join(' · ')}
                    </Typography>
                  </Box>
                </Box>
              ))
            ) : (
              <Typography variant='body2' sx={{ color: 'text.disabled' }}>
                {t('ai.none')}
              </Typography>
            )}
            <Heading>{t('ai.result.unattributed')}</Heading>
            <List items={result.unattributed} t={t} />
          </>
        )
      case 'compliance':
        return (
          <>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 2 }}>
              <Chip
                color='primary'
                label={`${t('ai.result.contentType')}: ${t(`ai.contentType.${result.contentType}`)}`}
              />
              <Chip
                color={result.sponsored ? 'warning' : 'success'}
                label={t(result.sponsored ? 'ai.result.sponsoredYes' : 'ai.result.sponsoredNo')}
              />
            </Box>
            {result.sponsoredNote ? (
              <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                {result.sponsoredNote}
              </Typography>
            ) : null}
            <Heading>{t('ai.result.claims')}</Heading>
            <List items={result.claimsNeedingSource} t={t} />
            <Heading>{t('ai.result.personalData')}</Heading>
            <List items={result.personalData} t={t} />
            <Heading>{t('ai.result.rights')}</Heading>
            <List items={result.rightsConcerns} t={t} />
            <Heading>{t('ai.result.summary')}</Heading>
            <Typography variant='body2'>{result.summary}</Typography>
          </>
        )
      case 'editor_report':
        return (
          <>
            <Typography
              variant='h3'
              sx={{ color: result.score >= 75 ? 'success.main' : result.score >= 50 ? 'warning.main' : 'error.main' }}
            >
              {result.score}/100
            </Typography>
            <Typography variant='body2' sx={{ color: 'text.secondary', mb: 1 }}>
              {t('ai.result.score')}
            </Typography>
            <LinearProgress variant='determinate' value={result.score} sx={{ height: 8, borderRadius: 4 }} />
            <Heading>{t('ai.result.strengths')}</Heading>
            <List items={result.strengths} t={t} />
            <Heading>{t('ai.result.improvements')}</Heading>
            <List items={result.improvements} t={t} />
            <Heading>{t('ai.result.recommendation')}</Heading>
            <Alert severity='info' icon={false}>
              {result.recommendation}
            </Alert>
          </>
        )
      case 'issue_draft':
        return (
          <>
            <Typography variant='h5' sx={{ mb: 1 }}>
              {result.title}
            </Typography>
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
              {t('ai.result.theme')}: {result.theme}
            </Typography>
            <Heading>{t('ai.result.intro')}</Heading>
            <Typography variant='body2' sx={{ whiteSpace: 'pre-wrap' }}>
              {result.intro}
            </Typography>
            <Heading>{t('ai.result.nominations')}</Heading>
            {(result.nominations || []).map(n => (
              <Box key={n.category} sx={{ py: 1.5, borderBottom: 1, borderColor: 'divider' }}>
                <Chip
                  size='small'
                  color='primary'
                  label={t(`ai.nomination.${n.category}`)}
                  sx={{ marginInlineEnd: 2 }}
                />
                <Typography component='span' sx={{ fontWeight: 600 }}>
                  {n.article.title}
                </Typography>
                <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                  {n.reason}
                </Typography>
              </Box>
            ))}
            <Heading>{t('ai.result.issueArticles')}</Heading>
            <Box component='ol' sx={{ m: 0, paddingInlineStart: '20px' }}>
              {(result.articles || []).map(a => (
                <Typography component='li' key={a.article.id} sx={{ mb: 1.5 }}>
                  <Typography component='span' sx={{ fontWeight: 600 }}>
                    {a.article.title}
                  </Typography>
                  <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    {a.reason}
                  </Typography>
                </Typography>
              ))}
            </Box>
          </>
        )
      default:
        return null
    }
  }

  return (
    <Box dir={dir}>
      {body()}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 4, mt: 4, color: 'text.disabled' }}>
        {answer.readingMinutes ? (
          <Typography variant='caption'>{t('ai.readingMinutes', { count: answer.readingMinutes })}</Typography>
        ) : null}
        <Typography variant='caption'>{t('ai.model', { model: answer.model })}</Typography>
        {answer.cached ? <Typography variant='caption'>{t('ai.cached')}</Typography> : null}
        {onAgain ? (
          <Button size='small' variant='text' onClick={onAgain} sx={{ ms: 'auto', py: 0 }}>
            {t('ai.again')}
          </Button>
        ) : null}
      </Box>
    </Box>
  )
}

export default AiResult

// The parts of the smart-card form (/admin/cards/{id}): profile, links, books and events. They edit one
// `form` object that the page saves in a single PUT /api/admin/cards/{id}. The main fields are shown first;
// the ones a card rarely needs wait under "More details", and fixed lists are choices instead of free text.

// ** React Imports
import { useState } from 'react'

// ** MUI Imports
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Collapse from '@mui/material/Collapse'
import FormControlLabel from '@mui/material/FormControlLabel'
import Grid from '@mui/material/Grid'
import MenuItem from '@mui/material/MenuItem'
import Switch from '@mui/material/Switch'
import Typography from '@mui/material/Typography'

// ** Third Party Imports
import { useTranslation } from 'react-i18next'

// ** Custom Components
import CustomTextField from 'src/@core/components/mui/text-field'
import Icon from 'src/@core/components/icon'
import RowsEditor from 'src/views/admin/cards/RowsEditor'
import { inLanguage } from 'src/configs/community'
import { BOOK_FORMATS, CARD_KINDS, EVENT_TYPES, LINK_ICONS, LINK_TYPES, pick } from 'src/views/site/cards/helpers'

export const emptyCard = {
  slug: '',
  kind: 'author',
  status: 'draft',
  nameAr: '',
  nameEn: '',
  headlineAr: '',
  headlineEn: '',
  bioAr: '',
  bioEn: '',
  photoUrl: '',
  color: '#9A5B13',
  email: '',
  phone: '',
  publisherAr: '',
  publisherEn: '',
  rightsAr: '',
  rightsEn: '',
  acceptsRequests: true,
  newsletterEnabled: true,
  links: [],
  books: [],
  events: []
}

// A page address for a new card, so nobody has to invent one; it can still be changed under "More details".
export const newSlug = () => `card-${Math.random().toString(36).slice(2, 8)}`

// Card colours to pick with one click: Hinnah's amber, the magazine's maroon and gold, and three calm tones.
const COLORS = ['#9A5B13', '#6B0F26', '#C5A059', '#1A1A1A', '#1F5F8B', '#2E7D5B']

// Ready copyright lines (texts `admin.cards.form.rightsOptions.*`); "other" opens a free text.
const RIGHTS = ['author', 'publisher', 'shared', 'cc']

// What a link of each type asks for. Social accounts and WhatsApp need only the account or the number, and
// an email only the address: the full address is built here (the server accepts https:, mailto: and tel:).
const LINK_PREFIX = {
  email: 'mailto:',
  whatsapp: 'https://wa.me/',
  x: 'https://x.com/',
  instagram: 'https://instagram.com/',
  facebook: 'https://facebook.com/',
  linkedin: 'https://linkedin.com/in/',
  youtube: 'https://youtube.com/@',
  tiktok: 'https://tiktok.com/@'
}

const linkInput = type =>
  type === 'email' ? 'email' : type === 'whatsapp' ? 'phone' : LINK_PREFIX[type] ? 'handle' : 'url'

const shownUrl = link => {
  const prefix = LINK_PREFIX[link.type]

  return prefix && link.url?.startsWith(prefix) ? link.url.slice(prefix.length) : link.url || ''
}

const toUrl = (type, value) => {
  const text = value.trim()
  const prefix = LINK_PREFIX[type]
  if (!prefix || !text || /^(https?:\/\/|mailto:|tel:)/i.test(text)) return text

  return prefix + (type === 'whatsapp' ? text.replace(/\D/g, '') : text.replace(/^@/, ''))
}

// Publication years to choose from, newest first.
const YEARS = Array.from({ length: new Date().getFullYear() + 2 - 1950 }, (_, i) => new Date().getFullYear() + 1 - i)

// Programme times every five minutes up to five hours.
const MINUTES = Array.from({ length: 61 }, (_, i) => i * 5)

// "2026-11-20T19:00" for <input type='datetime-local'>, in the browser's time zone.
export const toLocalInput = iso => {
  if (!iso) return ''
  const date = new Date(iso)
  const pad = n => String(n).padStart(2, '0')

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes()
  )}`
}

// Text fields of one object: `<TextFor obj={book} set={patch} name='titleAr' label='...' />`.
const TextFor = ({ obj, set, name, label, disabled, ...extra }) => (
  <CustomTextField
    fullWidth
    label={label}
    value={obj[name] ?? ''}
    disabled={disabled}
    onChange={e => set({ [name]: e.target.value })}
    {...extra}
  />
)

// A text the card keeps in both languages, asked in the card's community language only ('name' → nameAr or
// nameEn); the server copies it into the other language (CLAUDE.md, "Language communities").
const Local = ({ obj, set, name, prefix, lang, disabled, sm = 12, ...extra }) => {
  const { t } = useTranslation()

  return (
    <Grid item xs={12} sm={sm}>
      <TextFor
        obj={obj}
        set={set}
        name={inLanguage(name, lang)}
        label={t(`${prefix}.${name}`)}
        disabled={disabled}
        {...extra}
      />
    </Grid>
  )
}

// Fields a card rarely needs, folded under one button.
const More = ({ children }) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  return (
    <Grid item xs={12}>
      <Button
        size='small'
        onClick={() => setOpen(value => !value)}
        startIcon={<Icon icon='tabler:adjustments-horizontal' />}
        endIcon={<Icon icon={open ? 'tabler:chevron-up' : 'tabler:chevron-down'} />}
      >
        {t('admin.cards.more')}
      </Button>
      <Collapse in={open}>
        <Grid container spacing={4} sx={{ pt: 4 }}>
          {children}
        </Grid>
      </Collapse>
    </Grid>
  )
}

const ColorPicker = ({ value, onChange, disabled }) => {
  const { t } = useTranslation()

  return (
    <Box>
      <Typography variant='body2' sx={{ mb: 1.5 }}>
        {t('admin.cards.form.color')}
      </Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
        {COLORS.map(color => (
          <Box
            key={color}
            component='button'
            type='button'
            disabled={disabled}
            aria-label={color}
            aria-pressed={value?.toLowerCase() === color.toLowerCase()}
            onClick={() => onChange(color)}
            sx={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              border: 0,
              cursor: disabled ? 'default' : 'pointer',
              bgcolor: color,
              color: 'common.white',
              display: 'grid',
              placeItems: 'center',
              outline: theme =>
                value?.toLowerCase() === color.toLowerCase() ? `2px solid ${theme.palette.primary.main}` : 'none',
              outlineOffset: 2
            }}
          >
            {value?.toLowerCase() === color.toLowerCase() ? <Icon icon='tabler:check' fontSize='1.1rem' /> : null}
          </Box>
        ))}
        <Box
          component='label'
          title={t('admin.cards.form.otherColor')}
          sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, cursor: 'pointer', color: 'text.secondary' }}
        >
          <Icon icon='tabler:palette' />
          <input
            type='color'
            value={value || '#9A5B13'}
            disabled={disabled}
            onChange={e => onChange(e.target.value)}
            style={{ width: 34, height: 34, padding: 0, border: 0, background: 'none' }}
          />
        </Box>
      </Box>
    </Box>
  )
}

const RightsField = ({ form, set, lang, disabled }) => {
  const { t } = useTranslation()
  const p = 'admin.cards.form'
  const field = inLanguage('rights', lang)
  const current = form[field] || ''
  const preset = RIGHTS.find(key => t(`${p}.rightsOptions.${key}`) === current)
  const [custom, setCustom] = useState(false)
  const choice = custom || (current && !preset) ? 'other' : preset || ''

  const choose = value => {
    setCustom(value === 'other')
    if (value !== 'other') set({ [field]: value ? t(`${p}.rightsOptions.${value}`) : '' })
  }

  return (
    <>
      <Grid item xs={12} sm={6}>
        <CustomTextField
          select
          fullWidth
          label={t(`${p}.rights`)}
          value={choice}
          disabled={disabled}
          onChange={e => choose(e.target.value)}
          SelectProps={{ displayEmpty: true }}
        >
          <MenuItem value=''>{t(`${p}.rightsOptions.none`)}</MenuItem>
          {RIGHTS.map(key => (
            <MenuItem key={key} value={key}>
              {t(`${p}.rightsOptions.${key}`)}
            </MenuItem>
          ))}
          <MenuItem value='other'>{t(`${p}.rightsOptions.other`)}</MenuItem>
        </CustomTextField>
      </Grid>
      {choice === 'other' ? (
        <Grid item xs={12}>
          <TextFor obj={form} set={set} name={field} label={t(`${p}.rightsText`)} disabled={disabled} />
        </Grid>
      ) : null}
    </>
  )
}

export const ProfileTab = ({ form, set, lang, disabled }) => {
  const { t } = useTranslation()
  const p = 'admin.cards.form'

  return (
    <Grid container spacing={4}>
      <Local obj={form} set={set} name='name' prefix={p} lang={lang} disabled={disabled} sm={6} required />
      <Grid item xs={12} sm={6}>
        <TextFor obj={form} set={set} name='kind' label={t(`${p}.kind`)} disabled={disabled} select>
          {CARD_KINDS.map(kind => (
            <MenuItem key={kind} value={kind}>
              {t(`cards.kinds.${kind}`)}
            </MenuItem>
          ))}
        </TextFor>
      </Grid>
      <Local obj={form} set={set} name='headline' prefix={p} lang={lang} disabled={disabled} />
      <Local obj={form} set={set} name='bio' prefix={p} lang={lang} disabled={disabled} multiline minRows={4} />
      <Grid item xs={12}>
        <TextFor
          obj={form}
          set={set}
          name='photoUrl'
          label={t(`${p}.photoUrl`)}
          disabled={disabled}
          helperText={t(`${p}.urlHelp`)}
          inputProps={{ dir: 'ltr' }}
        />
      </Grid>
      <Grid item xs={12}>
        <ColorPicker value={form.color} onChange={color => set({ color })} disabled={disabled} />
      </Grid>
      <Grid item xs={12} sx={{ display: 'flex', flexDirection: 'column' }}>
        <FormControlLabel
          control={
            <Switch
              checked={form.status === 'published'}
              disabled={disabled}
              onChange={e => set({ status: e.target.checked ? 'published' : 'draft' })}
            />
          }
          label={t(`${p}.published`)}
        />
        <FormControlLabel
          control={
            <Switch
              checked={form.acceptsRequests}
              disabled={disabled}
              onChange={e => set({ acceptsRequests: e.target.checked })}
            />
          }
          label={t(`${p}.acceptsRequests`)}
        />
        <FormControlLabel
          control={
            <Switch
              checked={form.newsletterEnabled}
              disabled={disabled}
              onChange={e => set({ newsletterEnabled: e.target.checked })}
            />
          }
          label={t(`${p}.newsletterEnabled`)}
        />
      </Grid>
      <More>
        <Grid item xs={12} sm={6}>
          <TextFor obj={form} set={set} name='email' type='email' label={t(`${p}.email`)} disabled={disabled} />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextFor
            obj={form}
            set={set}
            name='phone'
            type='tel'
            label={t(`${p}.phone`)}
            disabled={disabled}
            inputProps={{ dir: 'ltr' }}
          />
        </Grid>
        {form.kind === 'author' ? (
          <>
            <Local obj={form} set={set} name='publisher' prefix={p} lang={lang} disabled={disabled} sm={6} />
            <RightsField form={form} set={set} lang={lang} disabled={disabled} />
          </>
        ) : null}
        <Grid item xs={12}>
          <TextFor
            obj={form}
            set={set}
            name='slug'
            label={t(`${p}.slug`)}
            disabled={disabled}
            helperText={t(`${p}.slugHelp`)}
            inputProps={{ dir: 'ltr' }}
            onChange={e => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })}
          />
        </Grid>
      </More>
    </Grid>
  )
}

export const LinksTab = ({ form, set, lang, disabled }) => {
  const { t } = useTranslation()
  const p = 'admin.cards.links'

  return (
    <RowsEditor
      rows={form.links}
      onChange={links => set({ links })}
      newRow={() => ({ type: 'website', labelAr: '', labelEn: '', url: '' })}
      addLabel={t(`${p}.add`)}
      emptyLabel={t(`${p}.empty`)}
      disabled={disabled}
      titleOf={link => (
        <Box component='span' sx={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
          <Icon icon={LINK_ICONS[link.type]} />
          {pick(link, 'label', lang) || t(`cards.linkTypes.${link.type}`)}
        </Box>
      )}
    >
      {(link, patch) => {
        const input = linkInput(link.type)

        return (
          <Grid container spacing={4}>
            <Grid item xs={12} sm={4}>
              <TextFor obj={link} set={patch} name='type' label={t(`${p}.type`)} disabled={disabled} select>
                {LINK_TYPES.map(type => (
                  <MenuItem key={type} value={type}>
                    <Box component='span' sx={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                      <Icon icon={LINK_ICONS[type]} fontSize='1.1rem' />
                      {t(`cards.linkTypes.${type}`)}
                    </Box>
                  </MenuItem>
                ))}
              </TextFor>
            </Grid>
            <Grid item xs={12} sm={8}>
              <CustomTextField
                fullWidth
                label={t(`${p}.input.${input}`)}
                helperText={t(`${p}.inputHelp.${input}`)}
                value={shownUrl(link)}
                disabled={disabled}
                type={input === 'email' ? 'email' : input === 'phone' ? 'tel' : 'text'}
                onChange={e => patch({ url: toUrl(link.type, e.target.value) })}
                onBlur={e => {
                  const text = e.target.value.trim()
                  if (input === 'url' && text && !/^(https:\/\/|mailto:|tel:)/i.test(text)) {
                    patch({ url: `https://${text.replace(/^http:\/\//i, '')}` })
                  }
                }}
                inputProps={{ dir: 'ltr' }}
              />
            </Grid>
          </Grid>
        )
      }}
    </RowsEditor>
  )
}

export const BooksTab = ({ form, set, lang, disabled }) => {
  const { t } = useTranslation()
  const p = 'admin.cards.books'

  return (
    <RowsEditor
      rows={form.books}
      onChange={books => set({ books })}
      newRow={() => ({ titleAr: '', titleEn: '', isbn: '', format: 'print', year: '', coverUrl: '', storeUrl: '' })}
      addLabel={t(`${p}.add`)}
      emptyLabel={t(`${p}.empty`)}
      disabled={disabled}
      titleOf={(book, index) => pick(book, 'title', lang) || `${t(`${p}.book`)} ${index + 1}`}
    >
      {(book, patch) => (
        <Grid container spacing={4}>
          <Local obj={book} set={patch} name='title' prefix={p} lang={lang} disabled={disabled} sm={8} required />
          <Grid item xs={12} sm={4}>
            <TextFor obj={book} set={patch} name='format' label={t(`${p}.format`)} disabled={disabled} select>
              {BOOK_FORMATS.map(format => (
                <MenuItem key={format} value={format}>
                  {t(`cards.bookFormats.${format}`)}
                </MenuItem>
              ))}
            </TextFor>
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextFor
              obj={book}
              set={patch}
              name='year'
              label={t(`${p}.year`)}
              disabled={disabled}
              select
              SelectProps={{ displayEmpty: true }}
            >
              <MenuItem value=''>{t(`${p}.noYear`)}</MenuItem>
              {(book.year && !YEARS.includes(Number(book.year)) ? [Number(book.year), ...YEARS] : YEARS).map(year => (
                <MenuItem key={year} value={year}>
                  {year}
                </MenuItem>
              ))}
            </TextFor>
          </Grid>
          <Grid item xs={12} sm={8}>
            <TextFor
              obj={book}
              set={patch}
              name='storeUrl'
              label={t(`${p}.storeUrl`)}
              disabled={disabled}
              inputProps={{ dir: 'ltr' }}
            />
          </Grid>
          <More>
            <Local
              obj={book}
              set={patch}
              name='description'
              prefix={p}
              lang={lang}
              disabled={disabled}
              multiline
              minRows={2}
            />
            <Grid item xs={12} sm={4}>
              <TextFor
                obj={book}
                set={patch}
                name='isbn'
                label={t(`${p}.isbn`)}
                disabled={disabled}
                inputProps={{ dir: 'ltr' }}
              />
            </Grid>
            <Grid item xs={12} sm={8}>
              <TextFor
                obj={book}
                set={patch}
                name='coverUrl'
                label={t(`${p}.coverUrl`)}
                disabled={disabled}
                inputProps={{ dir: 'ltr' }}
              />
            </Grid>
          </More>
        </Grid>
      )}
    </RowsEditor>
  )
}

export const EventsTab = ({ form, set, lang, disabled }) => {
  const { t } = useTranslation()
  const p = 'admin.cards.events'
  const bookTitle = inLanguage('title', lang)
  const books = form.books.filter(book => book[bookTitle])

  return (
    <RowsEditor
      rows={form.events}
      onChange={events => set({ events })}
      newRow={() => ({
        type: 'launch',
        titleAr: '',
        titleEn: '',
        startsAt: '',
        locationAr: '',
        locationEn: '',
        summaryAr: '',
        summaryEn: '',
        liveUrl: '',
        bookTitle: '',
        programme: []
      })}
      addLabel={t(`${p}.add`)}
      emptyLabel={t(`${p}.empty`)}
      disabled={disabled}
      titleOf={(event, index) => pick(event, 'title', lang) || `${t(`${p}.event`)} ${index + 1}`}
    >
      {(event, patch) => (
        <Grid container spacing={4}>
          <Local obj={event} set={patch} name='title' prefix={p} lang={lang} disabled={disabled} required />
          <Grid item xs={12} sm={6}>
            <TextFor obj={event} set={patch} name='type' label={t(`${p}.type`)} disabled={disabled} select>
              {EVENT_TYPES.map(type => (
                <MenuItem key={type} value={type}>
                  {t(`cards.eventTypes.${type}`)}
                </MenuItem>
              ))}
            </TextFor>
          </Grid>
          <Grid item xs={12} sm={6}>
            <CustomTextField
              fullWidth
              type='datetime-local'
              label={t(`${p}.startsAt`)}
              disabled={disabled}
              value={toLocalInput(event.startsAt)}
              onChange={e => patch({ startsAt: e.target.value ? new Date(e.target.value).toISOString() : '' })}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Local obj={event} set={patch} name='location' prefix={p} lang={lang} disabled={disabled} />
          <More>
            <Local
              obj={event}
              set={patch}
              name='summary'
              prefix={p}
              lang={lang}
              disabled={disabled}
              multiline
              minRows={2}
            />
            {books.length ? (
              <Grid item xs={12} sm={6}>
                <TextFor
                  obj={event}
                  set={patch}
                  name='bookTitle'
                  label={t(`${p}.bookTitle`)}
                  disabled={disabled}
                  select
                  SelectProps={{ displayEmpty: true }}
                >
                  <MenuItem value=''>{t(`${p}.noBook`)}</MenuItem>
                  {books.map((book, index) => (
                    <MenuItem key={book.id || index} value={book[bookTitle]}>
                      {book[bookTitle]}
                    </MenuItem>
                  ))}
                </TextFor>
              </Grid>
            ) : null}
            <Grid item xs={12} sm={books.length ? 6 : 12}>
              <TextFor
                obj={event}
                set={patch}
                name='liveUrl'
                label={t(`${p}.liveUrl`)}
                helperText={t(`${p}.liveUrlHelp`)}
                disabled={disabled}
                inputProps={{ dir: 'ltr' }}
              />
            </Grid>
            <Grid item xs={12}>
              <Typography sx={{ fontWeight: 600, mb: 3 }}>{t(`${p}.programme`)}</Typography>
              <RowsEditor
                dense
                rows={event.programme}
                onChange={programme => patch({ programme })}
                newRow={() => ({
                  minute: event.programme.length ? Number(event.programme[event.programme.length - 1].minute) + 10 : 0,
                  titleAr: '',
                  titleEn: ''
                })}
                addLabel={t(`${p}.addStep`)}
                disabled={disabled}
                titleOf={step => t('cards.event.minute', { minute: Number(step.minute) || 0 })}
              >
                {(step, patchStep) => (
                  <Grid container spacing={3}>
                    <Grid item xs={12} sm={3}>
                      <TextFor
                        obj={step}
                        set={patchStep}
                        name='minute'
                        label={t(`${p}.minute`)}
                        disabled={disabled}
                        select
                      >
                        {(MINUTES.includes(Number(step.minute)) ? MINUTES : [Number(step.minute), ...MINUTES]).map(
                          minute => (
                            <MenuItem key={minute} value={minute}>
                              {t('cards.event.minute', { minute })}
                            </MenuItem>
                          )
                        )}
                      </TextFor>
                    </Grid>
                    <Grid item xs={12} sm={9}>
                      <TextFor
                        obj={step}
                        set={patchStep}
                        name={inLanguage('title', lang)}
                        label={t(`${p}.step`)}
                        disabled={disabled}
                      />
                    </Grid>
                  </Grid>
                )}
              </RowsEditor>
            </Grid>
          </More>
        </Grid>
      )}
    </RowsEditor>
  )
}

// The membership tree (مشجرة العضوية) of one card, shared by the dashboard and the member's own page.
// `api` is `/api/admin/memberships` (staff: the whole main membership) or `/api/me/cards` (a member: the branch under
// their own card). From a member: add a sub-member, edit it, move it with its branch, and export the tree; search
// keeps the matching members and the members above them.

// ** React Imports
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'

// ** Next Import
import Link from 'next/link'

// ** MUI Imports
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useTheme } from '@mui/material/styles'

// ** Third Party Imports
import axios from 'axios'
import { useTranslation } from 'react-i18next'

// ** Custom Components
import CustomTextField from 'src/@core/components/mui/text-field'
import Icon from 'src/@core/components/icon'
import HinnahLoader from 'src/@core/components/spinner/HinnahLoader'
import { localName, pickLang } from 'src/views/admin/billing/format'
import MemberDialog from './MemberDialog'
import TransferDialog from './TransferDialog'
import { STATUS_COLORS, TYPE_COLORS, TYPE_ICONS } from './helpers'

const matches = (node, query) => {
  const text = `${node.holder.nameAr || ''} ${node.holder.nameEn || ''} ${node.code}`.toLowerCase()

  return text.includes(query) || node.code.replace(/-/g, '').toLowerCase().includes(query.replace(/-/g, ''))
}

// `staff`: dashboard rights ({ add, edit, transfer, open }); a member's rights come from the tree's settings.
const MembershipTree = ({ api, cardId, staff, onChanged }) => {
  const { t, i18n } = useTranslation()
  const lang = pickLang(i18n)
  const theme = useTheme()
  const [tree, setTree] = useState(null)
  const [failed, setFailed] = useState(false)
  const [search, setSearch] = useState('')
  const [collapsed, setCollapsed] = useState({})
  const [dialog, setDialog] = useState(null)

  const load = useCallback(() => {
    axios
      .get(`${api}/${cardId}/tree`)
      .then(({ data }) => {
        setTree(data.data)
        setFailed(false)
      })
      .catch(() => setFailed(true))
  }, [api, cardId])

  useEffect(load, [load])

  const children = useMemo(() => {
    const map = {}
    ;(tree?.nodes || []).forEach(node => {
      const key = node.parentId || 'top'
      map[key] = [...(map[key] || []), node]
    })

    return map
  }, [tree])

  // With a search, only the matching members and everyone above them stay.
  const visible = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!tree || !query) return null
    const byId = Object.fromEntries(tree.nodes.map(node => [node.id, node]))
    const keep = new Set()
    tree.nodes
      .filter(node => matches(node, query))
      .forEach(node => {
        for (let current = node; current && !keep.has(current.id); current = byId[current.parentId])
          keep.add(current.id)
      })

    return keep
  }, [tree, search])

  if (failed) return <Alert severity='error'>{t('errors.network_error')}</Alert>
  if (!tree) return <HinnahLoader size={36} />

  const settings = tree.settings
  const rights = staff || { add: settings.canAdd, edit: true, transfer: settings.canTransfer, open: false }
  const top = tree.nodes[0]
  const subCount = tree.nodes.filter(node => node.level === 'sub').length

  const changed = () => {
    load()
    onChanged?.()
  }

  const renderNode = node => {
    if (visible && !visible.has(node.id)) return null
    const kids = children[node.id] || []
    const open = !collapsed[node.id] || Boolean(visible)
    const isTop = node.id === top.id
    const canAdd = rights.add && node.valid && node.childTypes.length > 0 && node.depth < settings.maxDepth
    const canEdit = rights.edit && (staff || !isTop)
    const canMove = rights.transfer && (staff || !isTop)
    const highlighted = node.id === tree.focusId || (visible && matches(node, search.trim().toLowerCase()))

    return (
      <Fragment key={node.id}>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            py: 1.5,
            px: 2,
            borderRadius: 1,
            backgroundColor: highlighted ? 'action.selected' : 'transparent',
            '&:hover': { backgroundColor: 'action.hover' }
          }}
        >
          <IconButton
            size='small'
            disabled={kids.length === 0}
            sx={{ visibility: kids.length ? 'visible' : 'hidden' }}
            onClick={() => setCollapsed(state => ({ ...state, [node.id]: open }))}
            aria-label={t(open ? 'membership.tree.collapse' : 'membership.tree.expand')}
          >
            <Icon
              icon={
                open
                  ? 'tabler:chevron-down'
                  : theme.direction === 'rtl'
                  ? 'tabler:chevron-left'
                  : 'tabler:chevron-right'
              }
              fontSize='1rem'
            />
          </IconButton>
          <Box
            sx={{
              width: 30,
              height: 30,
              flexShrink: 0,
              borderRadius: 1.5,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              backgroundColor: TYPE_COLORS[node.type]
            }}
          >
            <Icon icon={TYPE_ICONS[node.type]} fontSize='1rem' />
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
              <Typography sx={{ fontWeight: 500 }}>{localName(node.holder, 'name', lang)}</Typography>
              {node.level === 'primary' ? (
                <Chip size='small' skin='light' color='primary' label={t('membership.tree.level.primary')} />
              ) : null}
              {node.relationship ? (
                <Chip size='small' skin='light' label={t(`membership.tree.relationship.${node.relationship}`)} />
              ) : null}
              <Chip
                size='small'
                skin='light'
                color={STATUS_COLORS[node.status]}
                label={t(`membership.status.${node.status}`)}
              />
            </Box>
            <Typography variant='caption' sx={{ color: 'text.secondary' }}>
              <Box component='span' dir='ltr' sx={{ fontFamily: 'monospace' }}>
                {node.code}
              </Box>
              {' · '}
              {t(`membership.types.${node.type}`)}
              {kids.length ? ` · ${t('membership.tree.subCount', { count: kids.length })}` : ''}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', flexShrink: 0 }}>
            {canAdd ? (
              <Tooltip title={t('membership.tree.addSub')}>
                <IconButton size='small' onClick={() => setDialog({ kind: 'add', node })}>
                  <Icon icon='tabler:user-plus' fontSize='1.1rem' />
                </IconButton>
              </Tooltip>
            ) : null}
            {canEdit ? (
              <Tooltip title={t('membership.tree.edit')}>
                <IconButton size='small' onClick={() => setDialog({ kind: 'edit', node })}>
                  <Icon icon='tabler:edit' fontSize='1.1rem' />
                </IconButton>
              </Tooltip>
            ) : null}
            {canMove ? (
              <Tooltip title={t('membership.tree.transfer')}>
                <IconButton size='small' onClick={() => setDialog({ kind: 'transfer', node })}>
                  <Icon icon='tabler:arrows-move' fontSize='1.1rem' />
                </IconButton>
              </Tooltip>
            ) : null}
            {rights.open && node.id !== tree.focusId ? (
              <Tooltip title={t('membership.tree.open')}>
                <IconButton size='small' component={Link} href={`/admin/memberships/${node.id}/`}>
                  <Icon icon='tabler:external-link' fontSize='1.1rem' />
                </IconButton>
              </Tooltip>
            ) : null}
          </Box>
        </Box>
        {open && kids.length ? (
          <Box
            sx={{
              marginInlineStart: '22px',
              paddingInlineStart: '10px',
              borderInlineStart: `2px solid ${theme.palette.divider}`
            }}
          >
            {kids.map(renderNode)}
          </Box>
        ) : null}
      </Fragment>
    )
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap', alignItems: 'center', mb: 4 }}>
        <Chip label={t('membership.tree.count.total', { count: tree.nodes.length })} />
        {staff ? (
          <Chip
            color='primary'
            skin='light'
            label={t('membership.tree.count.primary', { count: tree.nodes.length - subCount })}
          />
        ) : null}
        <Chip color='info' skin='light' label={t('membership.tree.count.sub', { count: subCount })} />
        <Box sx={{ flex: 1 }} />
        <CustomTextField
          size='small'
          value={search}
          placeholder={t('membership.tree.search')}
          onChange={e => setSearch(e.target.value)}
          sx={{ minWidth: { sm: 260 } }}
        />
        <Button
          variant='tonal'
          size='small'
          component='a'
          href={`${api}/${tree.rootId}/tree/export`}
          startIcon={<Icon icon='tabler:file-spreadsheet' />}
        >
          {t('membership.tree.export')}
        </Button>
      </Box>
      {visible && visible.size === 0 ? (
        <Typography sx={{ color: 'text.secondary' }}>{t('membership.tree.noMatch')}</Typography>
      ) : (
        renderNode(top)
      )}
      <MemberDialog
        api={api}
        staff={Boolean(staff)}
        relationships={settings.relationships}
        mode={dialog?.kind === 'edit' ? 'edit' : 'add'}
        node={dialog?.kind === 'add' || dialog?.kind === 'edit' ? dialog.node : null}
        onClose={() => setDialog(null)}
        onSaved={changed}
      />
      <TransferDialog
        api={api}
        staff={Boolean(staff)}
        tree={tree}
        relationships={settings.relationships}
        node={dialog?.kind === 'transfer' ? dialog.node : null}
        onClose={() => setDialog(null)}
        onMoved={changed}
      />
    </Box>
  )
}

export default MembershipTree

/* eslint-disable @typescript-eslint/no-var-requires */
// `npm run fast`: serve the production build in `.next-prod` with `next start` (every page opens at once), and
// build it first only when it is missing or a file it is made from changed since. A full build takes ~5 min on
// the owner's hard disk, so starting again without code changes should not pay for it. `npm run fast -- --build`
// forces a build; other arguments go to `next start` (e.g. `-- -p 3001`).
const fs = require('fs')
const path = require('path')
const { spawnSync, spawn } = require('child_process')

const root = path.join(__dirname, '..')
const buildId = path.join(root, '.next-prod', 'BUILD_ID')
const next = require.resolve('next/dist/bin/next')

// What the build is made from. `public/` is left out: `next start` serves it (and the locale files) from disk.
const SOURCES = ['src', 'styles', 'next.config.js', 'package.json', 'package-lock.json', 'jsconfig.json', '.env', '.env.local', '.env.production', '.env.production.local']

function newestChange(file) {
  let stat
  try {
    stat = fs.statSync(file)
  } catch {
    return 0
  }
  if (!stat.isDirectory()) return stat.mtimeMs

  return fs.readdirSync(file).reduce((newest, name) => Math.max(newest, newestChange(path.join(file, name))), stat.mtimeMs)
}

function needsBuild() {
  if (process.argv.includes('--build')) return 'asked with --build'
  if (!fs.existsSync(buildId)) return 'no finished build in .next-prod'
  const built = fs.statSync(buildId).mtimeMs
  const changed = SOURCES.find(source => newestChange(path.join(root, source)) > built)

  return changed ? `${changed} changed since the last build` : null
}

const reason = needsBuild()
if (reason) {
  console.log(`> Building (${reason}); this takes a few minutes...`)
  const build = spawnSync(process.execPath, [next, 'build', '--turbopack', '--no-lint'], { cwd: root, stdio: 'inherit' })
  if (build.status !== 0) process.exit(build.status || 1)
} else {
  console.log('> No changes since the last build: starting it as it is (npm run fast -- --build to rebuild).')
}

const args = process.argv.slice(2).filter(arg => arg !== '--build')
const server = spawn(process.execPath, [next, 'start', ...args], { cwd: root, stdio: 'inherit' })
server.on('exit', code => process.exit(code || 0))

// Runs the Playwright browser suite against the built site, served by the API the
// way production serves it (Site:Root), instead of against the Vite dev server.
//
//   pnpm test:a11y:built [playwright arguments, e.g. a file list]
//
// The dev server compiles on demand, answers every address with the document and
// slows under eight workers, which made the timing specs flaky. The built site is
// what visitors get, and it takes a parallel run. The dev servers on 5080 and 5173
// are left alone: this starts its own API on another port and stops it again.
//
// VOXLIB_WORKERS sets the worker count (default 8); an explicit workers option on the command line wins.
// VOXLIB_REUSE_BUILD=1 skips the build and runs on the one already in build/client,
// which holds the origin of the run that made it (port 5090 unless that was busy).

import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const repo = resolve(frontend, '..')
const apiProject = join(repo, 'backend/src/VoxLib.Api')
const apiDll = join(apiProject, 'bin/Debug/net10.0/VoxLib.Api.dll')
const siteRoot = join(frontend, 'build/client')

/** The suite signs up accounts and writes to the local database: never anywhere else. */
function assertLocal(origin) {
  const { hostname } = new URL(origin)

  if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
    console.error(
      `Refusing to run the browser suite against ${origin}: only localhost or 127.0.0.1.`,
    )
    process.exit(2)
  }
}

if (process.env.VOXLIB_WEB_ORIGIN) assertLocal(process.env.VOXLIB_WEB_ORIGIN)

/** 5090 if it is free, otherwise any free port. */
function freePort() {
  const attempt = (port) =>
    new Promise((resolvePort, reject) => {
      const server = createServer()

      server.once('error', reject)
      server.listen(port, '127.0.0.1', () => {
        const { port: bound } = server.address()

        server.close(() => resolvePort(bound))
      })
    })

  return attempt(5090).catch(() => attempt(0))
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', cwd: repo, ...options })

  if (result.status !== 0) process.exit(result.status ?? 1)
}

let api = null

function startApi(port, extra = {}) {
  const origin = `http://localhost:${port}`

  api = spawn('dotnet', [apiDll], {
    cwd: apiProject,
    stdio: ['ignore', 'inherit', 'inherit'],
    env: {
      ...process.env,
      ASPNETCORE_ENVIRONMENT: 'Development',
      ASPNETCORE_URLS: origin,
      App__BaseAddress: origin,
      // The development file logs every SQL command, which buries the suite's own output.
      Logging__LogLevel__Default: 'Warning',
      ...extra,
    },
  })

  return origin
}

function stopApi() {
  if (!api) return Promise.resolve()

  const running = api

  api = null

  return new Promise((done) => {
    if (running.exitCode !== null) return done()
    running.once('exit', () => done())
    running.kill('SIGTERM')
    setTimeout(() => running.kill('SIGKILL'), 10_000).unref()
  })
}

async function waitForHealth(origin) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (api?.exitCode != null) throw new Error('The API stopped before it answered /health.')

    try {
      if ((await fetch(`${origin}/health`)).ok) return
    } catch {
      // Not listening yet.
    }

    await new Promise((wait) => setTimeout(wait, 500))
  }

  throw new Error(`${origin}/health did not answer within a minute.`)
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await stopApi()
    process.exit(130)
  })
}

async function main() {
  const port = await freePort()
  const origin = `http://localhost:${port}`

  assertLocal(origin)

  run('dotnet', ['build', join(apiProject, 'VoxLib.Api.csproj'), '--nologo', '-v', 'q'])

  if (process.env.VOXLIB_REUSE_BUILD !== '1') {
    // The build prerenders the catalogue from a running API and writes the site's
    // own origin into the pages, so it gets an API of its own, without a site, and
    // the origin the suite will use.
    startApi(port)
    await waitForHealth(origin)
    run('pnpm', ['--filter', 'frontend', 'build'], {
      env: { ...process.env, VOXLIB_API_ORIGIN: origin, VOXLIB_SITE_ORIGIN: origin },
    })
    await stopApi()
  }

  startApi(port, { Site__Root: siteRoot })
  await waitForHealth(origin)

  const extra = process.argv.slice(2)
  const workers = extra.some((argument) => argument.startsWith('--workers'))
    ? []
    : [`--workers=${process.env.VOXLIB_WORKERS ?? 8}`]

  const tests = spawn('pnpm', ['exec', 'playwright', 'test', ...workers, ...extra], {
    cwd: frontend,
    stdio: 'inherit',
    env: {
      ...process.env,
      VOXLIB_WEB_ORIGIN: origin,
      VOXLIB_API_ORIGIN: origin,
      VOXLIB_BUILT: '1',
    },
  })

  const code = await new Promise((done) => tests.once('exit', (status) => done(status ?? 1)))

  await stopApi()
  process.exit(code)
}

main().catch(async (error) => {
  console.error(error.message)
  await stopApi()
  process.exit(1)
})

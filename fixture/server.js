import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { book, cancel, createState, defectsFromEnv, signIn, signOut } from './rules.js'

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public')
const defects = defectsFromEnv()
let state = createState()

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
}

function json(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(payload)
}

function tokenOf(req) {
  const match = String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i)
  return match ? match[1] : ''
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > 20_000) {
        reject(Object.assign(new Error('Body is too large.'), { status: 413 }))
        req.destroy()
      } else {
        chunks.push(chunk)
      }
    })
    req.on('end', () => {
      if (!chunks.length) return resolve({})
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(Object.assign(new Error('JSON body is required.'), { status: 400 }))
      }
    })
    req.on('error', reject)
  })
}

function requireSession(req) {
  const email = state.sessions.get(tokenOf(req))
  if (!email) return { status: 401, error: 'Sign in is required.' }
  return { email }
}

function resolveStatic(pathname) {
  const requestPath = pathname === '/' ? '/index.html' : pathname
  const rootDir = path.resolve(publicDir)
  const file = path.resolve(rootDir, `.${requestPath}`)
  if (file !== rootDir && !file.startsWith(rootDir + path.sep)) return null
  return file
}

async function handler(req, res) {
  const url = new URL(req.url || '/', 'http://127.0.0.1')
  try {
    if (req.method === 'GET' && url.pathname === '/health') {
      return json(res, 200, { ok: true, defects })
    }
    if (req.method === 'POST' && url.pathname === '/api/reset') {
      state = createState()
      return json(res, 200, { ok: true })
    }
    if (req.method === 'POST' && url.pathname === '/api/session') {
      const result = signIn(state, await readBody(req), defects)
      if (result.status !== 200) return json(res, result.status, { error: result.error })
      return json(res, 200, { token: result.token, email: result.email })
    }
    if (req.method === 'DELETE' && url.pathname === '/api/session') {
      return json(res, 200, signOut(state, tokenOf(req)))
    }
    if (req.method === 'GET' && url.pathname === '/api/board') {
      const session = requireSession(req)
      if (session.error) return json(res, session.status, { error: session.error })
      const bookings = state.bookings.filter((item) => item.open).map(publicBooking)
      return json(res, 200, { email: session.email, bookings })
    }
    if (req.method === 'POST' && url.pathname === '/api/bookings') {
      const session = requireSession(req)
      if (session.error) return json(res, session.status, { error: session.error })
      const result = book(state, await readBody(req), defects)
      if (result.status !== 201) return json(res, result.status, { error: result.error })
      return json(res, 201, { booking: publicBooking(result.booking) })
    }
    const bookingMatch = url.pathname.match(/^\/api\/bookings\/(\d+)$/)
    if (req.method === 'DELETE' && bookingMatch) {
      const session = requireSession(req)
      if (session.error) return json(res, session.status, { error: session.error })
      const result = cancel(state, bookingMatch[1], defects)
      if (result.status !== 200) return json(res, result.status, { error: result.error })
      return json(res, 200, { booking: publicBooking(result.booking) })
    }
    if (req.method === 'GET') {
      const file = resolveStatic(url.pathname)
      if (!file) return json(res, 404, { error: 'Not found.' })
      try {
        const body = await readFile(file)
        res.writeHead(200, {
          'content-type': types[path.extname(file)] || 'application/octet-stream',
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
        })
        return res.end(body)
      } catch {
        return json(res, 404, { error: 'Not found.' })
      }
    }
    return json(res, 404, { error: 'Not found.' })
  } catch (error) {
    const status = error.status || 500
    console.error(error)
    return json(res, status, { error: status === 500 ? 'The desk failed.' : error.message })
  }
}

function publicBooking(record) {
  return { id: record.id, lane: record.lane, minutes: record.minutes, note: record.note }
}

function launchedDirectly() {
  const entry = process.argv[1]
  if (!entry) return false
  return import.meta.url === pathToFileURL(path.resolve(entry)).href
}

if (launchedDirectly()) {
  const port = Number(process.env.PORT || 4173)
  createServer(handler).listen(port, '127.0.0.1', () => {
    console.log(`Lane desk on http://127.0.0.1:${port} (defects ${defects ? 'on' : 'off'})`)
  })
}

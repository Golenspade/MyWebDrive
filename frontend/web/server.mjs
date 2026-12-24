import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const port = Number(process.env.PORT || 4323)
const host = process.env.HOSTNAME || '0.0.0.0'
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist')
const indexFile = path.join(dist, 'index.html')

const operationalPaths = new Set(['/metrics', '/live', '/ready', '/version'])

const mime = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

function send(res, status, filePath) {
  const ext = path.extname(filePath)
  res.writeHead(status, {
    'Content-Type': mime[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
  })
  createReadStream(filePath).pipe(res)
}

const server = createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`)
  let decoded
  try {
    decoded = decodeURIComponent(url.pathname)
  } catch {
    res.writeHead(400).end('Bad request')
    return
  }
  if (operationalPaths.has(decoded)) {
    res.writeHead(404).end('Not found')
    return
  }
  const candidate = path.normalize(path.join(dist, decoded))
  if (!candidate.startsWith(dist)) {
    res.writeHead(400).end()
    return
  }
  if (existsSync(candidate) && statSync(candidate).isFile()) {
    send(res, 200, candidate)
    return
  }
  if (existsSync(indexFile)) {
    send(res, 200, indexFile)
    return
  }
  res.writeHead(404).end('Not found')
})

server.listen(port, host, () => {
  process.stdout.write(`web static server listening on ${host}:${port}\n`)
})

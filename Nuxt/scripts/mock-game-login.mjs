import { createHash } from 'node:crypto'
import { createServer } from 'node:http'

const key = process.env.NUXT_GAME_LOGIN_KEY || 'test-login-key'
const port = Number(process.env.MOCK_GAME_LOGIN_PORT || 4001)

const server = createServer((request, response) => {
  const requestUrl = new URL(request.url || '/', 'http://127.0.0.1')
  const fields = (requestUrl.searchParams.get('content') || '').split('|')
  let valid = fields.length === 6 && fields[2] === 'srv' && fields[3] === 'login'

  if (valid) {
    const expected = createHash('md5')
      .update(fields[0] + fields[1] + fields[4] + key, 'utf8')
      .digest('hex')
    valid = expected === fields[5].toLowerCase()
  }

  response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
  response.end(valid ? '0' : '5')
})

server.listen(port, '127.0.0.1', () => {
  process.stdout.write(`Mock legacy game login endpoint listening on 127.0.0.1:${port}.\n`)
})

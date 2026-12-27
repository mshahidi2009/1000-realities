import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// In development, serve the functions in api/ the way Vercel does in production.
const devApi = () => ({
  name: 'dev-api',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const m = req.url.match(/^\/api\/([a-z-]+)(?:\?|$)/)
      if (!m) return next()
      try {
        const mod = await server.ssrLoadModule(`/api/${m[1]}.js`)
        let raw = ''
        for await (const chunk of req) raw += chunk
        req.body = raw ? JSON.parse(raw) : {}
        res.status = (code) => ((res.statusCode = code), res)
        res.json = (data) => (res.setHeader('Content-Type', 'application/json'), res.end(JSON.stringify(data)))
        await mod.default(req, res)
      } catch (e) {
        res.statusCode = 500
        res.end(JSON.stringify({ error: String(e.message ?? e) }))
      }
    })
  },
})

export default defineConfig({
  plugins: [react(), devApi()],
  server: { port: 5180, strictPort: true },
})

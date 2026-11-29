import { defineConfig, loadEnv, type Plugin } from 'vite';
import handler from './api/llm.ts';

// In dev, serve /api/llm from the same edge handler Vercel runs in production.
const api = (): Plugin => ({
  name: 'local-api',
  configureServer(server) {
    server.middlewares.use('/api/llm', async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
      const r = await handler(new Request('http://localhost/api/llm', { method: req.method, headers, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }));
      res.statusCode = r.status;
      res.setHeader('content-type', 'application/json');
      res.end(await r.text());
    });
  },
});

export default defineConfig(({ mode }) => {
  // Make GROQ_API_KEY etc. from .env.local visible to the API handler in dev (server-side only, never bundled).
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''));
  return { plugins: [api()] };
});

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';

// Runs api/match.ts and api/chat.ts during `npm run dev`, the same code Vercel runs in production.
// Server-only secrets (GEMINI_API_KEY) stay here and are never sent to the browser.
function localApi(env: Record<string, string>): Plugin {
  return {
    name: 'mysewa-local-api',
    configureServer(server) {
      const routes: Record<string, [string, string]> = {
        '/api/match': ['/api/match.ts', 'handleMatch'],
        '/api/chat': ['/api/chat.ts', 'handleChat'],
      };
      for (const [route, [file, fn]] of Object.entries(routes)) server.middlewares.use(route, async (req, res) => {
        const send = (status: number, data: unknown) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify(data));
        };
        if (req.method !== 'POST') return send(405, { error: 'Method not allowed' });
        let raw = '';
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 30_000) return send(413, { error: 'Request too large' });
        }
        try {
          const mod = await server.ssrLoadModule(file);
          const result = await mod[fn](req.headers.authorization, JSON.parse(raw || '{}'), env);
          send(200, result);
        } catch (err: any) {
          const status = typeof err?.status === 'number' ? err.status : 500;
          if (status === 500) console.error(route, 'error:', err);
          send(status, { error: status === 500 ? 'Something went wrong. Please try again.' : err.message });
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react(), tailwindcss(), localApi({ ...env, MYSEWA_DEV: '1' })],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(env.VITE_SUPABASE_URL),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(env.VITE_SUPABASE_ANON_KEY),
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';

// Runs api/match.ts during `npm run dev`, the same code Vercel runs in production.
// Server-only secrets (GEMINI_API_KEY) stay here and are never sent to the browser.
function localApi(env: Record<string, string>): Plugin {
  return {
    name: 'mysewa-local-api',
    configureServer(server) {
      server.middlewares.use('/api/match', async (req, res) => {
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
          if (raw.length > 10_000) return send(413, { error: 'Request too large' });
        }
        try {
          const mod = await server.ssrLoadModule('/api/match.ts');
          const result = await mod.handleMatch(req.headers.authorization, JSON.parse(raw || '{}'), env);
          send(200, result);
        } catch (err: any) {
          const status = typeof err?.status === 'number' ? err.status : 500;
          if (status === 500) console.error('Smart Match error:', err);
          send(status, { error: status === 500 ? 'Something went wrong. Please try again.' : err.message });
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react(), tailwindcss(), localApi(env)],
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
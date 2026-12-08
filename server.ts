import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiRouter } from './server/routes';

// Clear legacy Flask/placeholder environment variables if injected by host runtime.
if (/^https?:\/\/(localhost|127\.0\.0\.1):5000(\/|$)/i.test(process.env.VITE_API_BASE_URL || '')) {
  process.env.VITE_API_BASE_URL = '/api';
}
if ((process.env.VITE_SUPABASE_URL || '').includes('YOUR-PROJECT')) {
  process.env.VITE_SUPABASE_URL = '';
}
if ((process.env.VITE_SUPABASE_ANON_KEY || '').startsWith('your-')) {
  process.env.VITE_SUPABASE_ANON_KEY = '';
}

function resolvePort(): number {
  const idx = process.argv.indexOf('--port');
  if (idx !== -1 && process.argv[idx + 1]) {
    const parsed = Number(process.argv[idx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return Number(process.env.PORT || 3000);
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = resolvePort();
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();

  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Serve generated studio product imagery directly in both dev and production.
  app.use(
    '/src/assets/images',
    express.static(path.resolve(__dirname, 'src', 'assets', 'images'), { maxAge: '7d' })
  );

  app.use('/api', createApiRouter());
  app.use('/api', (_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'not_found', message: 'API endpoint not found' },
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: path.resolve(__dirname, 'frontend'),
      configFile: path.resolve(__dirname, 'frontend', 'vite.config.js'),
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'frontend', 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MarketMate AI running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OpsDatabase } from './db';
import { createOpsRouter } from './routes/ops';
import { registerCopilotRoute } from './routes/copilot';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

export async function startServer(): Promise<void> {
  const app = express();
  const port = Number(process.env.PORT || 3000);
  const isProduction = process.env.NODE_ENV === 'production';
  const databasePath = process.env.DATABASE_PATH
    ? path.resolve(process.cwd(), process.env.DATABASE_PATH)
    : path.resolve(projectRoot, 'data', 'vyaparpulse.sqlite');
  const db = new OpsDatabase(databasePath);

  app.disable('x-powered-by');
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    db.getDataset();
    res.json({
      status: 'ok',
      database: 'sqlite',
      aiConfigured: Boolean(
        process.env.NVIDIA_API_KEY?.trim() &&
          process.env.NVIDIA_API_KEY !== 'MY_NVIDIA_API_KEY'
      ),
      model: process.env.NVIDIA_MODEL || 'nvidia/nemotron-3.5-lightning-30b-a3b',
      tallyMode: process.env.TALLY_MODE ?? 'auto',
      timestamp: new Date().toISOString(),
    });
  });
  app.use('/api', createOpsRouter(db));
  registerCopilotRoute(app);

  app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) {
      res.status(404).json({ error: `API route not found: ${req.method} ${req.path}` });
      return;
    }
    next();
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(projectRoot, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.use(
    (
      error: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      const message = error instanceof Error ? error.message : 'Unexpected server error.';
      const status = typeof error === 'object' && error && 'status' in error
        ? Number((error as { status?: unknown }).status) || 500
        : 500;
      res.status(status).json({ error: message });
    }
  );

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`VyaparPulse Ops listening on http://localhost:${port}`);
    console.log(`SQLite persistence: ${databasePath}`);
  });

  const shutdown = () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

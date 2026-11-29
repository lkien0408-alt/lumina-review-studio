import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { createApiRouter } from './routes/api.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createCommunityRouter } from './routes/communityRoutes.js';
import { startAutoPilotScheduler } from './services/autopilotService.js';
import { ensureAuthDirectories } from './services/authService.js';
import { attachCommunityWebSocket } from './services/communityRealtime.js';
import { ensureCommunityDirectories } from './services/communityStore.js';
import { startPublishScheduler } from './services/schedulerService.js';
import { DATA_DIR, ensureDirectories, ROOT_DIR } from './store.js';

ensureDirectories();
ensureCommunityDirectories();
ensureAuthDirectories();

const app = express();
const PORT = Number(process.env.PORT || 4310);

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Stream local project media (MP4/WAV/SRT) with HTTP Range support
app.use(
  '/media',
  express.static(DATA_DIR, {
    acceptRanges: true,
    setHeaders(res, filePath) {
      if (filePath.endsWith('.srt')) {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      }
    },
  }),
);

app.use('/api/community', createCommunityRouter());
app.use('/api/auth', createAuthRouter());
app.use('/api', createApiRouter());

// Serve built React frontend if available
const distDir = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error('[Server Error]', err);
    res.status(500).json({
      ok: false,
      message: err instanceof Error ? err.message : 'Lỗi máy chủ nội bộ.',
    });
  },
);

startPublishScheduler();
startAutoPilotScheduler();

const httpServer = http.createServer(app);
attachCommunityWebSocket(httpServer);

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Lumina Studio API listening on http://localhost:${PORT}`);
});

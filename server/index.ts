import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { initDatabase } from './db/database.js';
import { createApiRouter } from './routes/api.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createCommunityRouter } from './routes/communityRoutes.js';
import { startAutoPilotScheduler } from './services/autopilotService.js';
import { ensureAuthDirectories } from './services/authService.js';
import { startCommunityBotEngine } from './services/communityBotService.js';
import {
  attachCommunityWebSocket,
  broadcastPostCreated,
  broadcastPostUpdated,
  isLiveStreamActive,
} from './services/communityRealtime.js';
import { ensureCommunityDirectories, seedInitialCommunityIfEmpty } from './services/communityStore.js';
import { startPublishScheduler } from './services/schedulerService.js';
import { prewarmDefaultVoicePreviews } from './services/ttsService.js';
import { DATA_DIR, ensureDirectories, initStoreFromDb, ROOT_DIR } from './store.js';

const PORT = Number(process.env.PORT || 4310);

async function bootstrap() {
  ensureDirectories();
  ensureCommunityDirectories();
  ensureAuthDirectories();

  await initDatabase();
  await initStoreFromDb();
  await seedInitialCommunityIfEmpty();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));

  // Stream local project media (MP4/WAV/SRT/Avatars) with HTTP Range support
  app.use(
    '/media',
    express.static(DATA_DIR, {
      acceptRanges: true,
      setHeaders(res, filePath) {
        if (filePath.endsWith('.srt')) {
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        }
        if (filePath.includes('voice_previews')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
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

  await startCommunityBotEngine({
    broadcastPostCreated,
    broadcastPostUpdated,
    isLiveActive: isLiveStreamActive,
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Lumina Studio API listening on http://localhost:${PORT}`);
    setTimeout(() => {
      prewarmDefaultVoicePreviews().catch(() => {});
    }, 1500);
  });
}

bootstrap().catch((err) => {
  console.error('[Server Bootstrap Failed]', err);
  process.exit(1);
});

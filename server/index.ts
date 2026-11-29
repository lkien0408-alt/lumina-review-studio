import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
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

const COMPRESSIBLE_CONTENT_TYPE =
  /^(application\/(json|javascript)|text\/(css|html|javascript|plain)|image\/svg\+xml)/i;

function createGzipMiddleware(): express.RequestHandler {
  return (req, res, next) => {
    const accept = String(req.headers['accept-encoding'] || '');
    if (
      !accept.includes('gzip') ||
      req.headers.range ||
      req.path.startsWith('/media/') ||
      req.path.startsWith('/showcase/') ||
      req.path.startsWith('/api/proxy/')
    ) {
      next();
      return;
    }

    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    let decided = false;
    let gzip: zlib.Gzip | null = null;

    const decideCompression = (singleChunkLen: number | null) => {
      if (decided) return;
      decided = true;
      const ctype = String(res.getHeader('Content-Type') || '');
      const hasEncoding = Boolean(res.getHeader('Content-Encoding'));
      if (
        res.statusCode < 200 ||
        res.statusCode >= 300 ||
        hasEncoding ||
        !COMPRESSIBLE_CONTENT_TYPE.test(ctype) ||
        (singleChunkLen !== null && singleChunkLen < 768)
      ) {
        gzip = null;
        return;
      }

      res.removeHeader('Content-Length');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      const stream = zlib.createGzip({
        level: zlib.constants.Z_BEST_SPEED,
        chunkSize: 64 * 1024,
      });
      stream.on('data', (outChunk: Buffer) => {
        origWrite(outChunk);
      });
      stream.on('drain', () => {
        res.emit('drain');
      });
      stream.on('end', () => {
        if (!res.writableEnded) {
          origEnd();
        }
      });
      stream.on('error', () => {
        if (!res.writableEnded) {
          origEnd();
        }
      });
      res.once('close', () => {
        if (!stream.destroyed) {
          stream.destroy();
        }
      });
      gzip = stream;
    };

    res.write = ((chunk: unknown, encodingOrCb?: unknown, cb?: unknown) => {
      decideCompression(null);
      if (!gzip) {
        return origWrite(chunk as never, encodingOrCb as never, cb as never);
      }
      if (typeof encodingOrCb === 'function') {
        return gzip.write(chunk as Buffer, encodingOrCb as () => void);
      }
      if (encodingOrCb !== undefined) {
        return gzip.write(chunk as Buffer, encodingOrCb as BufferEncoding, cb as () => void);
      }
      return gzip.write(chunk as Buffer);
    }) as express.Response['write'];

    res.end = ((chunk?: unknown, encodingOrCb?: unknown, cb?: unknown) => {
      const len =
        chunk == null
          ? 0
          : Buffer.isBuffer(chunk)
            ? chunk.length
            : typeof chunk === 'string'
              ? Buffer.byteLength(chunk)
              : null;
      decideCompression(decided ? null : len);
      if (!gzip) {
        return origEnd(chunk as never, encodingOrCb as never, cb as never);
      }
      if (chunk === undefined || chunk === null) {
        gzip.end();
        return res;
      }
      if (typeof chunk === 'function') {
        gzip.end(chunk as () => void);
        return res;
      }
      if (typeof encodingOrCb === 'function') {
        gzip.end(chunk as Buffer, encodingOrCb as () => void);
        return res;
      }
      if (encodingOrCb !== undefined) {
        gzip.end(chunk as Buffer, encodingOrCb as BufferEncoding, cb as () => void);
        return res;
      }
      gzip.end(chunk as Buffer);
      return res;
    }) as express.Response['end'];

    next();
  };
}

async function bootstrap() {
  ensureDirectories();
  ensureCommunityDirectories();
  ensureAuthDirectories();

  await initDatabase();
  await initStoreFromDb();
  await seedInitialCommunityIfEmpty();

  const app = express();
  app.use(cors());
  app.use(createGzipMiddleware());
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

  // Serve built React frontend with aggressive immutable caching for hashed assets & showcase media
  const distDir = path.join(ROOT_DIR, 'dist');
  if (fs.existsSync(path.join(distDir, 'index.html'))) {
    app.use(
      express.static(distDir, {
        acceptRanges: true,
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (
            filePath.includes(`${path.sep}assets${path.sep}`) ||
            filePath.includes(`${path.sep}showcase${path.sep}`)
          ) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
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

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
  app.set('trust proxy', 1);
  app.use(cors());
  app.use(createGzipMiddleware());
  app.use(express.json({ limit: '10mb' }));

  // Block sensitive dotfiles & internal DB/secret filenames globally (never serve SPA 200 on probes)
  app.use((req, res, next) => {
    const p = (req.path || '').toLowerCase();
    if (
      p === '/.env' ||
      p.startsWith('/.env.') ||
      p.startsWith('/.git') ||
      p.startsWith('/data/') ||
      p.startsWith('/server/') ||
      /\.(sqlite|sqlite-wal|sqlite-shm|db|pem|key|env|log)$/.test(p)
    ) {
      res.status(403).json({ ok: false, message: 'Truy cập tệp nội bộ bị từ chối.' });
      return;
    }
    next();
  });

  // Strictly scoped static media endpoint: ONLY allow media subdirectories & safe media extensions.
  // Never serve SQLite databases, cookies, settings JSON, dotfiles, or hidden files from DATA_DIR!
  const ALLOWED_MEDIA_ROOTS = new Set([
    'projects',
    'uploads',
    'bgm',
    'memes',
    'sfx',
    'voice_previews',
    'community',
    'avatars',
  ]);
  const ALLOWED_MEDIA_EXTS = new Set([
    '.mp4',
    '.mov',
    '.webm',
    '.mkv',
    '.m4v',
    '.mp3',
    '.wav',
    '.m4a',
    '.ogg',
    '.aac',
    '.flac',
    '.jpg',
    '.jpeg',
    '.png',
    '.webp',
    '.gif',
    '.srt',
  ]);
  app.use('/media', (req, res, next) => {
    let decodedPath = '';
    try {
      decodedPath = decodeURIComponent(req.path || '/');
    } catch {
      res.status(400).end();
      return;
    }
    const cleanRel = decodedPath.replace(/\\/g, '/').replace(/^\/+/, '');
    const segments = cleanRel.split('/').filter(Boolean);
    const rootFolder = segments[0] || '';
    const hasDotSegment = segments.some((s) => s === '.' || s === '..' || s.startsWith('.'));
    const ext = path.extname(cleanRel).toLowerCase();
    const isSrtOutsideProjects = ext === '.srt' && rootFolder !== 'projects';
    if (
      !rootFolder ||
      !ALLOWED_MEDIA_ROOTS.has(rootFolder) ||
      hasDotSegment ||
      isSrtOutsideProjects ||
      !ALLOWED_MEDIA_EXTS.has(ext)
    ) {
      res.status(403).json({ ok: false, message: 'Truy cập tệp hệ thống bị từ chối.' });
      return;
    }
    next();
  });

  // Stream local project media (MP4/WAV/SRT/Avatars) with HTTP Range support
  app.use(
    '/media',
    express.static(DATA_DIR, {
      dotfiles: 'deny',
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
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (filePath.includes(`${path.sep}showcase${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=3600');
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

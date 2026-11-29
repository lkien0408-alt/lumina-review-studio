import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { v4 as uuid } from 'uuid';
import {
  AVATARS_DIR,
  createGuestUser,
  deleteAuthUser,
  ensureAuthDirectories,
  extractTokenFromRequest,
  getRequestAuthUser,
  getUserByToken,
  loginUser,
  registerUser,
  requireAuth,
  revokeSession,
  updateAuthUser,
} from '../services/authService.js';
import { getUserQuotaSnapshot } from '../services/quotaService.js';
import { toMediaUrl } from '../store.js';

const avatarStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureAuthDirectories();
    cb(null, AVATARS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '') || '.png';
    cb(null, `avatar_${Date.now()}_${uuid().slice(0, 6)}${ext}`);
  },
});

const uploadAvatar = multer({
  storage: avatarStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\//i.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Ảnh đại diện chỉ hỗ trợ định dạng JPG, PNG hoặc WebP (tối đa 5 MB).'));
    }
  },
});

function setSessionCookie(res: express.Response, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `lumina_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`,
  );
}

function clearSessionCookie(res: express.Response): void {
  res.setHeader(
    'Set-Cookie',
    'lumina_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0',
  );
}

export function createAuthRouter(): express.Router {
  const router = express.Router();

  router.post('/register', async (req, res) => {
    try {
      const { user, token } = await registerUser(req.body || {});
      const quota = await getUserQuotaSnapshot(user);
      setSessionCookie(res, token);
      res.json({ ok: true, user, token, quota });
    } catch (err) {
      res.status(400).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post('/login', async (req, res) => {
    try {
      const body = (req.body || {}) as { identifier?: string; password?: string };
      const { user, token } = await loginUser(body.identifier || '', body.password || '');
      const quota = await getUserQuotaSnapshot(user);
      setSessionCookie(res, token);
      res.json({ ok: true, user, token, quota });
    } catch (err) {
      res.status(401).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post('/guest', async (req, res) => {
    try {
      const body = (req.body || {}) as { displayName?: string };
      const { user, token } = await createGuestUser(body.displayName);
      const quota = await getUserQuotaSnapshot(user);
      setSessionCookie(res, token);
      res.json({ ok: true, user, token, quota });
    } catch (err) {
      res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post('/logout', async (req, res) => {
    const token = extractTokenFromRequest(req);
    await revokeSession(token);
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  router.get('/me', async (req, res) => {
    const token = extractTokenFromRequest(req);
    const user = await getUserByToken(token);
    if (!user) {
      res.json({ ok: true, authenticated: false, user: null, quota: null });
      return;
    }
    const quota = await getUserQuotaSnapshot(user);
    res.json({ ok: true, authenticated: true, user, quota });
  });

  router.get('/quota', requireAuth, async (req, res) => {
    const user = (await getRequestAuthUser(req))!;
    const quota = await getUserQuotaSnapshot(user);
    res.json({ ok: true, quota });
  });

  router.patch('/me', requireAuth, async (req, res) => {
    const current = (await getRequestAuthUser(req))!;
    const updated = await updateAuthUser(current.userId, req.body || {});
    if (!updated) {
      res.status(404).json({ ok: false, message: 'Không tìm thấy tài khoản.' });
      return;
    }
    const quota = await getUserQuotaSnapshot(updated);
    res.json({ ok: true, user: updated, quota });
  });

  router.delete('/me', requireAuth, async (req, res) => {
    const current = (await getRequestAuthUser(req))!;
    await deleteAuthUser(current.userId);
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  router.post('/avatar', requireAuth, uploadAvatar.single('avatar'), async (req, res) => {
    const current = (await getRequestAuthUser(req))!;
    if (!req.file) {
      res.status(400).json({ ok: false, message: 'Thiếu file ảnh đại diện.' });
      return;
    }
    const avatarUrl = `${toMediaUrl(req.file.path)}?t=${Date.now()}`;
    const updated = await updateAuthUser(current.userId, { avatarUrl });
    const quota = updated ? await getUserQuotaSnapshot(updated) : null;
    res.json({ ok: true, avatarUrl, user: updated, quota });
  });

  return router;
}

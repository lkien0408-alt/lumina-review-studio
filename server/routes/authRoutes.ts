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
  getUserByToken,
  loginUser,
  registerUser,
  revokeSession,
  updateAuthUser,
} from '../services/authService.js';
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

  router.post('/register', (req, res) => {
    try {
      const { user, token } = registerUser(req.body || {});
      setSessionCookie(res, token);
      res.json({ ok: true, user, token });
    } catch (err) {
      res.status(400).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post('/login', (req, res) => {
    try {
      const body = (req.body || {}) as { identifier?: string; password?: string };
      const { user, token } = loginUser(body.identifier || '', body.password || '');
      setSessionCookie(res, token);
      res.json({ ok: true, user, token });
    } catch (err) {
      res.status(401).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post('/guest', (req, res) => {
    try {
      const body = (req.body || {}) as { displayName?: string };
      const { user, token } = createGuestUser(body.displayName);
      setSessionCookie(res, token);
      res.json({ ok: true, user, token });
    } catch (err) {
      res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post('/logout', (req, res) => {
    const token = extractTokenFromRequest(req);
    revokeSession(token);
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  router.get('/me', (req, res) => {
    const token = extractTokenFromRequest(req);
    const user = getUserByToken(token);
    if (!user) {
      res.status(401).json({ ok: false, user: null, message: 'Chưa đăng nhập.' });
      return;
    }
    res.json({ ok: true, user });
  });

  router.patch('/me', (req, res) => {
    const token = extractTokenFromRequest(req);
    const current = getUserByToken(token);
    if (!current) {
      res.status(401).json({ ok: false, message: 'Vui lòng đăng nhập trước khi cập nhật hồ sơ.' });
      return;
    }
    const updated = updateAuthUser(current.userId, req.body || {});
    if (!updated) {
      res.status(404).json({ ok: false, message: 'Không tìm thấy tài khoản.' });
      return;
    }
    res.json({ ok: true, user: updated });
  });

  router.delete('/me', (req, res) => {
    const token = extractTokenFromRequest(req);
    const current = getUserByToken(token);
    if (!current) {
      res.status(401).json({ ok: false, message: 'Chưa đăng nhập.' });
      return;
    }
    deleteAuthUser(current.userId);
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  router.post('/avatar', uploadAvatar.single('avatar'), (req, res) => {
    const token = extractTokenFromRequest(req);
    const current = getUserByToken(token);
    if (!current) {
      res.status(401).json({ ok: false, message: 'Vui lòng đăng nhập để đổi ảnh đại diện.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ ok: false, message: 'Thiếu file ảnh đại diện.' });
      return;
    }
    const avatarUrl = `${toMediaUrl(req.file.path)}?t=${Date.now()}`;
    const updated = updateAuthUser(current.userId, { avatarUrl });
    res.json({ ok: true, avatarUrl, user: updated });
  });

  return router;
}

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { localStudioStore } from './src/server/store.ts';
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  isValidResourceId,
  sanitizeAlbumName,
  sanitizeFilename,
  sanitizeTags,
  validateImageUpload,
} from './src/server/validation.ts';
import type { ImageAsset } from './src/types/image.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readFirebaseConfiguredStatus(): { configured: boolean; projectId: string | null } {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
        projectId?: string;
        apiKey?: string;
      };
      if (parsed.projectId && parsed.apiKey) {
        return { configured: true, projectId: parsed.projectId };
      }
    }
  } catch {
    // Ignore parse error
  }
  const envProjectId = process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || null;
  const envApiKey = process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || null;
  return {
    configured: Boolean(envProjectId && envApiKey),
    projectId: envProjectId,
  };
}

async function startServer() {
  const app = express();
  const port = 3000;

  app.get('/api/health', (_req, res) => {
    const fb = readFirebaseConfiguredStatus();
    res.json({
      ok: true,
      firebaseConfigured: fb.configured,
      firebaseProjectId: fb.projectId,
      maxFileSizeBytes: MAX_FILE_SIZE_BYTES,
      allowedMimeTypes: ALLOWED_MIME_TYPES,
    });
  });

  // Server-side validation endpoint used prior to Firebase Storage upload or testing
  app.post(
    '/api/images/validate',
    express.json({ limit: '1mb' }),
    (req, res) => {
      const body = req.body as {
        mimeType?: string;
        filename?: string;
        sizeBytes?: number;
        headerBase64?: string;
        width?: number;
        height?: number;
      };

      const headerBuffer =
        typeof body?.headerBase64 === 'string'
          ? Buffer.from(body.headerBase64, 'base64')
          : Buffer.alloc(0);

      const result = validateImageUpload({
        buffer: headerBuffer,
        declaredMimeType: typeof body?.mimeType === 'string' ? body.mimeType : '',
        filename: typeof body?.filename === 'string' ? body.filename : '',
        width: body?.width,
        height: body?.height,
        totalSizeBytes: typeof body?.sizeBytes === 'number' ? body.sizeBytes : 0,
      });

      if (!result.valid) {
        res.status(result.status).json({ valid: false, error: result.error });
        return;
      }

      res.json({
        valid: true,
        mimeType: result.mimeType,
        extension: result.extension,
        filename: result.filename,
        sizeBytes: result.sizeBytes,
        width: result.width,
        height: result.height,
      });
    }
  );

  // List images and backend statistics for Local Studio Mode
  app.get('/api/images', (_req, res) => {
    res.json({
      images: localStudioStore.listImages(),
      stats: localStudioStore.getStats(),
    });
  });

  // Raw binary upload (supports real XHR progress) OR JSON base64 upload
  app.post(
    '/api/images/upload',
    (req, res, next) => {
      const contentType = req.headers['content-type'] ?? '';
      if (contentType.includes('application/json')) {
        express.json({ limit: '15mb' })(req, res, next);
      } else {
        express.raw({
          type: ['application/octet-stream', 'image/*'],
          limit: '12mb',
        })(req, res, next);
      }
    },
    (req, res) => {
      let buffer: Buffer;
      let declaredMimeType = '';
      let rawFilename = '';
      let width = 0;
      let height = 0;
      let album = 'Unsorted';
      let tags: string[] = [];

      if (Buffer.isBuffer(req.body)) {
        buffer = req.body;
        declaredMimeType = String(req.headers['x-file-mime'] ?? req.headers['content-type'] ?? '');
        const encodedName = String(req.headers['x-file-name'] ?? '');
        try {
          rawFilename = encodedName ? decodeURIComponent(encodedName) : '';
        } catch {
          rawFilename = encodedName;
        }
        width = Number(req.headers['x-image-width'] ?? 0);
        height = Number(req.headers['x-image-height'] ?? 0);
        const encodedAlbum = String(req.headers['x-image-album'] ?? '');
        try {
          album = sanitizeAlbumName(encodedAlbum ? decodeURIComponent(encodedAlbum) : 'Unsorted');
        } catch {
          album = sanitizeAlbumName(encodedAlbum);
        }
        const encodedTags = String(req.headers['x-image-tags'] ?? '');
        try {
          tags = sanitizeTags(encodedTags ? decodeURIComponent(encodedTags) : '');
        } catch {
          tags = sanitizeTags(encodedTags);
        }
      } else {
        const body = req.body as {
          mimeType?: string;
          dataBase64?: string;
          filename?: string;
          width?: number;
          height?: number;
          album?: string;
          tags?: string[] | string;
        };
        const dataBase64 = typeof body?.dataBase64 === 'string' ? body.dataBase64 : '';
        buffer = Buffer.from(dataBase64, 'base64');
        declaredMimeType = typeof body?.mimeType === 'string' ? body.mimeType : '';
        rawFilename = typeof body?.filename === 'string' ? body.filename : '';
        width = typeof body?.width === 'number' ? body.width : 0;
        height = typeof body?.height === 'number' ? body.height : 0;
        album = sanitizeAlbumName(body?.album);
        tags = sanitizeTags(body?.tags);
      }

      const validation = validateImageUpload({
        buffer,
        declaredMimeType,
        filename: rawFilename,
        width,
        height,
      });

      if (!validation.valid) {
        res.status(validation.status).json({ error: validation.error });
        return;
      }

      const id = `img_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const storagePath = `${id}.${validation.extension}`;
      const now = new Date().toISOString();

      const asset: ImageAsset = {
        id,
        ownerId: 'local-studio',
        filename: validation.filename,
        mimeType: validation.mimeType,
        extension: validation.extension,
        sizeBytes: validation.sizeBytes,
        width: validation.width,
        height: validation.height,
        storagePath,
        downloadUrl: `/api/images/${encodeURIComponent(id)}/file`,
        isFavorite: false,
        album,
        tags,
        storageProvider: 'local',
        createdAt: now,
        updatedAt: now,
      };

      localStudioStore.addImage(asset, buffer);
      res.status(201).json({
        image: asset,
        stats: localStudioStore.getStats(),
      });
    }
  );

  // Serve image binary safely
  app.get('/api/images/:id/file', (req, res) => {
    const id = req.params.id;
    if (!isValidResourceId(id)) {
      res.status(400).json({ error: 'Invalid image ID' });
      return;
    }

    const asset = localStudioStore.getImage(id);
    if (!asset) {
      res.status(404).json({ error: 'Image not found' });
      return;
    }

    const buffer = localStudioStore.getImageBuffer(asset);
    if (!buffer) {
      res.status(404).json({ error: 'Image file missing on server' });
      return;
    }

    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    if (req.query.download === '1') {
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${sanitizeFilename(asset.filename, asset.extension)}"`
      );
    }
    res.send(buffer);
  });

  // Update favorite, filename, album, or tags
  app.patch('/api/images/:id', express.json({ limit: '64kb' }), (req, res) => {
    const id = req.params.id;
    if (!isValidResourceId(id)) {
      res.status(400).json({ error: 'Invalid image ID' });
      return;
    }

    const body = req.body as {
      isFavorite?: unknown;
      filename?: unknown;
      album?: unknown;
      tags?: unknown;
    };
    const patch: {
      isFavorite?: boolean;
      filename?: string;
      album?: string;
      tags?: string[];
    } = {};

    if (typeof body?.isFavorite === 'boolean') {
      patch.isFavorite = body.isFavorite;
    }
    if (typeof body?.filename === 'string') {
      patch.filename = sanitizeFilename(body.filename);
    }
    if (typeof body?.album === 'string') {
      patch.album = sanitizeAlbumName(body.album);
    }
    if (Array.isArray(body?.tags) || typeof body?.tags === 'string') {
      patch.tags = sanitizeTags(body.tags);
    }

    const updated = localStudioStore.updateImage(id, patch);
    if (!updated) {
      res.status(404).json({ error: 'Image not found' });
      return;
    }

    res.json({ image: updated, stats: localStudioStore.getStats() });
  });

  // Batch operations (set-album, add-tags, favorite, delete)
  app.post('/api/images/batch', express.json({ limit: '128kb' }), (req, res) => {
    const body = req.body as {
      action?: unknown;
      ids?: unknown;
      album?: unknown;
      tags?: unknown;
      isFavorite?: unknown;
    };

    const action = typeof body?.action === 'string' ? body.action : '';
    const rawIds = Array.isArray(body?.ids) ? body.ids : [];
    const ids = rawIds
      .filter((id): id is string => typeof id === 'string' && isValidResourceId(id))
      .slice(0, 100);

    if (ids.length === 0) {
      res.status(400).json({ error: 'No valid image IDs provided.' });
      return;
    }

    if (action === 'delete') {
      const deletedCount = localStudioStore.batchDeleteImages(ids);
      res.json({ deletedCount, stats: localStudioStore.getStats() });
      return;
    }

    if (action === 'set-album') {
      const images = localStudioStore.batchUpdateImages(ids, {
        album: sanitizeAlbumName(body?.album),
      });
      res.json({ images, stats: localStudioStore.getStats() });
      return;
    }

    if (action === 'add-tags') {
      const tags = sanitizeTags(body?.tags);
      if (tags.length === 0) {
        res.status(400).json({ error: 'Provide at least one valid tag.' });
        return;
      }
      const images = localStudioStore.batchUpdateImages(ids, { addTags: tags });
      res.json({ images, stats: localStudioStore.getStats() });
      return;
    }

    if (action === 'favorite') {
      const isFavorite = typeof body?.isFavorite === 'boolean' ? body.isFavorite : true;
      const images = localStudioStore.batchUpdateImages(ids, { isFavorite });
      res.json({ images, stats: localStudioStore.getStats() });
      return;
    }

    res.status(400).json({ error: `Unsupported batch action "${action}".` });
  });

  // Global tag management (rename, merge, delete across Local Studio library)
  app.post('/api/tags/manage', express.json({ limit: '16kb' }), (req, res) => {
    const body = req.body as {
      action?: unknown;
      sourceTag?: unknown;
      targetTag?: unknown;
    };

    const action = typeof body?.action === 'string' ? body.action : '';
    if (action !== 'rename' && action !== 'delete') {
      res.status(400).json({ error: `Unsupported tag action "${action}".` });
      return;
    }

    const sourceList = sanitizeTags(typeof body?.sourceTag === 'string' ? [body.sourceTag] : []);
    if (sourceList.length === 0) {
      res.status(400).json({ error: 'Provide a valid source tag.' });
      return;
    }
    const sourceTag = sourceList[0];

    let targetTag: string | undefined;
    if (action === 'rename') {
      const targetList = sanitizeTags(typeof body?.targetTag === 'string' ? [body.targetTag] : []);
      if (targetList.length === 0) {
        res.status(400).json({ error: 'Provide a valid target tag name.' });
        return;
      }
      targetTag = targetList[0];
      if (targetTag === sourceTag) {
        res.status(400).json({ error: 'Target tag must differ from the source tag.' });
        return;
      }
    }

    const result = localStudioStore.manageTag(action, sourceTag, targetTag);
    res.json({
      affectedCount: result.affectedCount,
      images: result.images,
      stats: localStudioStore.getStats(),
      sourceTag,
      ...(targetTag ? { targetTag } : {}),
    });
  });

  // Delete image
  app.delete('/api/images/:id', (req, res) => {
    const id = req.params.id;
    if (!isValidResourceId(id)) {
      res.status(400).json({ error: 'Invalid image ID' });
      return;
    }

    const deleted = localStudioStore.deleteImage(id);
    if (!deleted) {
      res.status(404).json({ error: 'Image not found' });
      return;
    }

    res.json({ deleted: true, stats: localStudioStore.getStats() });
  });

  // Centralized error handler for Express payload errors (e.g., PayloadTooLargeError)
  app.use(
    (
      err: { status?: number; type?: string; message?: string },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        res.status(413).json({ error: 'Upload exceeds maximum allowed payload size (10 MB).' });
        return;
      }
      if (err) {
        res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
        return;
      }
      next();
    }
  );

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`LumaDrop server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LumaDrop server:', err);
  process.exit(1);
});

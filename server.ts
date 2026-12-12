import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface StoredImage {
  data: Buffer;
  mimeType: string;
  createdAt: number;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/bmp': 'bmp',
};

// In-memory store replacing FirebaseStorage.getInstance().getReference("Images")
const imagesStore = new Map<string, StoredImage>();

async function startServer() {
  const app = express();
  const port = 3000;

  app.use(express.json({ limit: '25mb' }));

  app.post('/api/images/upload', (req, res) => {
    const body = req.body as {
      mimeType?: string;
      dataBase64?: string;
      extension?: string;
    };

    const mimeType = typeof body?.mimeType === 'string' ? body.mimeType : '';
    const dataBase64 = typeof body?.dataBase64 === 'string' ? body.dataBase64 : '';

    if (!mimeType.startsWith('image/') || !dataBase64) {
      res.status(400).json({ error: 'Invalid image payload' });
      return;
    }

    const buffer = Buffer.from(dataBase64, 'base64');
    if (buffer.length === 0) {
      res.status(400).json({ error: 'Empty image data' });
      return;
    }

    const ext =
      (typeof body.extension === 'string' && body.extension.replace(/[^a-zA-Z0-9]/g, '')) ||
      MIME_TO_EXT[mimeType.toLowerCase()] ||
      'png';

    const fileName = `${Date.now()}.${ext}`;
    const storagePath = `Images/${fileName}`;

    imagesStore.set(fileName, {
      data: buffer,
      mimeType,
      createdAt: Date.now(),
    });

    res.json({
      path: storagePath,
      url: `/api/images/${encodeURIComponent(fileName)}`,
    });
  });

  app.get('/api/images/:name', (req, res) => {
    const item = imagesStore.get(req.params.name);
    if (!item) {
      res.status(404).json({ error: 'Image not found' });
      return;
    }
    res.setHeader('Content-Type', item.mimeType);
    res.send(item.data);
  });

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
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import rateLimit from 'express-rate-limit';
import authRoutes from './src/server/routes/auth.ts';
import publicRoutes from './src/server/routes/public.ts';
import patientRoutes from './src/server/routes/patients.ts';
import clinicalRoutes from './src/server/routes/clinical.ts';
import appointmentRoutes from './src/server/routes/appointments.ts';
import billingRoutes from './src/server/routes/billing.ts';
import inventoryRoutes from './src/server/routes/inventory.ts';
import financeRoutes from './src/server/routes/finance.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));

  // Basic security headers compatible with iframe preview
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Global API rate limiter
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 600,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', apiLimiter);

  // Health endpoint (does not perform eager DB probes)
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'ClinicOS ERP' });
  });

  // API Routers
  app.use('/api/auth', authRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/patients', patientRoutes);
  app.use('/api', clinicalRoutes);
  app.use('/api', appointmentRoutes);
  app.use('/api', billingRoutes);
  app.use('/api', inventoryRoutes);
  app.use('/api', financeRoutes);

  // 404 for unknown API paths
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Direct download route for the audited Clinic-Management-Fixed.zip deliverable
  app.get('/downloads/Clinic-Management-Fixed.zip', (_req, res) => {
    const candidates = [
      path.resolve(__dirname, 'public', 'downloads', 'Clinic-Management-Fixed.zip'),
      path.resolve(__dirname, 'Clinic-Management-Fixed.zip'),
    ];
    const zipFile = candidates.find((p) => fs.existsSync(p));
    if (!zipFile) {
      return res.status(404).json({ error: 'Archive not found.' });
    }
    return res.download(zipFile, 'Clinic-Management-Fixed.zip');
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(__dirname, 'dist', 'index.html'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClinicOS ERP running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});

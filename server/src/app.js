import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import authRoutes from './routes/auth.js';
import dataRoutes from './routes/data.js';
import { requireAuth, ANY_ROLE } from './middleware/auth.js';
import { sheetsRoutes, sheetsWebhook } from './routes/sheets.js';
import { aiRoutes } from './routes/ai.js';
import { scheduleSync } from './services/sheets/sync.js';
import { sanitize, auditMutations } from './middleware/security.js';
import { notFound, errorHandler } from './middleware/error.js';
import { env } from './config/env.js';

export const app = express();
app.disable('x-powered-by');
if (env.trustProxy) app.set('trust proxy', 1); // behind nginx: real client IP for rate limits / audit
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }, crossOriginResourcePolicy: { policy: 'same-site' } }));
app.use(cors({ origin: env.clientUrl.split(','), credentials: true, methods: ['GET', 'POST', 'PUT', 'DELETE'], allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'If-None-Match'] }));
app.use(compression());
app.use('/api/ai', express.json({ limit: '36mb' })); // base64 files for AI import + Drive upload
app.use('/api/purchases', express.json({ limit: '36mb' })); // base64 invoice files (max 25MB raw)
app.use(express.json({ limit: '2mb' }));
if (env.nodeEnv !== 'test') app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
app.use('/api', rateLimit({ windowMs: 60 * 1000, max: 600, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many requests' } }), sanitize);
app.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.post('/api/sheets/webhook', sheetsWebhook);
// every successful change made in the app is pushed to Google Sheets shortly after
const onMutation = (req, res, next) => { if (req.method !== 'GET') res.on('finish', () => { if (res.statusCode < 400) scheduleSync(); }); next(); };
app.use('/api/ai', rateLimit({ windowMs: 60 * 1000, max: 30, message: { message: 'AI limit reached, wait a minute' } }));
app.use('/api', requireAuth, ANY_ROLE, auditMutations, onMutation, dataRoutes, sheetsRoutes, aiRoutes);
app.use(notFound);
app.use(errorHandler);

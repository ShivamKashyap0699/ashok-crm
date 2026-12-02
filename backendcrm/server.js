require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = require('express-rate-limit');
const path = require('path');
const fs = require('fs');

const connectDB = require('./config/db');
const errorHandler = require('./middleware/errorHandler');

// Route imports
const authRoutes        = require('./routes/auth');
const userRoutes        = require('./routes/users');
const leadRoutes        = require('./routes/leads');
const callRoutes        = require('./routes/calls');
const reminderRoutes    = require('./routes/reminders');
const timelineRoutes    = require('./routes/timeline');
const callerIdRoutes    = require('./routes/callerId');
const monitoringRoutes  = require('./routes/monitoring');
const dashboardRoutes   = require('./routes/dashboard');
const mobileDeviceRoutes = require('./routes/mobileDevice');
const callLogsRoutes    = require('./routes/callLogs');
const recordingsRoutes  = require('./routes/recordings');
const rolesRoutes       = require('./routes/roles');
const allocationRoutes  = require('./routes/allocations');
const customFieldRoutes = require('./routes/customFields');
const fieldSettingsRoutes = require('./routes/fieldSettings');

// ─── Connect DB ───────────────────────────────────────────────────────────────
connectDB();

const allowedOrigins = (process.env.CORS_ORIGIN || 'https://rj3.ridealmobility.com,https://btpl1.ridealmobility.com').split(',').map(o => o.trim())

// ─── App & HTTP Server ───────────────────────────────────────────────────────
const app    = express()
const server = http.createServer(app)

// ─── Socket.IO ───────────────────────────────────────────────────────────────
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: true,
  },
})

// Make io accessible inside controllers
app.set('io', io);

io.on('connection', (socket) => {
  const token = socket.handshake.auth?.token || socket.handshake.query?.token;
  if (!token) {
    console.warn(`Socket ${socket.id} connected without auth token`);
    socket.disconnect(true);
    return;
  }

  let decoded = null;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    console.warn(`Socket ${socket.id} failed auth: ${err.message}`);
    socket.disconnect(true);
    return;
  }

  const agentId = decoded.id;
  socket.join(`agent_${agentId}`);
  console.log(`⚡ Socket connected: ${socket.id}, joined agent_${agentId}`);

  socket.on('disconnect', () => {
    console.log(`Socket disconnected: ${socket.id}`);
  });
});

// ─── Ensure uploads folder exists ────────────────────────────────────────────
const uploadDir = path.join(__dirname, 'uploads', 'recordings');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

// ─── Trust Proxy Configuration ────────────────────────────────────────────────
// Enable if behind a reverse proxy (nginx, Apache, load balancer, etc.)
// This allows Express to trust X-Forwarded-* headers
app.set('trust proxy', 1); // Trust first proxy

// ─── Security & Middleware ────────────────────────────────────────────────────
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// CORS validation function
const corsOptions = {
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, curl requests)
    if (!origin) return callback(null, true);
    
    // Normalize origin (remove trailing slash)
    const normalizedOrigin = origin.replace(/\/$/, '');
    const isAllowed = allowedOrigins.some(o => o.replace(/\/$/, '') === normalizedOrigin);
    
    if (isAllowed) {
      callback(null, true);
    } else {
      console.warn(`⚠️  CORS blocked origin: ${origin}`);
      callback(null, true); // Allow but log (for debugging)
    }
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
  optionsSuccessStatus: 200,
};

app.use(cors(corsOptions));

app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve uploaded recordings
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ─── Rate Limiting ────────────────────────────────────────────────────────────
// Stricter rate limit for auth routes (login/register)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 login attempts per 15 minutes per IP
  message: { success: false, message: 'Too many login attempts, please try again after 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip || req.connection?.remoteAddress || 'unknown'),
  skipSuccessfulRequests: true, // Don't count successful requests
});

// General API rate limiter (more relaxed)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 2000, // 2000 requests per 15 minutes (increased from 500)
  message: { success: false, message: 'Too many requests, please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip || req.connection?.remoteAddress || 'unknown'),
  skip: (req) => req.path === '/api/health',
});

// Apply auth limiter to auth routes
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// Apply general limiter to all API routes
app.use('/api', apiLimiter);

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'CRM Backend is running',
    timestamp: new Date().toISOString(),
    env: process.env.NODE_ENV,
  });
});

// ─── Audio Proxy for CORS ──────────────────────────────────────────────────────
app.get('/api/proxy-audio', async (req, res) => {
  const { url } = req.query;
  
  if (!url) {
    return res.status(400).json({ success: false, message: 'Missing URL parameter' });
  }
  
  try {
    const axios = require('axios');
    const response = await axios.get(url, {
      responseType: 'stream',
      timeout: 30000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      }
    });
    
    // Set appropriate headers
    res.setHeader('Content-Type', response.headers['content-type'] || 'audio/mpeg');
    res.setHeader('Content-Length', response.headers['content-length'] || '');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    
    // Pipe the audio stream to the response
    response.data.pipe(res);
  } catch (error) {
    console.error('Audio proxy error:', error.message);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to fetch audio',
      error: error.message 
    });
  }
});

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use('/api/auth',         authRoutes);
app.use('/api/users',        userRoutes);
app.use('/api/leads',        leadRoutes);
app.use('/api/calls',        callRoutes);
app.use('/api/reminders',    reminderRoutes);
app.use('/api/timeline',     timelineRoutes);
app.use('/api/caller-id',    callerIdRoutes);
app.use('/api/monitoring',   monitoringRoutes);
app.use('/api/mobile/devices', mobileDeviceRoutes);
app.use('/api/mobile/call-logs', callLogsRoutes);
app.use('/api/recordings',   recordingsRoutes);
app.use('/api/roles',        rolesRoutes);
app.use('/api/allocations',  allocationRoutes);
app.use('/api/custom-fields', customFieldRoutes);
app.use('/api/field-settings', fieldSettingsRoutes);
app.use('/api',              dashboardRoutes);   // /api/dashboard & /api/reports

// ─── 404 Handler ─────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});

// ─── Global Error Handler ─────────────────────────────────────────────────────
app.use(errorHandler);

// ─── Start Server ─────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`\n🚀 Server running on http://localhost:${PORT}`);
  console.log(`📦 Environment : ${process.env.NODE_ENV}`);
  console.log(`🗄️  MongoDB     : ${process.env.MONGODB_URI}`);
  console.log(`🌐 CORS Origin : ${process.env.CORS_ORIGIN}\n`);
});

// ─── Graceful Shutdown ────────────────────────────────────────────────────────
process.on('unhandledRejection', (err) => {
  console.error('Unhandled Rejection:', err.message);
  server.close(() => process.exit(1));
});

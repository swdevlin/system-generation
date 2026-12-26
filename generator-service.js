const express = require('express');
const winston = require('winston');
const morgan = require('morgan');
const gasGiantRouter = require('./service/gasGiant');
const planetoidBeltRouter = require('./service/planetoidBelt');
const starRouter = require('./service/star');
const starSystemRouter = require('./service/starSystem');
const orbitMechanicsRouter = require('./service/orbitMechanics');
const subsectorRouter = require('./service/subsector');
const socialCharacteristicsRouter = require('./service/socialCharacteristics');
const cultureRouter = require('./service/culture');
const factionsRouter = require('./service/factions');
const uwpRouter = require('./service/uwp');
const starportCapacityRouter = require('./service/starportCapacity');

const app = express();
const port = 3007;

// Logger Configuration
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  transports: [
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/access.log' }),
    new winston.transports.Console({
      format: winston.format.combine(winston.format.colorize(), winston.format.simple()),
    }),
  ],
});

app.use(express.json({ limit: '10mb' }));

// Middleware
app.use((req, res, next) => {
  req.tenantId = req.headers['x-tenant-id'] || 'unknown-tenant';
  req.logger = logger;
  next();
});

morgan.token('tenant', (req) => req.tenantId);
app.use(
  morgan(':method :url :status - :response-time ms - tenant: :tenant', {
    skip: (req) => req.path === '/favicon.ico',
    stream: { write: (message) => logger.info(message.trim()) },
  })
);

app.get('/health', (_req, res) => {
  res.status(200).json({ ok: true });
});
// Favicon silent handler
app.get('/favicon.ico', (req, res) => res.status(204).end());

// Routes
app.use('/gas_giant', gasGiantRouter);
app.use('/planetoid_belt', planetoidBeltRouter);
app.use('/star', starRouter);
app.use('/star_system', starSystemRouter);
app.use('/orbit_mechanics', orbitMechanicsRouter);
app.use('/subsector', subsectorRouter);
app.use('/social_characteristics', socialCharacteristicsRouter);
app.use('/culture', cultureRouter);
app.use('/factions', factionsRouter);
app.use('/uwp', uwpRouter);
app.use('/starport', starportCapacityRouter);

// `exclusive: true` sets SO_EXCLUSIVEADDRUSE on Windows, where a duplicate bind to
// 0.0.0.0 otherwise succeeds, fires this callback, then silently tears the socket down
// and exits 0. Without it a second instance looks like it started and then gave up.
const server = app.listen({ port, host: '0.0.0.0', exclusive: true }, () => {
  logger.info(`Generator Service listening on all interfaces at port ${port}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    logger.error(`Port ${port} is already in use - is another instance running?`);
  } else {
    logger.error(`Server error: ${err.message}`);
  }
  process.exit(1);
});

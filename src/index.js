require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const authRoutes = require('./routes/auth.routes');
const gradeChangeRoutes = require('./routes/gradeChange.routes');
const stoppagesRoutes = require('./routes/stoppages.routes');
const equipmentStandbyRoutes = require('./routes/equipmentStandby.routes');
const meterReadingRoutes = require('./routes/meterReading.routes');
const processOrderRoutes = require('./routes/processOrder.routes');
const processParameterRoutes = require('./routes/processParameter.routes');
const manualUploadRoutes = require('./routes/manualUpload.routes');
const userRoutes = require('./routes/user.routes');
const stoppageAlertRoutes = require('./routes/stoppageAlert.routes');
const masterDataRoutes = require('./routes/masterData.routes');
const updateBOMRoutes = require('./routes/updateBOM.routes');
const processOrderReversalRoutes = require('./routes/processOrderReversal.routes');
const businessUnitRoutes = require('./routes/businessUnit.routes');
const plantDetailsRoutes = require('./routes/plantDetails.routes');
const roleRoutes = require('./routes/role.routes');
const roleMenuRoutes = require('./routes/roleMenu.routes');
const errorHandler = require('./middleware/errorHandler');
const { getPool, getDbStatus } = require('./config/database');
const { registerSchedulers } = require('./schedulers');

const path = require('path');

const app = express();

app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || '*', credentials: true }));

// Serve original template files (no auth required — download link)
app.use('/templates', express.static(path.join(__dirname, '..', 'templates')));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });

// Routes
app.use('/api/auth', loginLimiter, authRoutes);
app.use('/api/GradeChangeWS', gradeChangeRoutes);
app.use('/api/StoppagesWS', stoppagesRoutes);
app.use('/api/StandByEquipmentWS', equipmentStandbyRoutes);
app.use('/api/grade-change', gradeChangeRoutes);
app.use('/api/stoppages', stoppagesRoutes);
app.use('/api/equipment-standby', equipmentStandbyRoutes);
app.use('/api/meter-reading', meterReadingRoutes);
app.use('/api/process-order', processOrderRoutes);
app.use('/api/process-parameter', processParameterRoutes);
app.use('/api/manual-upload', manualUploadRoutes);
app.use('/api/stoppage-alert', stoppageAlertRoutes);
app.use('/api/master', masterDataRoutes);
app.use('/api/update-bom', updateBOMRoutes);
app.use('/api/po-reversal', processOrderReversalRoutes);
app.use('/api/users', userRoutes);
app.use('/api/business-units', businessUnitRoutes);
app.use('/api/plant-details', plantDetailsRoutes);
app.use('/api/roles', roleRoutes);
app.use('/api/role-menu', roleMenuRoutes);

// Health + DB status endpoint
app.get('/health', (req, res) => {
  const db = getDbStatus();
  res.json({
    status: 'ok',
    timestamp: new Date(),
    database: db,
  });
});

app.use(errorHandler);

const PORT = process.env.PORT || 5000;

async function start() {
  // Always start the HTTP server — DB connects lazily per request
  app.listen(PORT, () => {
    console.log(`\n  UPI UTCL API server running on http://localhost:${PORT}`);
    console.log(`  Health: http://localhost:${PORT}/health\n`);
  });

  // Attempt DB connection in the background — server stays up regardless
  try {
    await getPool();
    registerSchedulers();
  } catch (err) {
    console.warn(`\n  [DB] WARNING: Cannot connect to SQL Server at ${process.env.DB_SERVER}`);
    console.warn(`  [DB] Reason: ${err.message}`);
    console.warn(`  [DB] Update DB_SERVER in backend/.env and the server will reconnect automatically.\n`);
    // Don't exit — requests will show a clear "DB not connected" error
  }
}

start();

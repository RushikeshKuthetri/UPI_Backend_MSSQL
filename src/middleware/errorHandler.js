const { logError } = require('../services/logger.service');

function errorHandler(err, req, res, next) {
  logError(err, 'API');

  // Surface DB connectivity problems clearly
  const isDbError =
    err.code === 'ENOTFOUND' ||
    err.code === 'ECONNREFUSED' ||
    err.code === 'ETIMEOUT' ||
    err.message?.includes('Failed to connect') ||
    err.message?.includes('getaddrinfo');

  if (isDbError) {
    return res.status(503).json({
      message: `Database unavailable — cannot reach SQL Server at ${process.env.DB_SERVER}.`,
      hint: 'Update DB_SERVER in backend/.env to your reachable SQL Server hostname or IP.',
      detail: err.message,
    });
  }

  const status = err.statusCode || 500;
  res.status(status).json({
    message: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
}

module.exports = errorHandler;

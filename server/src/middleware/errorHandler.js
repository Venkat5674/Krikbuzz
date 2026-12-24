export function notFoundHandler(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err, _req, res, _next) {
  if (err.name === 'ZodError') {
    return res.status(400).json({
      error: 'Validation failed',
      details: err.errors.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }

  if (err.code === 11000) {
    return res.status(409).json({ error: 'Duplicate resource conflict' });
  }

  if (err.name === 'ValidationError') {
    return res.status(400).json({ error: err.message });
  }

  if (
    err.name === 'MongooseError' ||
    err.name === 'MongoNetworkError' ||
    (typeof err.message === 'string' && err.message.includes('buffering timed out'))
  ) {
    console.warn('[db] Database offline — returning fallback response');
    if (_req.method === 'GET') {
      return res.json(_req.path.endsWith('s') || _req.path.endsWith('s/') ? [] : {});
    }
    return res.status(503).json({ error: 'Service temporarily unavailable (database offline)' });
  }

  const statusCode = err.statusCode || 500;
  if (statusCode >= 500) {
    console.error('[error]', err);
  }

  return res.status(statusCode).json({
    error: statusCode >= 500 ? 'Internal server error' : err.message,
  });
}

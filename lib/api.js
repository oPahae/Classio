const { getUserFromReq } = require('./auth');
const { ApiError } = require('./validate');

function checkOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return;
  let host;
  try {
    host = new URL(origin).host;
  } catch (error) {
    throw new ApiError(403, 'Origine de requête invalide.');
  }
  if (host !== req.headers.host) throw new ApiError(403, 'Origine de requête non autorisée.');
}

function sendError(res, error) {
  if (res.headersSent) return;
  if (error instanceof ApiError) {
    res.status(error.status).json({ error: error.message, slots: error.slots });
    return;
  }
  if (error && error.name === 'MulterError') {
    if (error.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'Le fichier dépasse la taille maximale autorisée.' });
      return;
    }
    if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
      res.status(400).json({ error: 'Trop de fichiers envoyés.' });
      return;
    }
    res.status(400).json({ error: 'Envoi de fichier invalide.' });
    return;
  }
  if (error && (error.code === 'ER_NET_PACKET_TOO_LARGE' || error.code === 'ER_WARN_DATA_OUT_OF_RANGE')) {
    res
      .status(413)
      .json({ error: 'La base de données refuse ce fichier : augmentez max_allowed_packet dans MySQL.' });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'Une erreur interne est survenue.' });
}

function route(methods) {
  return async (req, res) => {
    const definition = methods[req.method];
    if (!definition) {
      res.setHeader('Allow', Object.keys(methods).join(', '));
      res.status(405).json({ error: 'Méthode non autorisée.' });
      return;
    }
    const config = typeof definition === 'function' ? { handler: definition } : definition;
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') checkOrigin(req);
      let user = null;
      if (!config.public) {
        user = await getUserFromReq(req);
        if (!user) throw new ApiError(401, 'Authentification requise.');
        if (config.roles && !config.roles.includes(user.role)) throw new ApiError(403, 'Accès refusé.');
      }
      await config.handler(req, res, user);
    } catch (error) {
      sendError(res, error);
    }
  };
}

module.exports = { route, sendError, checkOrigin, ApiError };

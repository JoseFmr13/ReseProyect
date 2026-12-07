import crypto from 'crypto';

// Valida "Authorization: Bearer <clave>" contra la clave que se le pasa
export const verificarApiKey = (claveEsperada) => (req, res, next) => {
  if (!claveEsperada) {
    return res.status(500).json({ msg: 'API key no configurada en el servidor' });
  }
  const recibido = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(recibido);
  const b = Buffer.from(claveEsperada);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ msg: 'No autorizado' });
  }
  next();
};

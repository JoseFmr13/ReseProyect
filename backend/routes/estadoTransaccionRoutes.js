import { Router } from 'express';
import { verificarApiKey } from '../middleware/apiKey.js';
import { recibirEstadoTransaccion } from '../controllers/estadoTransaccionController.js';
import { integraciones } from '../config/integraciones.js';

const router = Router();
router.post('/', verificarApiKey(integraciones.claveBanco), recibirEstadoTransaccion);
export default router;

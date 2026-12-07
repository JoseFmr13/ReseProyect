import { Router } from 'express';
import { verificarApiKey } from '../middleware/apiKey.js';
import { registrarCheckin } from '../controllers/checkinController.js';
import { integraciones } from '../config/integraciones.js';

const router = Router();
router.post('/', verificarApiKey(integraciones.claveCheckin), registrarCheckin);
export default router;

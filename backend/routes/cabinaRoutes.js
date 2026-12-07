import { Router } from 'express';
import { verificarToken } from '../middleware/auth.js';
import { catalogo } from '../controllers/cabinaController.js';

// Para el frontend de Reservaciones (requiere iniciar sesion)
const router = Router();
router.use(verificarToken);
router.get('/catalogo', catalogo);   // cabinas que se pueden reservar en un viaje
export default router;

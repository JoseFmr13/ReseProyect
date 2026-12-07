import { Router } from 'express';
import { verificarToken } from '../middleware/auth.js';
import { catalogo, pasajerosDeTour } from '../controllers/tourController.js';

const router = Router();

// Para el frontend de Reservaciones (requiere iniciar sesion)
router.get('/catalogo', verificarToken, catalogo);

// Para el sistema de Tours. Sin clave: por ahora cualquier equipo puede consultar
// (proyecto escolar, solo funcionalidad). Para pedir clave, agrega verificarApiKey(...).
router.get('/pasajeros', pasajerosDeTour);
router.get('/pasajeros/cliente/:cliente', pasajerosDeTour);
router.get('/pasajeros/:tour', pasajerosDeTour);
router.post('/pasajeros', pasajerosDeTour);

export default router;
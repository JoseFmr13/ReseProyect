import { Router } from 'express';
import { verificarToken } from '../middleware/auth.js';
import { listarTicketsInternos, responderTicket } from '../controllers/ticketController.js';

// Para el dashboard de Reservaciones: requiere iniciar sesion
const router = Router();
router.use(verificarToken);
router.get('/', listarTicketsInternos);          // tickets con las reservaciones de cada cliente
router.patch('/:noTicket', responderTicket);     // estado, descripcion y devolucion
export default router;
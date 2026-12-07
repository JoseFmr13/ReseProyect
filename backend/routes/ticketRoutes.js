import { Router } from 'express';
import { recibirTicket, listarTickets, obtenerTicket } from '../controllers/ticketController.js';

const router = Router();
router.post('/', recibirTicket);          // Quejas nos manda un ticket
router.get('/', listarTickets);           // Quejas consulta los tickets
router.get('/:noTicket', obtenerTicket);  // Quejas consulta uno por su numero
export default router;
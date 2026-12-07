import { Router } from 'express';
import { verificarToken, soloAdmin } from '../middleware/auth.js';
import { catalogo, enviarPasajeros } from '../controllers/eventoController.js';

const router = Router();
router.use(verificarToken);
router.get('/catalogo', catalogo);                                   // eventos que se pueden vender
router.post('/:idEvento/pasajeros', soloAdmin, enviarPasajeros);     // envia la lista a Eventos
export default router;

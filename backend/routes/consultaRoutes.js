import { Router } from 'express';
import { listar, obtenerPorFolio } from '../controllers/consultaController.js';

// Sin clave: por ahora cualquier equipo puede consultar (proyecto escolar, solo funcionalidad).
// Para pedir clave, agrega verificarApiKey(...) antes de los controladores, como en checkinRoutes.js.
const router = Router();
router.get('/', listar);
router.get('/:folio', obtenerPorFolio);
export default router;

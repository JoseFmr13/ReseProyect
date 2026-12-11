// Avisa a Tours de los tours de reservaciones ya confirmadas, sin pasar por el banco.
// Solo avisa los tours que todavia no se han descontado, asi que se puede repetir sin riesgo.
// Uso (desde la carpeta backend):
//   node reenviar_tours.js RES-MX3X9IU9   -> avisa los tours de esa reservacion
//   node reenviar_tours.js                -> avisa las confirmadas con tours que aun no se han enviado
import 'dotenv/config';
import mongoose from 'mongoose';
import conectarDB from './config/db.js';
import Reservacion from './models/Reservacion.js';
import './models/Cliente.js';
import { sincronizarTours } from './services/toursService.js';

const folio = process.argv[2];

await conectarDB();

const filtro = folio
  ? { folio }
  : { estado: { $in: ['confirmada', 'check_in'] }, 'tours.0': { $exists: true }, 'sincronizacionTours.enviado': { $ne: true } };
const lista = await Reservacion.find(filtro).sort({ createdAt: -1 }).limit(folio ? 1 : 50);

if (lista.length === 0) {
  console.log(folio ? `No existe la reservacion ${folio}.` : 'No hay reservaciones con tours pendientes de avisar.');
}

for (const r of lista) {
  console.log(`Avisando a Tours de ${r.folio}...`);
  await sincronizarTours(r._id, 'reservar');
  const actual = await Reservacion.findById(r._id);
  const s = actual.sincronizacionTours;
  console.log(s?.enviado ? `  OK: ${r.folio} descontada en Tours` : `  ERROR: ${s?.error || 'sin detalle'}`);
}

await mongoose.disconnect();

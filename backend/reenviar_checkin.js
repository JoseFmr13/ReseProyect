// Reenvia a Check In reservaciones que ya estan confirmadas, sin pasar por el banco.
// Uso (desde la carpeta backend):
//   node reenviar_checkin.js RES-MX3X9IU9   -> reenvia esa reservacion
//   node reenviar_checkin.js                -> reenvia las confirmadas que aun no se han enviado
import 'dotenv/config';
import mongoose from 'mongoose';
import conectarDB from './config/db.js';
import Reservacion from './models/Reservacion.js';
import './models/Cliente.js';
import './models/Viaje.js';
import { enviarReservacionACheckin } from './services/checkinService.js';

const folio = process.argv[2];

await conectarDB();

const filtro = folio
  ? { folio }
  : { estado: 'confirmada', 'sincronizacionCheckin.enviado': { $ne: true } };
const lista = await Reservacion.find(filtro).sort({ createdAt: -1 }).limit(folio ? 1 : 20);

if (lista.length === 0) {
  console.log(folio ? `No existe la reservacion ${folio}.` : 'No hay reservaciones confirmadas pendientes de enviar.');
}

for (const r of lista) {
  console.log(`Enviando ${r.folio} a Check In...`);
  await enviarReservacionACheckin(r._id);
  const actual = await Reservacion.findById(r._id);
  const s = actual.sincronizacionCheckin;
  console.log(s?.enviado ? `  OK: ${r.folio} enviada a Check In` : `  ERROR: ${s?.error || 'sin detalle'}`);
}

await mongoose.disconnect();
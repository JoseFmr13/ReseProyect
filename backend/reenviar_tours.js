// Avisa a Tours de los tours de reservaciones ya confirmadas, sin pasar por el banco.
// Normalmente solo avisa los tours que todavia no se han mandado, asi que se puede repetir sin riesgo.
// Uso (desde la carpeta backend):
//   node reenviar_tours.js --listar              -> muestra las reservaciones confirmadas que tienen tours (folio, cliente y tours)
//   node reenviar_tours.js                       -> avisa las confirmadas con tours que aun no se han enviado
//   node reenviar_tours.js RES-MX3X9IU9          -> avisa los tours de esa reservacion (si ya se enviaron, no repite)
//   node reenviar_tours.js RES-MX3X9IU9 --forzar -> vuelve a mandar los tours de esa reservacion aunque ya se hayan
//                                                   enviado (sirve para probar). Tours recibe el aviso otra vez.
import 'dotenv/config';
import mongoose from 'mongoose';
import conectarDB from './config/db.js';
import Reservacion from './models/Reservacion.js';
import './models/Cliente.js';
import { sincronizarTours } from './services/toursService.js';

const args = process.argv.slice(2);
const folio = args.find((a) => !a.startsWith('--'));
const forzar = args.includes('--forzar');
const listar = args.includes('--listar');

if (forzar && !folio) {
  console.log('--forzar solo se usa con el folio de una reservacion, por ejemplo: node reenviar_tours.js RES-MX3X9IU9 --forzar');
  process.exit(1);
}

await conectarDB();

if (listar) {
  const conTours = await Reservacion.find({ estado: { $in: ['confirmada', 'check_in'] }, 'tours.0': { $exists: true } })
    .populate('cliente')
    .sort({ createdAt: -1 })
    .limit(30);
  if (conTours.length === 0) console.log('No hay reservaciones confirmadas con tours.');
  for (const r of conTours) {
    const enviado = r.sincronizacionTours?.enviado ? 'enviado a Tours' : 'sin enviar';
    console.log(`${r.folio}  ${r.cliente?.nombreCompleto ?? ''}  [${enviado}]`);
    for (const t of r.tours) console.log(`    - ${t.nombre} (${t.idTour}), ${t.numPersonas} personas, ${String(t.fecha).slice(0, 10)}`);
  }
  await mongoose.disconnect();
  process.exit(0);
}

const filtro = folio
  ? { folio }
  : { estado: { $in: ['confirmada', 'check_in'] }, 'tours.0': { $exists: true }, 'sincronizacionTours.enviado': { $ne: true } };
const lista = await Reservacion.find(filtro).sort({ createdAt: -1 }).limit(folio ? 1 : 50);

if (lista.length === 0) {
  console.log(folio ? `No existe la reservacion ${folio}.` : 'No hay reservaciones con tours pendientes de avisar.');
}

for (const r of lista) {
  if (!r.tours?.length) {
    console.log(`  ${r.folio} no tiene tours: no hay nada que avisar.`);
    continue;
  }
  if (forzar) {
    // Borra la cuenta de lo ya enviado para que se vuelva a mandar cada tour
    await Reservacion.updateOne(
      { _id: r._id },
      { $set: { 'sincronizacionTours.tours': [], 'sincronizacionTours.enviado': false } }
    );
  }
  console.log(`Avisando a Tours de ${r.folio}${forzar ? ' (reenvio forzado)' : ''}...`);
  await sincronizarTours(r._id, 'reservar');
  const actual = await Reservacion.findById(r._id);
  const s = actual.sincronizacionTours;
  console.log(s?.enviado ? `  OK: Tours acepto el aviso de ${r.folio}` : `  ERROR: ${s?.error || 'sin detalle'}`);
}

await mongoose.disconnect();

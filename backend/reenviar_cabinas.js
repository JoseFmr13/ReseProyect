// Avisa a Cabinas el resultado del pago de los apartados que se quedaron sin avisar
// (APROBADO para reservaciones confirmadas, RECHAZADO para las de pago rechazado).
// Solo envia los apartados que todavia no tienen resultado, asi que se puede repetir sin riesgo.
// Ojo: Cabinas vence el apartado si el pago no llega en 15 minutos; en ese caso puede rechazar el aviso.
// Uso (desde la carpeta backend):
//   node reenviar_cabinas.js RES-MX3X9IU9   -> avisa los apartados de esa reservacion
//   node reenviar_cabinas.js                -> avisa todas las que tengan apartados pendientes
import 'dotenv/config';
import mongoose from 'mongoose';
import conectarDB from './config/db.js';
import Reservacion from './models/Reservacion.js';
import { notificarPagoCabinas } from './services/cabinasService.js';

const folio = process.argv[2];

await conectarDB();

const filtro = folio
  ? { folio }
  : {
      'apartadosCabinas.0': { $exists: true },
      estado: { $in: ['confirmada', 'check_in', 'pago_rechazado'] },
      'sincronizacionCabinas.enviado': { $ne: true },
    };
const lista = await Reservacion.find(filtro).sort({ createdAt: -1 }).limit(folio ? 1 : 50);

if (lista.length === 0) {
  console.log(folio ? `No existe la reservacion ${folio}.` : 'No hay apartados de cabinas pendientes de avisar.');
}

for (const r of lista) {
  if (!['confirmada', 'check_in', 'pago_rechazado'].includes(r.estado)) {
    console.log(`  Se omite ${r.folio}: esta en estado ${r.estado} (el pago aun no se resuelve o fue cancelada).`);
    continue;
  }
  const resultado = r.estado === 'pago_rechazado' ? 'RECHAZADO' : 'APROBADO';
  console.log(`Avisando a Cabinas (${resultado}) de ${r.folio}...`);
  await notificarPagoCabinas(r._id, resultado);
  const s = (await Reservacion.findById(r._id)).sincronizacionCabinas;
  console.log(s?.enviado ? `  OK: ${r.folio}` : `  ERROR: ${s?.error || 'sin detalle'}`);
}

await mongoose.disconnect();

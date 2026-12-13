import Reservacion from '../models/Reservacion.js';
import Viaje from '../models/Viaje.js';
import { enviarReservacionACheckin } from './checkinService.js';
import { sincronizarTours } from './toursService.js';
import { sincronizarEvento } from './eventosService.js';
import { notificarPagoCabinas } from './cabinasService.js';
import { enSegundoPlano } from './segundoPlano.js';

// Traduce el estado que manda el banco a 'confirmado' | 'rechazado' | 'desconocido'.
// Primero se revisan los negativos, para que "NO CONFIRMADO" no se tome como confirmado.
export const interpretarEstado = (valor) => {
  const t = String(valor ?? '').toLowerCase();
  if (/(no[\s_-]*confirm|no[\s_-]*aprob|no[\s_-]*acept|unconfirm|rechaz|deneg|denied|declin|fall|error|cancel|reject|insuf|fondos)/.test(t)) return 'rechazado';
  if (/(confirm|acept|aprob|exito|success|complet)/.test(t)) return 'confirmado';
  return 'desconocido';
};

// Aplica la respuesta del banco a una reservacion que esta en 'pendiente_pago'.
// Solo actua una vez: si la reservacion ya no esta pendiente (por ejemplo, llega dos veces
// la misma respuesta) no hace nada.
// datos: { noTr, fecha, folioComprobante, monto, motivo } tal como los manda el banco.
export const aplicarResultadoPago = async (reservacionId, resultado, datos = {}) => {
  const extra = {};
  if (datos.noTr) extra['pago.noTr'] = String(datos.noTr);
  if (datos.folioComprobante) extra['pago.folioComprobante'] = String(datos.folioComprobante);
  if (datos.monto !== undefined && datos.monto !== null && !Number.isNaN(Number(datos.monto))) {
    extra['pago.montoCobrado'] = Number(datos.monto);
  }
  const f = datos.fecha ? new Date(datos.fecha) : null;
  extra['pago.fechaPago'] = f && !Number.isNaN(f.getTime()) ? f : new Date();
  if (resultado !== 'confirmado' && datos.motivo) extra['pago.motivoRechazo'] = String(datos.motivo);

  if (resultado === 'confirmado') {
    const r = await Reservacion.findOneAndUpdate(
      { _id: reservacionId, estado: 'pendiente_pago' },
      { $set: { estado: 'confirmada', 'pago.estado': 'aprobado', ...extra } },
      { returnDocument: 'after' }
    );
    // Solo con el pago confirmado se contacta a Check In (sin esperar su respuesta)
    if (r) {
      await enSegundoPlano(
        enviarReservacionACheckin(r._id).catch((e) => console.warn('Check In:', e.message)),
        // Tours descuenta de su disponibilidad los lugares de los tours de esta reservacion
        sincronizarTours(r._id, 'reservar').catch((e) => console.warn('Tours:', e.message)),
        // Cabinas confirma el pago de los apartados hechos al crear la reservacion
        notificarPagoCabinas(r._id, 'APROBADO').catch((e) => console.warn('Cabinas:', e.message)),
        // Eventos recibe la lista de pasajeros actualizada del evento de esta reservacion
        r.evento?.idEvento ? sincronizarEvento(r.evento.idEvento).catch((e) => console.warn('Eventos:', e.message)) : null
      );
    }
    return r;
  }

  const r = await Reservacion.findOneAndUpdate(
    { _id: reservacionId, estado: 'pendiente_pago' },
    { $set: { estado: 'pago_rechazado', 'pago.estado': 'rechazado', ...extra } },
    { returnDocument: 'after' }
  );
  // Pago rechazado: se libera el camarote y NO se contacta a Check In
  if (r) {
    await Viaje.updateOne(
      { _id: r.viaje, 'camarotes.tipo': r.tipoCamarote },
      { $inc: { 'camarotes.$.disponibles': 1 } }
    );
    // Cabinas libera los apartados (pago RECHAZADO)
    await enSegundoPlano(notificarPagoCabinas(r._id, 'RECHAZADO').catch((e) => console.warn('Cabinas:', e.message)));
  }
  return r;
};

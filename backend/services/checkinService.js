import Reservacion from '../models/Reservacion.js';
import { integraciones } from '../config/integraciones.js';

const dia = (d) => new Date(d).toISOString().slice(0, 10);

// Cabinas como las ve el pasajero (101, 102...); si una reservacion vieja no trae el numero, se usa su id
const numeroDeCabina = (c) => c.numeroCabina || c.idCabina;

// Campo `cabina` de Check In: si la reservacion tiene una sola cabina se manda ese valor; si tiene varias,
// la lista con todas en el orden en que se eligieron. Sin cabinas elegidas se manda el tipo de camarote.
const cabinaParaCheckin = (r) => {
  const numeros = (r.cabinas || []).map(numeroDeCabina);
  if (numeros.length > 1) return numeros;
  return numeros[0] || r.numeroCabina || r.idCabina || r.tipoCamarote;
};

// Envia una reservacion ya confirmada a Check In y guarda el resultado en la reservacion
export const enviarReservacionACheckin = async (reservacionId) => {
  const r = await Reservacion.findById(reservacionId).populate('cliente').populate('viaje');
  if (!r) return;

  try {
    const salida = r.viaje.fechaSalida ? new Date(r.viaje.fechaSalida) : new Date();
    const regreso = new Date(salida.getTime() + (r.viaje.duracionDias || 7) * 86400000);
    const c = r.cliente;

    const headers = { 'Content-Type': 'application/json' };
    if (integraciones.checkinApiKey) headers.Authorization = `Bearer ${integraciones.checkinApiKey}`;

    const resp = await fetch(integraciones.checkinUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        clave_reserva: r.folio,
        cabina: cabinaParaCheckin(r), // una cabina: "106"; varias: ["106", "102", "101"]
        fecha_embarque: dia(salida),
        fecha_desembarque: dia(regreso),
        // Todos los pasajeros: primero el titular (el cliente) y despues los acompanantes
        pasajeros: [
          {
            nombre: c.nombreCompleto,
            fecha_nacimiento: c.fechaNacimiento ? dia(c.fechaNacimiento) : '1990-01-01',
            telefono: c.telefono || null,
            correo: c.email || null,
            nacionalidad: c.nacionalidad || 'Mexicana',
          },
          ...(r.acompanantes || []).map((a) => ({
            nombre: a.nombreCompleto,
            fecha_nacimiento: a.fechaNacimiento || '1990-01-01',
            telefono: a.telefono || null,
            correo: a.correo || null,
            nacionalidad: a.nacionalidad || 'Mexicana',
          })),
        ],
        origen_reservaciones: { cliente: c, viaje: r.viaje, reservacion: r },
      }),
      signal: AbortSignal.timeout(60000), // el servicio en Render puede tardar en despertar
    });

    if (!resp.ok) throw new Error(`Check In respondió con estado ${resp.status}`);
    await Reservacion.updateOne(
      { _id: r._id },
      { $set: { 'sincronizacionCheckin.enviado': true, 'sincronizacionCheckin.fecha': new Date(), 'sincronizacionCheckin.error': null } }
    );
  } catch (err) {
    console.warn(`No se pudo enviar ${r.folio} a Check In:`, err.message);
    await Reservacion.updateOne(
      { _id: r._id },
      { $set: { 'sincronizacionCheckin.enviado': false, 'sincronizacionCheckin.fecha': new Date(), 'sincronizacionCheckin.error': err.message } }
    );
  }
};

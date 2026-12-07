import Reservacion from '../models/Reservacion.js';
import {
  obtenerCatalogo, soloVendibles, armarListaPasajeros, enviarListaAEventos,
} from '../services/eventosService.js';

// Eventos que se pueden ofrecer en una reservacion (los publica Eventos)
export const catalogo = async (req, res) => {
  try {
    res.json(soloVendibles(await obtenerCatalogo()));
  } catch (err) {
    res.status(502).json({ msg: `No se pudo consultar el catálogo de Eventos: ${err.message}` });
  }
};

// Envia a Eventos la lista de pasajeros de un evento (RSV_VENDIDAS_EV).
// Toma las reservaciones confirmadas que incluyen ese evento. Eventos reemplaza su lista
// con cada envio, asi que se puede volver a enviar.
export const enviarPasajeros = async (req, res) => {
  const { idEvento } = req.params;

  const reservaciones = await Reservacion.find({
    'evento.idEvento': idEvento,
    estado: { $in: ['confirmada', 'check_in'] },
  }).populate('cliente', 'idCliente nombreCompleto').sort({ createdAt: 1 });

  if (reservaciones.length === 0) {
    return res.status(404).json({ msg: 'No hay reservaciones confirmadas para ese evento' });
  }

  const cuerpo = armarListaPasajeros(idEvento, reservaciones);
  try {
    const respuesta = await enviarListaAEventos(cuerpo);
    res.json({
      status: 'enviado',
      id_evento: cuerpo.id_evento,
      reservaciones: cuerpo.pasajeros.length,
      asistentes_esperados: cuerpo.asistentes_esperados,
      respuesta,
    });
  } catch (err) {
    res.status(502).json({ msg: `No se pudo enviar la lista a Eventos: ${err.message}` });
  }
};

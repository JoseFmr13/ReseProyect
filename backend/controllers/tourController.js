import Reservacion from '../models/Reservacion.js';
import Cliente from '../models/Cliente.js';
import { obtenerCatalogoTours, armarListaPasajerosTour } from '../services/toursService.js';

// Tours que se pueden ofrecer en una reservacion (los publica el equipo de Tours)
export const catalogo = async (req, res) => {
  try {
    res.json(await obtenerCatalogoTours());
  } catch (err) {
    res.status(502).json({ msg: `No se pudo consultar el catálogo de Tours: ${err.message}` });
  }
};

const escapar = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Pasajeros que consulta Tours desde su sistema. Se puede buscar por tour, por cliente o por los dos.
//   GET  /api/tours/pasajeros/:tour                  por tour (su id o su nombre exacto)
//   GET  /api/tours/pasajeros?tour=...               por tour
//   GET  /api/tours/pasajeros?cliente=...            por nombre del cliente (coincidencia parcial)
//   GET  /api/tours/pasajeros/cliente/:cliente       por nombre del cliente
//        Devuelve a los clientes con reservacion confirmada, tengan tour o no: el campo "tours"
//        solo aparece si el cliente ya reservo alguno (asi Tours sabe a quien ofrecerle uno).
//   GET  /api/tours/pasajeros?tour=...&cliente=...   los dos filtros a la vez
//   POST /api/tours/pasajeros   con { "id_tour": "..." } o { "nombre": "..." } y/o { "cliente": "..." }
export const pasajerosDeTour = async (req, res) => {
  const body = req.body || {};
  const consulta = String(
    req.params.tour ?? req.query.tour ?? body.id_tour ?? body.Id_tour ?? body.tour ?? body.nombre ?? ''
  ).trim();
  const nombreCliente = String(
    req.params.cliente ?? req.query.cliente ?? body.cliente ?? body.nombre_cliente ?? body.nombre_completo ?? ''
  ).trim();

  if (!consulta && !nombreCliente) {
    return res.status(400).json({
      msg: 'Falta qué buscar: manda el tour (id_tour, tour o nombre) o el nombre del cliente (cliente)',
    });
  }

  const filtro = { estado: { $in: ['confirmada', 'check_in'] } };

  if (consulta) {
    filtro.tours = {
      $elemMatch: { $or: [{ idTour: consulta }, { nombre: new RegExp(`^${escapar(consulta)}$`, 'i') }] },
    };
  }

  if (nombreCliente) {
    const ids = await Cliente.distinct('_id', { nombreCompleto: new RegExp(escapar(nombreCliente), 'i') });
    filtro.cliente = { $in: ids };
  }

  const reservaciones = await Reservacion.find(filtro)
    .populate('cliente', 'idCliente nombreCompleto email telefono')
    .sort({ createdAt: 1 })
    .limit(200);

  // Al buscar por cliente se agrega la lista de tours que reservo (si tiene alguno)
  res.json(armarListaPasajerosTour(reservaciones, Boolean(nombreCliente)));
};
import mongoose from 'mongoose';
import Reservacion from '../models/Reservacion.js';
import Cliente from '../models/Cliente.js';

// Consulta para Atencion a Clientes (Quejas): folio de la reservacion, ID y nombre del cliente.
// Solo reservaciones reales: se dejan fuera las que esperan pago o cuyo pago fue rechazado.
const ESTADOS = ['confirmada', 'check_in', 'cancelada'];

const aRegistro = (r) => ({
  folio: r.folio,
  idCliente: r.cliente?.idCliente || String(r.cliente?._id ?? ''),
  nombreCliente: r.cliente?.nombreCompleto ?? '',
});

const poblar = { path: 'cliente', select: 'idCliente nombreCompleto' };

// GET /api/reservaciones/consulta                 -> lista (mas recientes primero, maximo 200)
// GET /api/reservaciones/consulta?folio=RES-...   -> filtra por folio
// GET /api/reservaciones/consulta?idCliente=CLI-... -> reservaciones de un cliente
export const listar = async (req, res) => {
  const filtro = { estado: { $in: ESTADOS } };
  if (req.query.folio) filtro.folio = String(req.query.folio);

  if (req.query.idCliente) {
    const id = String(req.query.idCliente);
    // Acepta el idCliente legible (CLI-12345) o el _id de Mongo
    const condiciones = [{ idCliente: id }];
    if (mongoose.isValidObjectId(id)) condiciones.push({ _id: id });
    const clientes = await Cliente.find({ $or: condiciones }).select('_id');
    filtro.cliente = { $in: clientes.map((c) => c._id) };
  }

  const lista = await Reservacion.find(filtro).populate(poblar).sort({ createdAt: -1 }).limit(200);
  res.json(lista.map(aRegistro));
};

// GET /api/reservaciones/consulta/RES-MX2QAAIQ -> una sola reservacion
export const obtenerPorFolio = async (req, res) => {
  const r = await Reservacion.findOne({ folio: req.params.folio, estado: { $in: ESTADOS } }).populate(poblar);
  if (!r) return res.status(404).json({ msg: 'No existe una reservación con ese folio' });
  res.json(aRegistro(r));
};

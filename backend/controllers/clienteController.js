import mongoose from 'mongoose';
import Cliente from '../models/Cliente.js';
import Reservacion from '../models/Reservacion.js';

// Solo estos campos se pueden capturar o editar desde la pantalla de clientes
const CAMPOS = ['nombreCompleto', 'identificacion', 'telefono', 'email', 'domicilio'];

const soloCampos = (body = {}) => {
  const datos = {};
  for (const campo of CAMPOS) {
    if (body[campo] !== undefined) {
      datos[campo] = typeof body[campo] === 'string' ? body[campo].trim() : body[campo];
    }
  }
  return datos;
};

const escaparRegex = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const mensajeValidacion = (err) =>
  Object.values(err.errors || {}).map((e) => e.message).join('. ') || 'Datos del cliente no válidos';

export const crearCliente = async (req, res) => {
  const datos = soloCampos(req.body);
  const existe = datos.identificacion
    ? await Cliente.findOne({ identificacion: datos.identificacion })
    : null;
  if (existe) return res.status(409).json({ msg: 'Ya existe un cliente con esa identificación', cliente: existe });
  try {
    const cliente = await Cliente.create(datos);
    res.status(201).json(cliente);
  } catch (err) {
    if (err.name === 'ValidationError') return res.status(400).json({ msg: mensajeValidacion(err) });
    throw err;
  }
};

// API para la devolucion

// Lista de clientes con el numero de reservaciones de cada uno
export const listarClientes = async (req, res) => {
  const { q } = req.query;
  let filtro = {};
  if (q && q.trim()) {
    const rx = new RegExp(escaparRegex(q.trim()), 'i');
    filtro = { $or: [
      { nombreCompleto: rx },
      { identificacion: rx },
      { telefono: rx },
      { email: rx },
      { idCliente: rx },
    ] };
  }
  const clientes = await Cliente.find(filtro).sort({ createdAt: -1 }).limit(200).lean();

  const conteos = await Reservacion.aggregate([
    { $match: { cliente: { $in: clientes.map((c) => c._id) } } },
    { $group: {
      _id: '$cliente',
      total: { $sum: 1 },
      vigentes: { $sum: { $cond: [{ $in: ['$estado', ['cancelada', 'pago_rechazado']] }, 0, 1] } },
    } },
  ]);
  const porCliente = new Map(conteos.map((c) => [String(c._id), c]));

  res.json(clientes.map((c) => ({
    ...c,
    totalReservaciones: porCliente.get(String(c._id))?.total || 0,
    reservacionesVigentes: porCliente.get(String(c._id))?.vigentes || 0,
  })));
};

export const obtenerCliente = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ msg: 'Identificador no válido' });
  const cliente = await Cliente.findById(req.params.id);
  if (!cliente) return res.status(404).json({ msg: 'Cliente no encontrado' });
  res.json(cliente);
};

// Historial de reservaciones de un cliente (mas recientes primero)
export const reservacionesDeCliente = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ msg: 'Identificador no válido' });
  const reservaciones = await Reservacion.find({ cliente: req.params.id })
    .populate({ path: 'viaje', select: 'destino fechaSalida duracionDias' })
    .select('folio viaje tipoCamarote numeroPasajeros importe estado createdAt')
    .sort({ createdAt: -1 });
  res.json(reservaciones);
};

export const actualizarCliente = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ msg: 'Identificador no válido' });
  const datos = soloCampos(req.body);

  // La identificacion es unica: no se permite quedarse con la de otro cliente
  if (datos.identificacion) {
    const otro = await Cliente.findOne({ identificacion: datos.identificacion, _id: { $ne: req.params.id } });
    if (otro) return res.status(409).json({ msg: 'Ya existe otro cliente con esa identificación' });
  }

  try {
    const cliente = await Cliente.findByIdAndUpdate(req.params.id, datos, { new: true, runValidators: true });
    if (!cliente) return res.status(404).json({ msg: 'Cliente no encontrado' });
    res.json(cliente);
  } catch (err) {
    if (err.name === 'ValidationError') return res.status(400).json({ msg: mensajeValidacion(err) });
    throw err;
  }
};

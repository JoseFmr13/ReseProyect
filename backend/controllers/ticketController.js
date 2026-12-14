import mongoose from 'mongoose';
import Cliente from '../models/Cliente.js';
import Ticket from '../models/Ticket.js';
import Reservacion from '../models/Reservacion.js';
import { enviarTicketAQuejas } from '../services/quejasService.js';
import { armarFiltroTickets, regexSeguro } from '../utils/filtros.js';

const ESTADOS_TICKET = ['RECIBIDO', 'EN_ATENCION', 'ATENDIDO'];

// Forma en que se le entrega un ticket a Atencion a Clientes (mismos nombres que ellos mandan)
const formatearTicket = (t) => ({
  No_Ticket_Seguimiento: t.noTicketSeguimiento,
  ID_Cliente: t.idCliente,
  nombreCliente: t.cliente?.nombreCompleto || '',
  NombreArea: t.nombreArea,
  DescripcionSituacion: t.descripcionSituacion,
  estado: t.estado,
  respuesta: t.respuesta || '',
  folio_reservacion: t.folioReservacion || '',
  monto_devolucion: t.montoDevolucion ?? null,
  compensacion: t.compensacion ? 'SI' : 'NO',
  fecha_respuesta: t.fechaRespuesta || null,
  fecha_recepcion: t.createdAt,
  fecha_actualizacion: t.updatedAt,
});

// Estado del envio a Quejas (solo para el dashboard)
const envioDe = (t) => ({
  enviado: Boolean(t.envioQuejas?.enviado),
  fecha: t.envioQuejas?.fecha || null,
  error: t.envioQuejas?.error || '',
});

// API-5-3 (interfaz 6 TICKET_ATN): Atencion a Clientes / Quejas manda un ticket ligado a un cliente
export const recibirTicket = async (req, res) => {
  const {
    No_Ticket_Seguimiento: noTicket,
    ID_Cliente: idCliente,
    NombreArea: nombreArea,
    DescripcionSituacion: descripcion,
  } = req.body || {};

  if (!noTicket || !idCliente || !nombreArea || !descripcion) {
    return res.status(400).json({
      msg: 'Faltan campos obligatorios: No_Ticket_Seguimiento, ID_Cliente, NombreArea, DescripcionSituacion',
    });
  }

  // Acepta el idCliente legible (CLI-12345) o el _id de Mongo
  const condiciones = [{ idCliente: String(idCliente) }];
  if (mongoose.isValidObjectId(idCliente)) condiciones.push({ _id: idCliente });
  const cliente = await Cliente.findOne({ $or: condiciones });
  if (!cliente) return res.status(404).json({ msg: 'El ID_Cliente no existe en Reservaciones' });

  if (await Ticket.exists({ noTicketSeguimiento: String(noTicket) })) {
    return res.status(409).json({ msg: 'El ticket ya fue recibido' });
  }

  try {
    const ticket = await Ticket.create({
      noTicketSeguimiento: String(noTicket),
      cliente: cliente._id,
      idCliente: String(idCliente),
      nombreArea: String(nombreArea),
      descripcionSituacion: String(descripcion),
    });
    res.status(201).json({
      status: 'recibido',
      No_Ticket_Seguimiento: ticket.noTicketSeguimiento,
      estado: ticket.estado,
    });
  } catch (err) {
    // Dos llamadas iguales al mismo tiempo: la segunda choca con el indice unico
    if (err.code === 11000) return res.status(409).json({ msg: 'El ticket ya fue recibido' });
    throw err;
  }
};

// Consulta para Atencion a Clientes: los tickets que ya recibimos (con nuestra respuesta, si ya hay).
//   GET /api/reservaciones/tickets                        todos (maximo 200, los mas recientes primero)
//   GET /api/reservaciones/tickets?idCliente=CLI-79652    solo los de un cliente
//   GET /api/reservaciones/tickets?estado=RECIBIDO        solo los de un estado
//   GET /api/reservaciones/tickets/:noTicket              uno por su numero de seguimiento
export const listarTickets = async (req, res) => {
  const filtro = {};
  if (req.query.idCliente) filtro.idCliente = String(req.query.idCliente);
  if (req.query.estado) filtro.estado = String(req.query.estado).toUpperCase();

  const tickets = await Ticket.find(filtro)
    .populate('cliente', 'nombreCompleto')
    .sort({ createdAt: -1 })
    .limit(200);
  res.json(tickets.map(formatearTicket));
};

export const obtenerTicket = async (req, res) => {
  const ticket = await Ticket.findOne({ noTicketSeguimiento: String(req.params.noTicket) })
    .populate('cliente', 'nombreCompleto');
  if (!ticket) return res.status(404).json({ msg: 'No existe un ticket con ese No_Ticket_Seguimiento' });
  res.json(formatearTicket(ticket));
};

// ---- Dashboard de Reservaciones (requiere iniciar sesion) ----

// GET /api/tickets
// Igual que la consulta de Quejas, pero cada ticket trae las reservaciones del cliente
// para poder elegir a cual se refiere la devolucion. Filtros opcionales (se pueden combinar):
//   q             numero de ticket, cliente (nombre o ID), area o texto de la situacion
//   estado        RECIBIDO | EN_ATENCION | ATENDIDO
//   desde, hasta  fecha en que se recibio el ticket (ISO)
//   devolucion    si | no (con o sin reservacion de devolucion)
//   compensacion  si | no
//   envio         enviado | pendiente (tickets atendidos pendientes de mandar a Quejas)
//   orden         recientes | antiguas
// Devuelve hasta 300 tickets.
export const listarTicketsInternos = async (req, res) => {
  const ids = {};
  if (req.query.q && String(req.query.q).trim()) {
    const clientes = await Cliente.find({ nombreCompleto: regexSeguro(req.query.q) }).select('_id').limit(500);
    ids.clientes = clientes.map((c) => c._id);
  }
  const { filtro, orden } = armarFiltroTickets(req.query, ids);

  const tickets = await Ticket.find(filtro)
    .populate('cliente', 'nombreCompleto')
    .sort(orden)
    .limit(300);

  const idsClientes = tickets.map((t) => t.cliente?._id).filter(Boolean);
  const reservaciones = await Reservacion.find({
    cliente: { $in: idsClientes },
    estado: { $in: ['confirmada', 'check_in', 'cancelada'] },
  }).populate('viaje', 'destino fechaSalida').sort({ createdAt: -1 });

  const porCliente = new Map();
  for (const r of reservaciones) {
    const clave = String(r.cliente);
    if (!porCliente.has(clave)) porCliente.set(clave, []);
    porCliente.get(clave).push({
      folio: r.folio,
      importe: r.importe,
      estado: r.estado,
      destino: r.viaje?.destino ?? '',
      fechaSalida: r.viaje?.fechaSalida ?? null,
    });
  }

  res.json(tickets.map((t) => ({
    ...formatearTicket(t),
    envio_quejas: envioDe(t),
    reservaciones: porCliente.get(String(t.cliente?._id)) || [],
  })));
};

// PATCH /api/tickets/:noTicket
// Body (todo opcional): { estado, respuesta, folioReservacion, montoDevolucion, compensacion }
// Registra la respuesta para Quejas: no mueve dinero (los reembolsos reales se aprueban
// desde la solicitud de reembolso de la reservacion). Al guardar un ticket ATENDIDO se envia
// a Quejas (POST); si el envio falla, la respuesta igual queda guardada y se puede reenviar
// volviendo a guardar.
export const responderTicket = async (req, res) => {
  const ticket = await Ticket.findOne({ noTicketSeguimiento: String(req.params.noTicket) });
  if (!ticket) return res.status(404).json({ msg: 'No existe un ticket con ese No_Ticket_Seguimiento' });

  const { estado, respuesta, folioReservacion, montoDevolucion, compensacion } = req.body || {};

  if (estado !== undefined) {
    if (!ESTADOS_TICKET.includes(estado)) {
      return res.status(400).json({ msg: `Estado no válido. Usa: ${ESTADOS_TICKET.join(', ')}` });
    }
    ticket.estado = estado;
  }

  if (respuesta !== undefined) {
    const texto = String(respuesta ?? '').trim();
    if (texto.length > 1000) return res.status(400).json({ msg: 'La descripción admite máximo 1000 caracteres' });
    ticket.respuesta = texto;
  }

  if (compensacion !== undefined) {
    ticket.compensacion = compensacion === true || compensacion === 'true' || String(compensacion).toUpperCase() === 'SI';
  }

  if (folioReservacion !== undefined) ticket.folioReservacion = String(folioReservacion ?? '').trim();

  const hayMonto = montoDevolucion !== undefined && montoDevolucion !== null && montoDevolucion !== '';
  if (hayMonto) {
    const monto = Number(montoDevolucion);
    if (!Number.isFinite(monto) || monto < 0) {
      return res.status(400).json({ msg: 'El monto de devolución debe ser un número mayor o igual a 0' });
    }
    ticket.montoDevolucion = Math.round(monto * 100) / 100;
  } else if (montoDevolucion !== undefined) {
    ticket.montoDevolucion = null;
  }

  // La devolucion se refiere a una reservacion del mismo cliente, y no puede superar su importe
  if (ticket.folioReservacion) {
    const r = await Reservacion.findOne({ folio: ticket.folioReservacion, cliente: ticket.cliente });
    if (!r) return res.status(400).json({ msg: 'La reservación no existe o no pertenece a este cliente' });
    if (ticket.montoDevolucion != null && ticket.montoDevolucion > r.importe) {
      return res.status(400).json({
        msg: `La devolución no puede ser mayor al importe de la reservación (${r.importe})`,
      });
    }
  } else if (ticket.montoDevolucion != null) {
    return res.status(400).json({ msg: 'Para indicar un monto de devolución elige la reservación' });
  }

  if (ticket.estado === 'ATENDIDO' && !ticket.respuesta) {
    return res.status(400).json({ msg: 'Para marcar el ticket como atendido escribe la descripción de la respuesta' });
  }

  if (respuesta !== undefined || folioReservacion !== undefined || montoDevolucion !== undefined
      || compensacion !== undefined) {
    ticket.fechaRespuesta = new Date();
  }

  // Un ticket atendido se manda a Quejas con la compensacion
  if (ticket.estado === 'ATENDIDO') {
    try {
      await enviarTicketAQuejas(ticket);
      ticket.envioQuejas = { enviado: true, fecha: new Date(), error: '' };
    } catch (err) {
      console.error(`No se pudo enviar ${ticket.noTicketSeguimiento} a Quejas:`, err.message);
      ticket.envioQuejas = { enviado: false, fecha: new Date(), error: err.message };
    }
  }

  await ticket.save();
  await ticket.populate('cliente', 'nombreCompleto');
  res.json({ ...formatearTicket(ticket), envio_quejas: envioDe(ticket) });
};
import mongoose from 'mongoose';
import Reservacion from '../models/Reservacion.js';
import Viaje from '../models/Viaje.js';
import { obtenerCatalogoCabinas, soloReservables, libreEnRango, fechasDelViaje } from '../services/cabinasService.js';

// Reservaciones que mantienen ocupada una cabina
const ESTADOS_QUE_OCUPAN = ['pendiente_pago', 'confirmada', 'check_in'];

// idCabina de las cabinas ya reservadas en un viaje (la misma cabina si se puede usar en otro viaje)
export const idsCabinasOcupadas = async (viajeId) => {
  const filtro = { viaje: viajeId, estado: { $in: ESTADOS_QUE_OCUPAN } };
  const [principales, adicionales] = await Promise.all([
    Reservacion.distinct('idCabina', { ...filtro, idCabina: { $ne: null } }),
    Reservacion.distinct('cabinas.idCabina', filtro),
  ]);
  return [...new Set([...principales, ...adicionales].filter(Boolean))];
};

// Viajes (de la lista dada) que ya no tienen ninguna cabina libre: cada cabina reservable del catalogo
// de Cabinas esta ocupada por una reservacion de ese viaje o Cabinas la tiene bloqueada en esos dias.
// Si Cabinas no responde o no publica cabinas reservables, no se marca ninguno como lleno.
export const viajesSinCabinas = async (viajes) => {
  if (viajes.length === 0) return new Set();
  let reservables;
  try {
    reservables = soloReservables(await obtenerCatalogoCabinas());
  } catch {
    return new Set();
  }
  if (reservables.length === 0) return new Set();

  const reservaciones = await Reservacion.find({
    viaje: { $in: viajes.map((v) => v._id) },
    estado: { $in: ESTADOS_QUE_OCUPAN },
  }).select('viaje idCabina cabinas.idCabina').lean();

  const ocupadasPorViaje = new Map();
  for (const r of reservaciones) {
    const set = ocupadasPorViaje.get(String(r.viaje)) || new Set();
    if (r.idCabina) set.add(r.idCabina);
    (r.cabinas || []).forEach((c) => c.idCabina && set.add(c.idCabina));
    ocupadasPorViaje.set(String(r.viaje), set);
  }

  const llenos = new Set();
  for (const v of viajes) {
    const ocupadas = ocupadasPorViaje.get(String(v._id)) || new Set();
    const { fechaInicio, fechaFin } = fechasDelViaje(v);
    const hayLibre = reservables.some((c) => !ocupadas.has(c.idCabina) && libreEnRango(c, fechaInicio, fechaFin));
    if (!hayLibre) llenos.add(String(v._id));
  }
  return llenos;
};

// GET /api/cabinas/catalogo?viajeId=...
// Cabinas que el equipo de Cabinas marca como reservables, sin las que ya estan ocupadas en ese viaje.
// Con viajeId solo salen las que Cabinas tiene libres en los dias de ese viaje.
export const catalogo = async (req, res) => {
  let viaje = null;
  if (req.query.viajeId && mongoose.isValidObjectId(req.query.viajeId)) {
    viaje = await Viaje.findById(req.query.viajeId);
  }
  const fechas = viaje ? fechasDelViaje(viaje) : null;

  let lista;
  try {
    lista = await obtenerCatalogoCabinas(fechas?.fechaInicio);
  } catch (err) {
    return res.status(502).json({ msg: `No se pudo consultar el catálogo de Cabinas: ${err.message}` });
  }

  const ocupadas = viaje ? await idsCabinasOcupadas(viaje._id) : [];

  res.json(
    soloReservables(lista)
      .filter((c) => !ocupadas.includes(c.idCabina))
      .filter((c) => !fechas || libreEnRango(c, fechas.fechaInicio, fechas.fechaFin))
      .sort((a, b) => a.numeroCabina.localeCompare(b.numeroCabina, undefined, { numeric: true }))
  );
};

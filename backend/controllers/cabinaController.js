import mongoose from 'mongoose';
import Reservacion from '../models/Reservacion.js';
import { obtenerCatalogoCabinas, soloReservables } from '../services/cabinasService.js';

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

// GET /api/cabinas/catalogo?viajeId=...
// Cabinas que el equipo de Cabinas marca como reservables, sin las que ya estan ocupadas en ese viaje.
export const catalogo = async (req, res) => {
  let lista;
  try {
    lista = await obtenerCatalogoCabinas();
  } catch (err) {
    return res.status(502).json({ msg: `No se pudo consultar el catálogo de Cabinas: ${err.message}` });
  }

  let ocupadas = [];
  if (req.query.viajeId && mongoose.isValidObjectId(req.query.viajeId)) {
    ocupadas = await idsCabinasOcupadas(req.query.viajeId);
  }

  res.json(
    soloReservables(lista)
      .filter((c) => !ocupadas.includes(c.idCabina))
      .sort((a, b) => a.numeroCabina.localeCompare(b.numeroCabina, undefined, { numeric: true }))
  );
};

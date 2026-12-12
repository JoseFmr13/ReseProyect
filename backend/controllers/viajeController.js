import Viaje from '../models/Viaje.js';
import { tarifas } from '../config/tarifas.js';
import { viajeSeVende } from '../config/viajes.js';
import { viajesSinCabinas } from './cabinaController.js';

// El viaje viaja con las reglas de la reservacion (maximo de pasajeros) para que la pantalla use las mismas que el servidor.
// "reservado" indica que ya se ocuparon todas las cabinas de ese viaje: la fecha no se puede elegir.
const conTarifas = (viaje, reservados = new Set()) => ({
  ...viaje.toObject(),
  tarifas: { maxPasajeros: tarifas.maxPasajeros },
  reservado: reservados.has(String(viaje._id)),
});

// Solo se listan los viajes que se venden (Pacifico Mexicano, salida en sabado)
export const listarViajes = async (req, res) => {
  const { destino, desde } = req.query;
  const filtro = { fechaSalida: { $gte: desde ? new Date(desde) : new Date() } };
  if (destino) filtro.destino = new RegExp(destino, 'i');
  const viajes = (await Viaje.find(filtro).sort({ fechaSalida: 1 })).filter(viajeSeVende);
  const reservados = await viajesSinCabinas(viajes);
  res.json(viajes.map((v) => conTarifas(v, reservados)));
};

export const obtenerViaje = async (req, res) => {
  const viaje = await Viaje.findById(req.params.id);
  if (!viaje) return res.status(404).json({ msg: 'Viaje no encontrado' });
  res.json(conTarifas(viaje, await viajesSinCabinas([viaje])));
};

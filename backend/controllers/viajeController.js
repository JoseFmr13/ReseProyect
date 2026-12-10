import Viaje from '../models/Viaje.js';
import { tarifas } from '../config/tarifas.js';

// El viaje viaja con las reglas de la reservacion (maximo de pasajeros) para que la pantalla use las mismas que el servidor
const conTarifas = (viaje) => ({
  ...viaje.toObject(),
  tarifas: { maxPasajeros: tarifas.maxPasajeros },
});

export const listarViajes = async (req, res) => {
  const { destino, desde } = req.query;
  const filtro = { fechaSalida: { $gte: desde ? new Date(desde) : new Date() } };
  if (destino) filtro.destino = new RegExp(destino, 'i');
  const viajes = await Viaje.find(filtro).sort({ fechaSalida: 1 });
  res.json(viajes.map(conTarifas));
};

export const obtenerViaje = async (req, res) => {
  const viaje = await Viaje.findById(req.params.id);
  if (!viaje) return res.status(404).json({ msg: 'Viaje no encontrado' });
  res.json(conTarifas(viaje));
};

import mongoose from 'mongoose';
import Cliente from '../models/Cliente.js';
import Reservacion from '../models/Reservacion.js';

const ESTADO_CONFIRMADA = 'confirmada';
const ESTADO_CHECKIN = 'check_in';

export const registrarCheckin = async (req, res) => {
  const { ID_cliente, id_cabina } = req.body || {};
  if (!ID_cliente || !id_cabina) {
    return res.status(400).json({ msg: 'Faltan ID_cliente e id_cabina' });
  }

  // Acepta el idCliente legible (CLI-12345) o el _id de Mongo
  const condiciones = [{ idCliente: String(ID_cliente) }];
  if (mongoose.isValidObjectId(ID_cliente)) condiciones.push({ _id: ID_cliente });
  const cliente = await Cliente.findOne({ $or: condiciones });
  if (!cliente) {
    return res.status(404).json({ msg: 'No existe una reservación confirmada para ese cliente y esa cabina' });
  }

  const cabina = String(id_cabina);
  const candidatas = await Reservacion.find({
    cliente: cliente._id,
    $or: [{ idCabina: { $in: [cabina, null] } }, { 'cabinas.idCabina': cabina }],
  }).sort({ createdAt: -1 });

  const activa = candidatas.find((r) => r.estado === ESTADO_CONFIRMADA);

  if (!activa) {
    if (candidatas.length > 0) {
      return res.status(409).json({ msg: 'La reservación ya tiene check-in o está cancelada' });
    }
    return res.status(404).json({ msg: 'No existe una reservación confirmada para ese cliente y esa cabina' });
  }

  // Actualización atómica: evita registrar dos veces si llegan dos llamadas juntas
  const actualizada = await Reservacion.findOneAndUpdate(
    { _id: activa._id, estado: ESTADO_CONFIRMADA },
    { $set: { estado: ESTADO_CHECKIN, idCabina: activa.idCabina || cabina, 'checkIn.fecha': new Date() } },
    { returnDocument: 'after' }
  );
  if (!actualizada) {
    return res.status(409).json({ msg: 'La reservación ya tiene check-in o está cancelada' });
  }

  res.json({
    status: 'registrado',
    Folio_reservacion: actualizada.folio,
    Estatus: 'CHECK_IN',
  });
};

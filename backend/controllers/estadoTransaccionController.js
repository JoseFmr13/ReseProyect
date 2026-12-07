import Reservacion from '../models/Reservacion.js';
import { aplicarResultadoPago, interpretarEstado } from '../services/pagoService.js';

// API-5-2 (interfaz 2 EDO_TRANS): el banco avisa si el pago fue confirmado o rechazado
export const recibirEstadoTransaccion = async (req, res) => {
  const { noTr, edoTr, Monto, referencia, Fecha, folio_comprobante: folioComprobante, motivo_rechazo: motivoRechazo } = req.body || {};
  if (!edoTr || (!noTr && !referencia)) {
    return res.status(400).json({ msg: 'Faltan noTr (o referencia) y edoTr' });
  }

  const condiciones = [];
  if (noTr) condiciones.push({ 'pago.noTr': String(noTr) }, { folio: String(noTr) });
  if (referencia) condiciones.push({ folio: String(referencia) });
  const reservacion = await Reservacion.findOne({ $or: condiciones });
  if (!reservacion) return res.status(404).json({ msg: 'No existe una reservación para esa transacción' });

  const resultado = interpretarEstado(edoTr);
  if (resultado === 'desconocido') return res.status(400).json({ msg: `Estado de transacción no reconocido: ${edoTr}` });

  if (resultado === 'confirmado' && Monto !== undefined && Math.abs(Number(Monto) - reservacion.importe) > 0.01) {
    return res.status(409).json({ msg: 'El monto de la transacción no coincide con el importe de la reservación' });
  }

  const motivo = motivoRechazo && typeof motivoRechazo === 'object'
    ? motivoRechazo.descripcion || motivoRechazo.codigo
    : motivoRechazo;
  await aplicarResultadoPago(reservacion._id, resultado, { noTr, fecha: Fecha, folioComprobante, monto: Monto, motivo });
  const actual = await Reservacion.findById(reservacion._id);
  res.json({ status: 'recibido', Folio_reservacion: actual.folio, Estatus: actual.estado });
};

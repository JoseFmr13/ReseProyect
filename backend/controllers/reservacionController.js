import Reservacion from '../models/Reservacion.js';
import Viaje from '../models/Viaje.js';
import Cliente from '../models/Cliente.js';
import mongoose from 'mongoose';
import { enviarPagoAlBanco, enviarReembolsoAlBanco } from '../services/bancoService.js';
import { aplicarResultadoPago, interpretarEstado } from '../services/pagoService.js';
import { obtenerCatalogo, validarEventoElegido, sincronizarEvento } from '../services/eventosService.js';
import { viajeSeVende, reglasViaje } from '../config/viajes.js';
import { enSegundoPlano } from '../services/segundoPlano.js';
import { obtenerCatalogoTours, validarToursElegidos, importeTours, sincronizarTours } from '../services/toursService.js';
import { obtenerCatalogoCabinas, validarCabinaElegida, apartarCabinas, liberarApartados } from '../services/cabinasService.js';
import { validarAcompanantes } from '../utils/acompanantes.js';
import { idsCabinasOcupadas, viajesSinCabinas } from './cabinaController.js';
import { tarifas } from '../config/tarifas.js';
import { armarFiltroReservaciones, regexSeguro, rangoFechas } from '../utils/filtros.js';

const populateOpts = [
  { path: 'cliente', select: 'nombreCompleto identificacion email telefono' },
  { path: 'viaje', select: 'destino fechaSalida duracionDias' },
];

export const crearReservacion = async (req, res) => {
  const { clienteId, viajeId, tipoCamarote, pago } = req.body;
  const numeroPasajeros = Number(req.body.numeroPasajeros);

  const cliente = await Cliente.findById(clienteId);
  if (!cliente) return res.status(404).json({ msg: 'Cliente no encontrado' });

  const viaje = await Viaje.findById(viajeId);
  if (!viaje) return res.status(404).json({ msg: 'Viaje no encontrado' });

  // Solo se venden los viajes de las reglas (Pacifico Mexicano, salida en sabado) y mientras queden cabinas libres
  if (!viajeSeVende(viaje)) {
    return res.status(400).json({ msg: `Solo se venden viajes a ${reglasViaje.destino} con salida en sábado` });
  }
  if ((await viajesSinCabinas([viaje])).has(String(viaje._id))) {
    return res.status(409).json({ msg: 'Esa fecha ya está reservada: no quedan cabinas libres. Elige otro sábado.' });
  }

  const camarote = viaje.camarotes.find((c) => c.tipo === tipoCamarote);
  if (!camarote) return res.status(400).json({ msg: 'Tipo de camarote inválido' });
  // La capacidad se valida mas abajo contra las cabinas elegidas (o contra el camarote si no se eligio ninguna)
  if (!Number.isInteger(numeroPasajeros) || numeroPasajeros < 1 || numeroPasajeros > tarifas.maxPasajeros) {
    return res.status(400).json({ msg: `El número de pasajeros debe ser un entero entre 1 y ${tarifas.maxPasajeros}` });
  }

  // Datos de los demás pasajeros (el titular es el cliente): Check In recibe a todos
  const resultadoAcompanantes = validarAcompanantes(req.body.acompanantes, numeroPasajeros);
  if (resultadoAcompanantes.error) return res.status(400).json({ msg: resultadoAcompanantes.error });

  // Datos de la tarjeta: se usan solo para enviarlos al banco, nunca se guardan completos
  const numero = String(pago?.numeroTarjeta || '').replace(/\s/g, '');
  const cvv = String(pago?.cvv || '').trim();
  const vencimiento = String(pago?.vencimiento || '').trim();
  const titular = String(pago?.nomCompleto || cliente.nombreCompleto).trim();
  if (!/^\d{13,19}$/.test(numero)) return res.status(400).json({ msg: 'Número de tarjeta inválido' });
  if (!/^\d{3,4}$/.test(cvv)) return res.status(400).json({ msg: 'CVV inválido' });
  const mv = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(vencimiento);
  if (!mv) return res.status(400).json({ msg: 'Fecha de vencimiento inválida (usa MM/AA)' });
  if (new Date(2000 + Number(mv[2]), Number(mv[1]), 0, 23, 59, 59) < new Date()) {
    return res.status(400).json({ msg: 'La tarjeta está vencida' });
  }
  if (!titular) return res.status(400).json({ msg: 'Falta el nombre del titular de la tarjeta' });

  // Evento opcional: se valida contra el catálogo de Eventos (el precio sale del catálogo, no del navegador)
  let eventoElegido = null;
  if (req.body.evento?.idEvento) {
    let catalogo;
    try {
      catalogo = await obtenerCatalogo();
    } catch (err) {
      return res.status(502).json({ msg: `No se pudo consultar el catálogo de Eventos: ${err.message}` });
    }
    const resultadoEvento = validarEventoElegido(catalogo, req.body.evento, numeroPasajeros);
    if (resultadoEvento.error) return res.status(400).json({ msg: resultadoEvento.error });
    eventoElegido = resultadoEvento.evento;
  }

  // Tours opcionales (uno o varios): se validan contra el catálogo de Tours
  let toursElegidos = [];
  if (Array.isArray(req.body.tours) && req.body.tours.length > 0) {
    let catalogoTours;
    try {
      catalogoTours = await obtenerCatalogoTours();
    } catch (err) {
      return res.status(502).json({ msg: `No se pudo consultar el catálogo de Tours: ${err.message}` });
    }
    const resultadoTours = validarToursElegidos(catalogoTours, req.body.tours, numeroPasajeros);
    if (resultadoTours.error) return res.status(400).json({ msg: resultadoTours.error });
    toursElegidos = resultadoTours.tours;
  }

  // Cabinas (una o varias): se validan contra el catálogo de Cabinas y que no estén ocupadas en este viaje
  const idsPedidos = Array.isArray(req.body.idsCabinas)
    ? req.body.idsCabinas
    : (req.body.idCabina ? [req.body.idCabina] : []);
  const idsCabinas = [...new Set(idsPedidos.map(String).filter(Boolean))];
  if (idsCabinas.length > numeroPasajeros) {
    return res.status(400).json({ msg: 'No puedes elegir más cabinas que pasajeros' });
  }

  let cabinasElegidas = [];
  if (idsCabinas.length > 0) {
    let catalogoCabinas;
    try {
      catalogoCabinas = await obtenerCatalogoCabinas();
    } catch (err) {
      return res.status(502).json({ msg: `No se pudo consultar el catálogo de Cabinas: ${err.message}` });
    }
    const ocupadas = await idsCabinasOcupadas(viajeId);
    for (const idCabina of idsCabinas) {
      // Se valida que exista y se pueda reservar; la capacidad se revisa en conjunto abajo
      const resultadoCabina = validarCabinaElegida(catalogoCabinas, idCabina, 1);
      if (resultadoCabina.error) return res.status(400).json({ msg: resultadoCabina.error });
      if (ocupadas.includes(resultadoCabina.cabina.idCabina)) {
        return res.status(409).json({ msg: `La cabina ${resultadoCabina.cabina.numeroCabina} ya está reservada para este viaje` });
      }
      cabinasElegidas.push(resultadoCabina.cabina);
    }
  }

  // Capacidad: la suma de las cabinas elegidas o, si no se eligió ninguna, la del camarote
  const capacidadTotal = cabinasElegidas.length > 0
    ? cabinasElegidas.reduce((suma, c) => suma + c.capacidad, 0)
    : camarote.capacidadPersonas;
  if (numeroPasajeros > capacidadTotal) {
    return res.status(400).json({
      msg: `Las cabinas elegidas tienen lugar para ${capacidadTotal} persona(s); agrega otra cabina para los ${numeroPasajeros} pasajeros`,
    });
  }

  // Mismo precio por persona, sin cargo extra
  const importe = camarote.precioPorPersona * numeroPasajeros
    + (eventoElegido ? eventoElegido.precio * eventoElegido.numPersonas : 0)
    + importeTours(toursElegidos);

  const folio = `RES-${Date.now().toString(36).toUpperCase()}`;

  // Aparta en Cabinas cada cabina elegida para los días del viaje. Si Cabinas dice que alguna no está
  // disponible (o no responde), la reservación no se crea y se liberan las que ya se habían apartado.
  let apartados = [];
  if (cabinasElegidas.length > 0) {
    const resultadoApartado = await apartarCabinas({ cabinas: cabinasElegidas, viaje, folio });
    if (resultadoApartado.error) return res.status(resultadoApartado.status).json({ msg: resultadoApartado.error });
    apartados = resultadoApartado.apartados;
  }

  // Reserva el camarote de forma atómica (evita sobreventa) mientras el banco responde
  const upd = await Viaje.updateOne(
    { _id: viajeId, camarotes: { $elemMatch: { tipo: tipoCamarote, disponibles: { $gte: 1 } } } },
    { $inc: { 'camarotes.$.disponibles': -1 } }
  );
  if (upd.modifiedCount === 0) {
    await liberarApartados(apartados);
    return res.status(409).json({ msg: 'Ya no hay camarotes disponibles de ese tipo' });
  }

  let reservacion;
  try {
    reservacion = await Reservacion.create({
      folio,
      cliente: clienteId,
      viaje: viajeId,
      tipoCamarote,
      idCabina: cabinasElegidas[0]?.idCabina ?? null,
      numeroCabina: cabinasElegidas[0]?.numeroCabina ?? null,
      cabinas: cabinasElegidas.map((c) => ({ idCabina: c.idCabina, numeroCabina: c.numeroCabina, capacidad: c.capacidad })),
      apartadosCabinas: apartados,
      numeroPasajeros,
      acompanantes: resultadoAcompanantes.acompanantes,
      importe,
      evento: eventoElegido ?? undefined,
      tours: toursElegidos,
      estado: 'pendiente_pago',
      pago: {
        metodo: pago.metodo || 'tarjeta',
        ultimos4: numero.slice(-4),     // nunca guardamos la tarjeta completa
        titular,                        // nombre del titular de la cuenta, para el ticket
        estado: 'pendiente',
        referencia: `PAY-${Date.now()}`,
      },
      creadaPor: req.usuario.id,
    });
  } catch (err) {
    // No se pudo guardar: se devuelve el camarote y se liberan los apartados de Cabinas
    await Viaje.updateOne({ _id: viajeId, 'camarotes.tipo': tipoCamarote }, { $inc: { 'camarotes.$.disponibles': 1 } });
    await liberarApartados(apartados);
    throw err;
  }

  // 1) Cobro con el banco
  let respuesta;
  try {
    respuesta = await enviarPagoAlBanco({
      numTarjeta: numero,
      nomCompleto: titular,
      vencimiento,
      CVV: cvv,
      Monto: importe,
      referencia: reservacion.folio,
    });
  } catch (err) {
    await aplicarResultadoPago(reservacion._id, 'rechazado', { motivo: err.message });
    return res.status(502).json({ msg: `No se pudo completar el pago con el banco: ${err.message}` });
  }

  if (respuesta.noTr) {
    await Reservacion.updateOne({ _id: reservacion._id }, { $set: { 'pago.noTr': String(respuesta.noTr) } });
  }

  // 2) Si el banco ya respondió en la misma llamada, se aplica de inmediato.
  //    Si no, la reservación queda en 'pendiente_pago' hasta que el banco llame a
  //    POST /api/reservaciones/estado-transaccion (API-5-2).
  const resultado = interpretarEstado(respuesta.edoTr);

  if (resultado === 'rechazado') {
    await aplicarResultadoPago(reservacion._id, 'rechazado', respuesta);
    const msg = respuesta.motivo ? `Pago rechazado por el banco: ${respuesta.motivo}` : 'Pago rechazado por el banco';
    return res.status(402).json({ msg, pago: { estado: 'rechazado' }, importe });
  }

  if (resultado === 'confirmado') {
    // Solo aquí se contacta a Check In (lo hace aplicarResultadoPago)
    await aplicarResultadoPago(reservacion._id, 'confirmado', respuesta);
    const final = await Reservacion.findById(reservacion._id).populate(populateOpts);
    return res.status(201).json(final);
  }

  const pendiente = await Reservacion.findById(reservacion._id).populate(populateOpts);
  res.status(202).json(pendiente);
};

// Filtros (todos opcionales, se pueden combinar):
//   q                         folio, nombre o identificacion del cliente
//   estado                    pendiente_pago | confirmada | check_in | cancelada | pago_rechazado
//   pago                      pendiente | aprobado | rechazado | reembolsado
//   solicitud                 pendiente | aprobada | rechazada | ninguna
//   incluye                   tours | evento | sin
//   salidaDesde, salidaHasta  fecha de salida del viaje (ISO)
//   creadaDesde, creadaHasta  fecha en que se hizo la reservacion (ISO)
//   orden                     recientes | antiguas | importe_desc | importe_asc
// Devuelve hasta 300 reservaciones.
export const listarReservaciones = async (req, res) => {
  const { q, salidaDesde, salidaHasta } = req.query;
  const ids = {};

  if (q && String(q).trim()) {
    const re = regexSeguro(q);
    const clientes = await Cliente.find({ $or: [{ nombreCompleto: re }, { identificacion: re }] }).select('_id').limit(500);
    ids.clientes = clientes.map((c) => c._id);
  }
  const salida = rangoFechas(salidaDesde, salidaHasta);
  if (salida) {
    const viajes = await Viaje.find({ fechaSalida: salida }).select('_id');
    ids.viajes = viajes.map((v) => v._id);
  }

  const { filtro, orden } = armarFiltroReservaciones(req.query, ids);
  res.json(await Reservacion.find(filtro).populate(populateOpts).sort(orden).limit(300));
};

export const obtenerReservacion = async (req, res) => {
  const r = await Reservacion.findById(req.params.id).populate(populateOpts);
  if (!r) return res.status(404).json({ msg: 'Reservación no encontrada' });
  res.json(r);
};

export const modificarReservacion = async (req, res) => {
  const r = await Reservacion.findById(req.params.id);
  if (!r) return res.status(404).json({ msg: 'Reservación no encontrada' });
  if (r.estado === 'cancelada') return res.status(400).json({ msg: 'No se puede modificar una reservación cancelada' });

  if (req.body.notas !== undefined) r.notas = req.body.notas;

  if (req.body.numeroPasajeros) {
    const viaje = await Viaje.findById(r.viaje);
    const cam = viaje.camarotes.find((c) => c.tipo === r.tipoCamarote);
    const nuevoTotal = Number(req.body.numeroPasajeros);
    if (!Number.isInteger(nuevoTotal) || nuevoTotal < 1 || nuevoTotal > tarifas.maxPasajeros) {
      return res.status(400).json({ msg: `El número de pasajeros debe ser un entero entre 1 y ${tarifas.maxPasajeros}` });
    }
    const evento = r.evento?.idEvento ? r.evento : null;
    if (evento && nuevoTotal < evento.numPersonas) {
      return res.status(400).json({ msg: `Hay ${evento.numPersonas} personas asistiendo al evento; no puedes bajar de ese número` });
    }
    const mayorEnTours = Math.max(0, ...(r.tours || []).map((t) => t.numPersonas));
    if (nuevoTotal < mayorEnTours) {
      return res.status(400).json({ msg: `Hay ${mayorEnTours} personas en un tour; no puedes bajar de ese número` });
    }
    // Capacidad: la suma de las cabinas de la reservación o, si no tiene, la del camarote
    const capacidadTotal = (r.cabinas || []).length > 0
      ? r.cabinas.reduce((suma, c) => suma + (c.capacidad || 0), 0)
      : cam.capacidadPersonas;
    if (nuevoTotal > capacidadTotal) {
      return res.status(400).json({ msg: `Las cabinas de la reservación tienen lugar para ${capacidadTotal} persona(s)` });
    }
    r.numeroPasajeros = nuevoTotal;
    // Si baja el número de pasajeros y no se mandó la lista nueva, se quitan los últimos acompañantes
    if (req.body.acompanantes === undefined && (r.acompanantes || []).length > nuevoTotal - 1) {
      r.acompanantes = r.acompanantes.slice(0, nuevoTotal - 1);
    }
    // El importe es el precio por persona, más el evento y los tours si la reservación los tiene
    r.importe = cam.precioPorPersona * nuevoTotal
      + (evento ? evento.precio * evento.numPersonas : 0)
      + importeTours(r.tours || []);
  }

  // Lista de pasajeros adicionales (se valida contra el número de pasajeros que queda)
  if (req.body.acompanantes !== undefined) {
    const resultado = validarAcompanantes(req.body.acompanantes, r.numeroPasajeros);
    if (resultado.error) return res.status(400).json({ msg: resultado.error });
    r.acompanantes = resultado.acompanantes;
  }

  await r.save();
  res.json(await r.populate(populateOpts));
};

// Empleado o admin: pide cancelación o reembolso
export const solicitarCancelacion = async (req, res) => {
  const { tipo, motivo } = req.body; // tipo: 'cancelacion' | 'reembolso'
  const r = await Reservacion.findById(req.params.id);
  if (!r) return res.status(404).json({ msg: 'Reservación no encontrada' });
  if (r.estado === 'cancelada') return res.status(400).json({ msg: 'La reservación ya está cancelada' });
  if (r.solicitud?.estado === 'pendiente') return res.status(409).json({ msg: 'Ya hay una solicitud pendiente' });

  r.solicitud = { tipo, motivo, estado: 'pendiente' };
  await r.save();
  res.json(await r.populate(populateOpts));
};

// Solo admin: aprueba o rechaza
export const resolverSolicitud = async (req, res) => {
  const { decision } = req.body; // 'aprobada' | 'rechazada'
  if (!['aprobada', 'rechazada'].includes(decision)) {
    return res.status(400).json({ msg: 'La decisión debe ser aprobada o rechazada' });
  }

  // Toma la solicitud de forma atómica: si el administrador pulsa dos veces, la segunda llamada
  // ya no la encuentra pendiente y no se manda un segundo reembolso al banco.
  const r = await Reservacion.findOneAndUpdate(
    { _id: req.params.id, 'solicitud.estado': 'pendiente' },
    { $set: { 'solicitud.estado': decision } },
    { returnDocument: 'after' }
  );
  if (!r) return res.status(400).json({ msg: 'No hay solicitud pendiente' });

  if (decision === 'rechazada') return res.json(await r.populate(populateOpts));

  // Un reembolso aprobado se devuelve por el banco ANTES de cancelar: si el banco no lo
  // confirma, la solicitud vuelve a quedar pendiente y la reservación no cambia.
  const devolverPorBanco = r.solicitud.tipo === 'reembolso' && r.pago.estado === 'aprobado';
  let reembolso = null;
  if (devolverPorBanco) {
    const volverAPendiente = () =>
      Reservacion.updateOne({ _id: r._id }, { $set: { 'solicitud.estado': 'pendiente' } });
    try {
      reembolso = await enviarReembolsoAlBanco({ Monto: r.importe });
    } catch (err) {
      await volverAPendiente();
      return res.status(502).json({ msg: `No se pudo completar el reembolso con el banco: ${err.message}` });
    }
    if (interpretarEstado(reembolso.edoTr) !== 'confirmado') {
      await volverAPendiente();
      const motivo = reembolso.motivo ? `: ${reembolso.motivo}` : '';
      return res.status(402).json({
        msg: `El banco no confirmó el reembolso (estado: ${reembolso.edoTr ?? 'sin estado'})${motivo}`,
      });
    }
  }

  r.estado = 'cancelada';
  if (r.solicitud.tipo === 'reembolso') r.pago.estado = 'reembolsado';
  if (reembolso) {
    const f = reembolso.fecha ? new Date(reembolso.fecha) : new Date();
    r.pago.reembolso = {
      noTr: reembolso.noTr ? String(reembolso.noTr) : undefined,
      folioComprobante: reembolso.folioComprobante ? String(reembolso.folioComprobante) : undefined,
      fecha: Number.isNaN(f.getTime()) ? new Date() : f,
      monto: reembolso.monto != null && !Number.isNaN(Number(reembolso.monto)) ? Number(reembolso.monto) : r.importe,
    };
  }
  // libera el camarote
  await Viaje.updateOne(
    { _id: r.viaje, 'camarotes.tipo': r.tipoCamarote },
    { $inc: { 'camarotes.$.disponibles': 1 } }
  );
  await r.save();
  await enSegundoPlano(
    // Tours recupera los lugares de los tours de esta reservacion
    sincronizarTours(r._id, 'cancelar').catch((e) => console.warn('Tours:', e.message)),
    // Eventos recibe la lista de pasajeros del evento sin esta reservacion
    r.evento?.idEvento ? sincronizarEvento(r.evento.idEvento).catch((e) => console.warn('Eventos:', e.message)) : null
  );
  res.json(await r.populate(populateOpts));
};


export const resumen = async (req, res) => {
  const esAdmin = req.usuario.rol === 'admin';
  // El empleado solo ve lo que él creó; el admin ve todo
  const base = esAdmin ? {} : { creadaPor: new mongoose.Types.ObjectId(req.usuario.id) };

  const [confirmadas, canceladas, solicitudesPendientes, ingresos, recientes, pendientes, proximosViajes] =
    await Promise.all([
      Reservacion.countDocuments({ ...base, estado: { $in: ['confirmada', 'check_in'] } }),
      Reservacion.countDocuments({ ...base, estado: 'cancelada' }),
      Reservacion.countDocuments({ ...base, 'solicitud.estado': 'pendiente' }),
      Reservacion.aggregate([
        { $match: { ...base, estado: { $in: ['confirmada', 'check_in'] } } },
        { $group: { _id: null, total: { $sum: '$importe' } } },
      ]),
      Reservacion.find(base).populate(populateOpts).sort({ createdAt: -1 }).limit(6),
      Reservacion.find({ ...base, 'solicitud.estado': 'pendiente' })
        .populate(populateOpts).sort({ updatedAt: -1 }).limit(5),
      Viaje.find({ fechaSalida: { $gte: new Date() } }).sort({ fechaSalida: 1 }).limit(4),
    ]);

  res.json({
    confirmadas,
    canceladas,
    solicitudesPendientes,
    ingresos: ingresos[0]?.total || 0,
    recientes,
    pendientes,
    proximosViajes,
  });
};
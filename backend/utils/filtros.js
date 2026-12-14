// Utilidades para armar los filtros de las listas (reservaciones y tickets de atencion al cliente).

// Texto que escribe el usuario -> expresion regular segura (sin interpretar caracteres especiales)
export const regexSeguro = (texto) =>
  new RegExp(String(texto).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

const aFecha = (valor) => {
  if (!valor) return null;
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? null : d;
};

// Rango { $gte, $lte } a partir de dos fechas (ISO); null si no se indico ninguna valida
export const rangoFechas = (desde, hasta) => {
  const rango = {};
  const d = aFecha(desde);
  const h = aFecha(hasta);
  if (d) rango.$gte = d;
  if (h) rango.$lte = h;
  return Object.keys(rango).length ? rango : null;
};

const ORDEN_RESERVACIONES = {
  recientes: { createdAt: -1 },
  antiguas: { createdAt: 1 },
  importe_desc: { importe: -1, createdAt: -1 },
  importe_asc: { importe: 1, createdAt: -1 },
};

// Filtro de Mongo para la lista de reservaciones.
//   query: parametros de la URL (q, estado, pago, solicitud, incluye, orden, salidaDesde, salidaHasta,
//          creadaDesde, creadaHasta)
//   ids:   { clientes: ids de clientes que coinciden con q, viajes: ids de viajes con salida en el rango }
//          (null si ese filtro no se uso)
export const armarFiltroReservaciones = (query, ids = {}) => {
  const { q, estado, pago, solicitud, incluye, orden, creadaDesde, creadaHasta } = query;
  const filtro = {};

  if (q && String(q).trim()) {
    filtro.$or = [{ folio: regexSeguro(q) }, { cliente: { $in: ids.clientes || [] } }];
  }
  if (estado) filtro.estado = String(estado);
  if (pago) filtro['pago.estado'] = String(pago);
  if (solicitud === 'ninguna') filtro['solicitud.estado'] = null;
  else if (solicitud) filtro['solicitud.estado'] = String(solicitud);

  const creada = rangoFechas(creadaDesde, creadaHasta);
  if (creada) filtro.createdAt = creada;
  if (ids.viajes) filtro.viaje = { $in: ids.viajes };

  if (incluye === 'tours') filtro['tours.0'] = { $exists: true };
  else if (incluye === 'evento') filtro['evento.idEvento'] = { $exists: true, $nin: [null, ''] };
  else if (incluye === 'sin') {
    filtro['tours.0'] = { $exists: false };
    filtro['evento.idEvento'] = { $in: [null, ''] };
  }

  return { filtro, orden: ORDEN_RESERVACIONES[orden] || ORDEN_RESERVACIONES.recientes };
};

// Filtro de Mongo para la lista de tickets de atencion al cliente.
//   query: q, estado, desde, hasta, devolucion (si|no), compensacion (si|no), envio (pendiente|enviado), orden
//   ids:   { clientes: ids de clientes que coinciden con q }
export const armarFiltroTickets = (query, ids = {}) => {
  const { q, estado, desde, hasta, devolucion, compensacion, envio, orden } = query;
  const filtro = {};

  if (q && String(q).trim()) {
    const re = regexSeguro(q);
    filtro.$or = [
      { noTicketSeguimiento: re },
      { idCliente: re },
      { nombreArea: re },
      { descripcionSituacion: re },
      { cliente: { $in: ids.clientes || [] } },
    ];
  }
  if (estado) filtro.estado = String(estado).toUpperCase();

  const recibido = rangoFechas(desde, hasta);
  if (recibido) filtro.createdAt = recibido;

  if (devolucion === 'si') filtro.folioReservacion = { $nin: [null, ''] };
  else if (devolucion === 'no') filtro.folioReservacion = { $in: [null, ''] };

  if (compensacion === 'si') filtro.compensacion = true;
  else if (compensacion === 'no') filtro.compensacion = { $ne: true };

  // Tickets atendidos que ya se mandaron a Quejas o que siguen pendientes de mandar
  if (envio === 'enviado') filtro['envioQuejas.enviado'] = true;
  else if (envio === 'pendiente') {
    filtro.estado = 'ATENDIDO';
    filtro['envioQuejas.enviado'] = { $ne: true };
  }

  return { filtro, orden: orden === 'antiguas' ? { createdAt: 1 } : { createdAt: -1 } };
};

import { cabinas } from '../config/cabinas.js';
import Reservacion from '../models/Reservacion.js';

// Conexion con el equipo de Cabinas: consulta de su catalogo y validacion de la cabina elegida.
// Campos que publican: idCabina, numeroCabina, categoriaTipo, capacidad, enlazableReserva,
// ocupacion (LIBRE / ocupada), condicion (LISTA...), puedeCheckin y fechaActualizacion.

const causaDeRed = (err) => err.cause?.code || err.cause?.message || err.name;

// "enlazableReserva" indica si la cabina se puede reservar. Acepta true/false, 1/0 o texto.
const aBooleano = (v) => {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v === 1;
  return ['true', '1', 'si', 'sí', 's', 'yes', 'habilitada', 'habilitado', 'disponible', 'activa', 'activo']
    .includes(String(v ?? '').trim().toLowerCase());
};

// Pasa los nombres de Cabinas a los que usa este sistema.
// Una cabina se puede reservar si Cabinas la marca como enlazable a reservas y no esta ocupada.
export const normalizar = (c) => {
  const marcadaReservable = aBooleano(c.enlazableReserva ?? c.enlableReserva ?? c.enableReserva ?? c.enabledReserva);
  const ocupacion = String(c.ocupacion ?? '').trim().toUpperCase();
  return {
    idCabina: String(c.idCabina ?? c.id_cabina ?? c.IdCabina ?? ''),
    numeroCabina: String(c.numeroCabina ?? c.numero_cabina ?? ''),
    categoriaTipo: String(c.categoriaTipo ?? c.categoria_tipo ?? ''),
    capacidad: Number(c.capacidad ?? 0),
    ocupacion,
    condicion: String(c.condicion ?? '').trim().toUpperCase(),
    reservable: marcadaReservable && (ocupacion === '' || ocupacion === 'LIBRE'),
    // Dias (AAAA-MM-DD) en que Cabinas tiene la cabina ocupada o bloqueada
    fechasNoDisponibles: Array.isArray(c.fechasNoDisponibles)
      ? c.fechasNoDisponibles.map((f) => String(f).slice(0, 10))
      : [],
    fechaActualizacion: c.fechaActualizacion ?? null,
  };
};

// La respuesta puede ser una lista, un objeto con una lista adentro o un solo objeto
const extraerLista = (data) => {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    const interna = Object.values(data).find(Array.isArray);
    return interna || [data];
  }
  return [];
};

// Con fecha (AAAA-MM-DD) se le pide a Cabinas solo las habilitadas para reservas y libres ese dia
export const obtenerCatalogoCabinas = async (fecha) => {
  if (!cabinas.catalogoUrl) throw new Error('la dirección del catálogo de cabinas todavía no está configurada');
  let url = cabinas.catalogoUrl;
  if (fecha) {
    const u = new URL(url);
    u.searchParams.set('enlazableReserva', 'true');
    u.searchParams.set('fecha', fecha);
    url = u.toString();
  }
  let resp;
  try {
    resp = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  } catch (err) {
    throw new Error(`no se pudo conectar con ${url} (${causaDeRed(err)})`);
  }
  const data = await resp.json().catch(() => null);
  if (!resp.ok) throw new Error(`el servicio respondió con estado ${resp.status}`);
  return extraerLista(data).map(normalizar).filter((c) => c.idCabina);
};

// Cabinas que se pueden ofrecer: las que Cabinas marca como reservables
export const soloReservables = (lista) => lista.filter((c) => c.reservable);

// true si Cabinas no tiene la cabina bloqueada en ninguno de los dias de [desde, hasta] (AAAA-MM-DD).
// Cabinas solo informa algunos dias hacia adelante; los dias que no informa se toman como libres
// (si estan ocupados, el apartado lo rechaza con 409).
export const libreEnRango = (cabina, desde, hasta) =>
  !(cabina.fechasNoDisponibles || []).some((f) => f >= desde && f <= hasta);

// Valida la cabina que eligio el cliente contra el catalogo. Devuelve { cabina } o { error }.
export const validarCabinaElegida = (catalogo, idCabina, numeroPasajeros) => {
  const cabina = catalogo.find((c) => c.idCabina === String(idCabina));
  if (!cabina) return { error: 'La cabina no existe en el catálogo de Cabinas' };
  if (!cabina.reservable) return { error: 'La cabina ya no está disponible para reservar' };
  if (numeroPasajeros > cabina.capacidad) {
    return { error: `La cabina ${cabina.numeroCabina} admite máximo ${cabina.capacidad} pasajeros` };
  }
  return { cabina };
};

// ---------------------------------------------------------------------------------------------
// Apartados en Cabinas.
//   1) Al crear la reservacion se aparta cada cabina elegida para las fechas del viaje
//      (POST /api/v1/apartados). Si Cabinas dice que no esta disponible (409), la reservacion no se crea.
//   2) Cuando el banco responde, se le dice a Cabinas el resultado del pago
//      (POST /api/v1/apartados/{id}/pago con APROBADO o RECHAZADO). Si no llega en 15 minutos,
//      Cabinas vence el apartado por su cuenta.
// La direccion es cabinas.apartadosUrl; si esta vacia se arma a partir de catalogoUrl (config/cabinas.js).
// ---------------------------------------------------------------------------------------------

const dia = (d) => new Date(d).toISOString().slice(0, 10);

// Dias que ocupa la cabina: del dia de salida al dia de regreso (los mismos que se mandan a Check In)
export const fechasDelViaje = (viaje) => {
  const salida = viaje.fechaSalida ? new Date(viaje.fechaSalida) : new Date();
  const regreso = new Date(salida.getTime() + (viaje.duracionDias || 7) * 86400000);
  return { fechaInicio: dia(salida), fechaFin: dia(regreso) };
};

const urlApartados = () =>
  cabinas.apartadosUrl || String(cabinas.catalogoUrl || '').replace(/\/disponibilidad.*$/, '/apartados');

// Cabinas usa numeros para idCabina (ej. 4); si el id es numerico se manda como numero
const idParaCabinas = (id) => (/^\d+$/.test(String(id)) ? Number(id) : String(id));

const textoDeError = (data) => {
  const v = data?.error ?? data?.msg ?? data?.mensaje ?? data?.message;
  if (!v) return '';
  return typeof v === 'string' ? v : JSON.stringify(v);
};

// El id del apartado puede venir con distintos nombres segun como lo publique Cabinas
export const idDelApartado = (data) => {
  const v = data?.id ?? data?.idApartado ?? data?.apartadoId ?? data?.apartado?.id ?? data?._id;
  return v === undefined || v === null || v === '' ? null : String(v);
};

// POST con JSON. Devuelve { status, data }; solo lanza si no hay conexion o se agota el tiempo.
const postACabinas = async (url, cuerpo) => {
  if (!url) throw new Error('la dirección de Cabinas todavía no está configurada');
  let resp;
  try {
    resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    throw new Error(`no se pudo conectar con Cabinas (${causaDeRed(err)})`);
  }
  const data = await resp.json().catch(() => null);
  return { status: resp.status, data };
};

// Dice a Cabinas el resultado del pago de un apartado. Lanza si Cabinas no lo acepta.
export const enviarPagoACabinas = async (apartadoId, resultado) => {
  const { status, data } = await postACabinas(
    `${urlApartados()}/${encodeURIComponent(apartadoId)}/pago`,
    { resultado }
  );
  if (status < 200 || status >= 300) {
    const motivo = textoDeError(data);
    throw new Error(`Cabinas respondió con estado ${status}${motivo ? `: ${motivo}` : ''}`);
  }
};

// Libera apartados ya hechos (se avisa RECHAZADO). Nunca lanza: es parte de deshacer algo que fallo.
export const liberarApartados = async (apartados) => {
  await Promise.allSettled(
    apartados.filter((a) => a.apartadoId).map((a) => enviarPagoACabinas(a.apartadoId, 'RECHAZADO'))
  );
};

// Aparta cada cabina elegida para los dias del viaje. Devuelve { apartados } o { error, status }.
// Si una falla, las que ya se apartaron se liberan.
//   status 409: Cabinas dice que la cabina no esta disponible esos dias
//   status 502: Cabinas no respondio o rechazo la solicitud
export const apartarCabinas = async ({ cabinas: lista, viaje, folio }) => {
  const fechas = fechasDelViaje(viaje);
  const hechos = [];
  for (const c of lista) {
    let respuesta;
    try {
      respuesta = await postACabinas(urlApartados(), {
        idCabina: idParaCabinas(c.idCabina),
        ...fechas,
        noReservacion: folio,
      });
    } catch (err) {
      await liberarApartados(hechos);
      return { status: 502, error: `No se pudo apartar la cabina ${c.numeroCabina} en Cabinas: ${err.message}` };
    }
    const { status, data } = respuesta;
    const motivo = textoDeError(data);
    if (status === 409) {
      await liberarApartados(hechos);
      return { status: 409, error: `La cabina ${c.numeroCabina} no está disponible en Cabinas esos días${motivo ? `: ${motivo}` : ''}` };
    }
    const id = status >= 200 && status < 300 ? idDelApartado(data) : null;
    if (!id) {
      await liberarApartados(hechos);
      const detalle = status >= 200 && status < 300 ? 'no devolvió el id del apartado' : `respondió con estado ${status}${motivo ? `: ${motivo}` : ''}`;
      return { status: 502, error: `No se pudo apartar la cabina ${c.numeroCabina}: Cabinas ${detalle}` };
    }
    hechos.push({ idCabina: c.idCabina, numeroCabina: c.numeroCabina, apartadoId: id, resultado: null, error: null });
  }
  return { apartados: hechos };
};

// Avisa a Cabinas el resultado del pago de todos los apartados de la reservacion.
// resultado: 'APROBADO' | 'RECHAZADO'. Lleva la cuenta por apartado: no repite los que ya recibio
// y, si uno falla, se puede repetir y solo reintenta los pendientes.
export const notificarPagoCabinas = async (reservacionId, resultado) => {
  const r = await Reservacion.findById(reservacionId);
  if (!r || !r.apartadosCabinas?.length) return;

  const lista = r.apartadosCabinas.map((a) => ({
    idCabina: a.idCabina, numeroCabina: a.numeroCabina, apartadoId: a.apartadoId, resultado: a.resultado ?? null, error: null,
  }));
  const errores = [];

  for (const a of lista) {
    if (a.resultado === resultado || !a.apartadoId) continue;
    try {
      await enviarPagoACabinas(a.apartadoId, resultado);
      a.resultado = resultado;
    } catch (err) {
      console.warn(`No se pudo avisar el pago (${resultado}) a Cabinas de ${r.folio}, cabina ${a.numeroCabina}:`, err.message);
      a.error = err.message;
      errores.push(`cabina ${a.numeroCabina}: ${err.message}`);
    }
  }

  await Reservacion.updateOne(
    { _id: r._id },
    { $set: {
      apartadosCabinas: lista,
      sincronizacionCabinas: {
        enviado: lista.every((a) => a.resultado === resultado),
        fecha: new Date(),
        error: errores.length ? errores.join('; ') : null,
      },
    } }
  );
};

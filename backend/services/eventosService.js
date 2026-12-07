import { eventos } from '../config/eventos.js';

// Conexion con Eventos (Equipo 2): consulta del catalogo (interfaz 9) y envio de la lista
// de pasajeros de un evento (interfaz 3 RSV_VENDIDAS_EV).

const causaDeRed = (err) => err.cause?.code || err.cause?.message || err.name;

const textoDeError = (data) => {
  const v = data?.msg ?? data?.mensaje ?? data?.message ?? data?.error;
  if (!v) return '';
  return typeof v === 'string' ? v : JSON.stringify(v);
};

// Pasa los nombres de Eventos (Id_evento, hora_inicio...) a los nombres que usa este sistema
export const normalizar = (e, tipoPorDefecto = 'Evento') => ({
  idEvento: String(e.Id_evento ?? e.Id_tour ?? e.id_evento ?? e.id_tour ?? e.id ?? ''),
  tipo: e.tipo ?? tipoPorDefecto,
  nombre: e.nombre ?? '',
  descripcion: e.descripcion ?? '',
  fecha: e.fecha ?? null,
  horaInicio: e.hora_inicio ?? null,
  horaFin: e.hora_fin ?? null,
  cupoMaximo: e.cupo_maximo ?? null,
  precio: Number(e.precio ?? 0),
  puntoReunion: e.punto_reunion ?? '',
  estado: String(e.estado ?? '').toUpperCase(),
});

// Eventos que se pueden vender: tipo Evento y estado PROGRAMADO
export const soloVendibles = (lista) =>
  lista.filter((e) => e.idEvento && e.tipo.toLowerCase() === 'evento' && e.estado === 'PROGRAMADO');

// Consulta un catalogo (GET) de Eventos o de Tours; los dos publican los mismos campos
export const obtenerCatalogoDe = async (url, tipoPorDefecto = 'Evento') => {
  if (!url) throw new Error('la dirección del catálogo todavía no está configurada');
  let resp;
  try {
    resp = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    throw new Error(`no se pudo conectar con ${url} (${causaDeRed(err)})`);
  }
  const data = await resp.json().catch(() => null);
  if (!resp.ok) throw new Error(`el servicio respondió con estado ${resp.status}`);

  let lista = [];
  if (Array.isArray(data)) lista = data;
  else if (Array.isArray(data?.eventos)) lista = data.eventos;
  else if (Array.isArray(data?.tours)) lista = data.tours;
  else if (data && typeof data === 'object') lista = [data];
  return lista.map((e) => normalizar(e, tipoPorDefecto)).filter((e) => e.idEvento);
};

export const obtenerCatalogo = () => obtenerCatalogoDe(eventos.catalogoUrl);

// Valida el evento que eligio el cliente contra el catalogo (el precio sale del catalogo,
// no del navegador). Devuelve { evento } o { error }.
export const validarEventoElegido = (catalogo, elegido, numeroPasajeros) => {
  const encontrado = soloVendibles(catalogo).find((e) => e.idEvento === String(elegido.idEvento));
  if (!encontrado) return { error: 'El evento no existe o ya no está disponible en el catálogo de Eventos' };

  const n = Number(elegido.numPersonas);
  if (!Number.isInteger(n) || n < 1 || n > numeroPasajeros) {
    return { error: `Las personas que asisten al evento deben ser entre 1 y ${numeroPasajeros}` };
  }
  const requerimientos = String(elegido.requerimientosEspeciales ?? '').trim();
  if (requerimientos.length > 200) {
    return { error: 'Los requerimientos especiales admiten máximo 200 caracteres' };
  }
  return {
    evento: {
      idEvento: encontrado.idEvento,
      nombre: encontrado.nombre,
      fecha: encontrado.fecha,
      precio: encontrado.precio,
      numPersonas: n,
      requerimientosEspeciales: requerimientos,
    },
  };
};

// Arma el JSON de RSV_VENDIDAS_EV con las reservaciones (con cliente) de un evento
export const armarListaPasajeros = (idEvento, reservaciones, ahora = new Date()) => {
  const pasajeros = reservaciones.map((r) => ({
    id_reservacion: r.folio,
    id_cliente: r.cliente?.idCliente || String(r.cliente?._id ?? ''),
    nombre: r.cliente?.nombreCompleto ?? '',
    cabina: r.idCabina || r.tipoCamarote,
    num_personas: r.evento.numPersonas,
    requerimientos_especiales: r.evento.requerimientosEspeciales || null,
  }));
  return {
    id_evento: String(idEvento),
    fecha_corte: ahora.toISOString().slice(0, 19), // AAAA-MM-DDTHH:MM:SS
    asistentes_esperados: pasajeros.reduce((suma, p) => suma + p.num_personas, 0),
    pasajeros,
  };
};

export const enviarListaAEventos = async (cuerpo) => {
  let resp;
  try {
    resp = await fetch(eventos.pasajerosUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err) {
    throw new Error(`no se pudo conectar con ${eventos.pasajerosUrl} (${causaDeRed(err)})`);
  }
  const data = await resp.json().catch(() => ({}));
  console.log('Respuesta de Eventos:', resp.status, JSON.stringify(data));
  if (!resp.ok) {
    const motivo = textoDeError(data);
    throw new Error(`Eventos respondió con estado ${resp.status}${motivo ? `: ${motivo}` : ''}`);
  }
  return data;
};

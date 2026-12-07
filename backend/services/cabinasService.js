import { cabinas } from '../config/cabinas.js';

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

export const obtenerCatalogoCabinas = async () => {
  const url = cabinas.catalogoUrl;
  if (!url) throw new Error('la dirección del catálogo de cabinas todavía no está configurada');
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
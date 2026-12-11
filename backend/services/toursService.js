import { tours } from '../config/tours.js';
import Reservacion from '../models/Reservacion.js';
import { obtenerCatalogoDe } from './eventosService.js';

// Conexion con Tours (Equipo 8): consulta de su catalogo y armado de la lista de pasajeros que
// ellos consultan. El catalogo de Tours trae los mismos campos que el de Eventos.

// Estados en los que un tour se puede vender. Si Tours usa otra palabra, agregala aqui.
const ESTADOS_VENDIBLES = ['PROGRAMADO', 'ACTIVO'];

const MAX_TOURS_POR_RESERVACION = 10;

// El catalogo usa "idEvento" internamente para el identificador; aqui se expone como idTour
const aTour = ({ idEvento, ...resto }) => ({ idTour: idEvento, ...resto });

export const soloToursVendibles = (lista) =>
  lista.filter((e) => e.idEvento && e.tipo.toLowerCase() !== 'evento' && ESTADOS_VENDIBLES.includes(e.estado));

export const obtenerCatalogoTours = async () => {
  const lista = await obtenerCatalogoDe(tours.catalogoUrl, 'Tour');
  return soloToursVendibles(lista).map(aTour);
};

// Valida los tours que eligio el cliente contra el catalogo (el precio sale del catalogo, no del
// navegador). Devuelve { tours } o { error }.
export const validarToursElegidos = (catalogo, elegidos, numeroPasajeros) => {
  if (!Array.isArray(elegidos)) return { error: 'Los tours deben enviarse como una lista' };
  if (elegidos.length > MAX_TOURS_POR_RESERVACION) {
    return { error: `Máximo ${MAX_TOURS_POR_RESERVACION} tours por reservación` };
  }
  const vistos = new Set();
  const resultado = [];
  for (const e of elegidos) {
    const id = String(e?.idTour ?? '');
    if (vistos.has(id)) return { error: `El tour ${id} está repetido` };
    vistos.add(id);

    const t = catalogo.find((x) => x.idTour === id);
    if (!t) return { error: `El tour ${id} no existe o ya no está disponible en el catálogo de Tours` };

    const n = Number(e.numPersonas);
    if (!Number.isInteger(n) || n < 1 || n > numeroPasajeros) {
      return { error: `Las personas del tour ${t.nombre} deben ser entre 1 y ${numeroPasajeros}` };
    }
    resultado.push({ idTour: t.idTour, nombre: t.nombre, fecha: t.fecha, precio: t.precio, numPersonas: n });
  }
  return { tours: resultado };
};

export const importeTours = (lista) => lista.reduce((suma, t) => suma + t.precio * t.numPersonas, 0);

// Lista que consulta Tours: una fila por reservacion confirmada.
// Con incluirTours (busqueda por cliente) la fila lleva "tours" solo si el cliente ya reservo alguno;
// si no tiene ninguno, la fila va sin ese campo.
export const armarListaPasajerosTour = (reservaciones, incluirTours = false) =>
  reservaciones.map((r) => ({
    id_pasajero: r.cliente?.idCliente || String(r.cliente?._id ?? ''),
    nombre_completo: r.cliente?.nombreCompleto ?? '',
    camarote: r.tipoCamarote,
    correo_contacto: r.cliente?.email ?? '',
    telefono: r.cliente?.telefono ?? '',
    ...(incluirTours && r.tours?.length > 0 && {
      tours: r.tours.map((t) => ({ id_tour: t.idTour, nombre: t.nombre, num_personas: t.numPersonas })),
    }),
  }));

// ---------------------------------------------------------------------------------------------
// Aviso a Tours de los lugares vendidos, para que ellos descuenten su disponibilidad.
//   - Al confirmarse el pago se manda un aviso por cada tour de la reservacion (Accion: RESERVAR).
//   - Si la reservacion se cancela o se reembolsa, se avisa para que devuelvan los lugares (Accion: CANCELAR).
// La direccion es tours.reservacionesUrl; si esta vacia se usa la misma catalogoUrl (config/tours.js).
// Los nombres de los campos del aviso se arman en datosAvisoTour: si Tours pide otros, se cambian ahi.
// ---------------------------------------------------------------------------------------------

const causaDeRed = (err) => err.cause?.code || err.cause?.message || err.name;

export const datosAvisoTour = (r, t, accion) => ({
  Accion: accion, // RESERVAR | CANCELAR
  Id_tour: t.idTour,
  Nombre_tour: t.nombre,
  Fecha: t.fecha ?? null,
  Num_personas: t.numPersonas,
  Folio_reservacion: r.folio,
  Id_cliente: r.cliente?.idCliente || String(r.cliente?._id ?? ''),
  Nombre_completo: r.cliente?.nombreCompleto ?? '',
});

const enviarAvisoATours = async (datos) => {
  const url = tours.reservacionesUrl || tours.catalogoUrl;
  if (!url) throw new Error('la dirección de Tours todavía no está configurada');
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (tours.apiKey) headers.Authorization = `Bearer ${tours.apiKey}`;
  let resp;
  try {
    resp = await fetch(url, { method: 'POST', headers, body: JSON.stringify(datos), signal: AbortSignal.timeout(20000) });
  } catch (err) {
    throw new Error(`no se pudo conectar con Tours (${causaDeRed(err)})`);
  }
  if (!resp.ok) throw new Error(`Tours respondió con estado ${resp.status}`);
};

// accion: 'reservar' | 'cancelar'. Lleva la cuenta por tour para no descontar dos veces ni devolver
// lugares que nunca se descontaron; si un tour falla, se puede repetir y solo reintenta los pendientes.
export const sincronizarTours = async (reservacionId, accion = 'reservar') => {
  const r = await Reservacion.findById(reservacionId).populate('cliente');
  if (!r || !r.tours?.length) return;
  const cancelar = accion === 'cancelar';

  const estados = new Map(
    (r.sincronizacionTours?.tours || []).map((t) => [t.idTour, { idTour: t.idTour, enviado: !!t.enviado, liberado: !!t.liberado }])
  );
  const errores = [];

  for (const t of r.tours) {
    const est = estados.get(t.idTour) || { idTour: t.idTour, enviado: false, liberado: false };
    estados.set(t.idTour, est);
    if (cancelar ? !est.enviado || est.liberado : est.enviado) continue;
    try {
      await enviarAvisoATours(datosAvisoTour(r, t, cancelar ? 'CANCELAR' : 'RESERVAR'));
      if (cancelar) est.liberado = true;
      else est.enviado = true;
    } catch (err) {
      console.warn(`No se pudo avisar a Tours (${accion}) de ${r.folio}, tour ${t.nombre}:`, err.message);
      errores.push(`${t.nombre}: ${err.message}`);
    }
  }

  const lista = [...estados.values()];
  await Reservacion.updateOne(
    { _id: r._id },
    { $set: { sincronizacionTours: {
      enviado: lista.length > 0 && lista.every((x) => x.enviado),
      fecha: new Date(),
      error: errores.length ? errores.join('; ') : null,
      tours: lista,
    } } }
  );
};

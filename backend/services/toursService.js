import { tours } from '../config/tours.js';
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
// Utilidades para los filtros de las listas.

// Fecha del calendario (AAAA-MM-DD) -> inicio y fin de ese dia en la hora de quien usa la pantalla
export const inicioDia = (v) => (v ? new Date(`${v}T00:00:00`).toISOString() : undefined);
export const finDia = (v) => (v ? new Date(`${v}T23:59:59.999`).toISOString() : undefined);

// Quita los parametros vacios para no mandarlos en la consulta
export const sinVacios = (obj) =>
  Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== '' && v !== undefined && v !== null));

// Cuantos filtros hay puestos (el orden por defecto no cuenta)
export const filtrosActivos = (filtros, porDefecto) =>
  Object.keys(filtros).filter((k) => filtros[k] !== '' && filtros[k] !== porDefecto[k]).length;

// true si "desde" es posterior a "hasta"
export const rangoInvalido = (desde, hasta) => Boolean(desde && hasta && desde > hasta);

// Validacion de los pasajeros que viajan ademas del titular (el titular es el cliente de la reservacion).
// Con N pasajeros se esperan N-1 acompanantes. Devuelve { acompanantes } limpios o { error }.

const FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TELEFONO = /^[\d\s+()-]{7,20}$/;

const texto = (v) => String(v ?? '').trim();

// Fecha AAAA-MM-DD real, entre 1900 y hoy
const fechaValida = (valor, hoy) => {
  const m = FECHA.exec(valor);
  if (!m) return false;
  const [, y, mes, d] = m.map(Number);
  const f = new Date(Date.UTC(y, mes - 1, d));
  if (f.getUTCFullYear() !== y || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== d) return false;
  return y >= 1900 && f.getTime() <= hoy.getTime();
};

export const validarAcompanantes = (lista, totalPasajeros, hoy = new Date()) => {
  const esperados = Math.max(0, Number(totalPasajeros) - 1);

  if (esperados === 0) {
    if (Array.isArray(lista) && lista.length > 0) {
      return { error: 'La reservación es de 1 pasajero: no lleva datos de acompañantes' };
    }
    return { acompanantes: [] };
  }
  if (!Array.isArray(lista) || lista.length !== esperados) {
    const llegaron = Array.isArray(lista) ? lista.length : 0;
    return {
      error: `Faltan los datos de los demás pasajeros: son ${totalPasajeros} pasajeros (el titular y ${esperados} más) y llegaron los datos de ${llegaron}`,
    };
  }

  const limpios = [];
  for (let i = 0; i < lista.length; i += 1) {
    const a = lista[i] || {};
    const n = i + 2; // el pasajero 1 es el titular
    const nombreCompleto = texto(a.nombreCompleto);
    if (nombreCompleto.length < 2 || nombreCompleto.length > 120) {
      return { error: `Pasajero ${n}: el nombre completo debe tener entre 2 y 120 caracteres` };
    }
    const fechaNacimiento = texto(a.fechaNacimiento);
    if (!fechaValida(fechaNacimiento, hoy)) {
      return { error: `Pasajero ${n}: la fecha de nacimiento no es válida (usa AAAA-MM-DD y que no sea futura)` };
    }
    const nacionalidad = texto(a.nacionalidad) || 'Mexicana';
    if (nacionalidad.length > 60) return { error: `Pasajero ${n}: la nacionalidad es demasiado larga` };
    const telefono = texto(a.telefono);
    if (telefono && !TELEFONO.test(telefono)) return { error: `Pasajero ${n}: el teléfono no es válido` };
    const correo = texto(a.correo);
    if (correo && !CORREO.test(correo)) return { error: `Pasajero ${n}: el correo no es válido` };

    limpios.push({ nombreCompleto, fechaNacimiento, nacionalidad, telefono, correo });
  }
  return { acompanantes: limpios };
};

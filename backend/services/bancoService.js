import { integraciones } from '../config/integraciones.js';
import { reembolsos } from '../config/reembolsos.js';

// Conexion con la API del banco (interfaz 1 DATOS_TRANS): cobros y reembolsos.
// Si la direccion del banco esta vacia se usa un banco simulado: rechaza tarjetas que terminan en 0000.

// Estados HTTP con los que un banco suele avisar que NO aprobo la operacion
const ESTADOS_DE_RECHAZO = [402, 403, 409, 422];

// Fecha del banco a ISO; devuelve null si viene vacia o invalida
const fechaISO = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

// Motivo del rechazo: el banco lo manda como { codigo, descripcion }
const motivoDeRechazo = (data) => {
  const m = data.motivo_rechazo;
  if (m && typeof m === 'object') return m.descripcion || m.codigo || null;
  return m ?? data.motivo ?? null;
};

// Banco simulado (cuando no hay URL configurada)
const simulado = (numTarjeta, Monto) => {
  const rechazado = numTarjeta.endsWith('0000');
  return {
    noTr: `SIM-${Date.now()}`,
    edoTr: rechazado ? 'RECHAZADO' : 'CONFIRMADO',
    fecha: new Date().toISOString(),
    folioComprobante: rechazado ? null : `SIM-CMP-${Date.now()}`,
    monto: Monto,
    motivo: rechazado ? 'Tarjeta rechazada (banco simulado)' : null,
  };
};

// Manda el JSON de DATOS_TRANS a Banco y lee su respuesta
const llamarAlBanco = async (url, cuerpo, etiqueta) => {
  const headers = { 'Content-Type': 'application/json' };
  if (integraciones.bancoApiKey) headers.Authorization = `Bearer ${integraciones.bancoApiKey}`;

  let resp;
  try {
    resp = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    // fetch solo dice "fetch failed"; la causa real viene en err.cause
    const causa = err.cause?.code || err.cause?.message || err.name;
    throw new Error(`no se pudo conectar con ${url} (${causa})`);
  }

  const data = await resp.json().catch(() => ({}));
  // Sin datos de la tarjeta: solo para ver en la terminal que contesto el banco
  console.log(`Respuesta del banco (${etiqueta}):`, resp.status, JSON.stringify(data));

  // El banco puede avisar el resultado con distintos nombres de campo
  let edoTr = data.edoTr ?? data.estado ?? data.estatus ?? data.status ?? data.resultado ?? null;
  const logico = [data.confirmado, data.aprobado, data.success, data.ok].find((v) => typeof v === 'boolean');
  if (edoTr === null && logico !== undefined) edoTr = logico ? 'CONFIRMADO' : 'RECHAZADO';
  if (edoTr === null && !resp.ok && ESTADOS_DE_RECHAZO.includes(resp.status)) edoTr = 'RECHAZADO';

  const noTr = data.noTr ?? data.id ?? data.transaccion ?? null;
  if (!resp.ok && edoTr === null) {
    const motivo = data.error ?? data.mensaje ?? data.msg ?? data.message ?? '';
    throw new Error(`el banco respondió con estado ${resp.status}${motivo ? `: ${motivo}` : ''}`);
  }

  return {
    noTr,
    edoTr,
    fecha: fechaISO(data.Fecha ?? data.fecha),
    folioComprobante: data.folio_comprobante ?? data.folioComprobante ?? null,
    monto: data.Monto ?? data.monto ?? null,
    motivo: motivoDeRechazo(data),
  };
};

// Cobro: la tarjeta del cliente paga a la cuenta de Reservaciones
export const enviarPagoAlBanco = async ({ numTarjeta, nomCompleto, Monto, CVV }) => {
  if (!integraciones.bancoUrl) return simulado(numTarjeta, Monto);
  if (!integraciones.cuentaDestino) throw new Error('falta cuentaDestino en config/integraciones.js');

  // JSON de DATOS_TRANS: Banco exige estos nombres exactos (con estas mayusculas)
  const cuerpo = { numTarjeta, nomCompleto, CVV, ctaDest: integraciones.cuentaDestino, Monto };
  return llamarAlBanco(integraciones.bancoUrl, cuerpo, 'cobro');
};

// Reembolso: la tarjeta de Reservaciones (config/reembolsos.js) manda el monto a la cuenta indicada
export const enviarReembolsoAlBanco = async ({ Monto }) => {
  const url = reembolsos.bancoUrl || integraciones.bancoUrl;
  if (!url) return simulado(reembolsos.numTarjeta, Monto);

  const cuerpo = {
    numTarjeta: reembolsos.numTarjeta,
    nomCompleto: reembolsos.titular,
    CVV: reembolsos.cvv,
    ctaDest: reembolsos.ctaDest,
    Monto,
  };
  return llamarAlBanco(url, cuerpo, 'reembolso');
};

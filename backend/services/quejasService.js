import { quejas } from '../config/quejas.js';

// Envio del ticket atendido a Atencion a Clientes (Quejas, Equipo 9).

const causaDeRed = (err) => err.cause?.code || err.cause?.message || err.name;

const textoDeError = (data) => {
  // Quejas responde los errores con { title, detail, code }
  const v = data?.detail ?? data?.msg ?? data?.mensaje ?? data?.message ?? data?.error ?? data?.title;
  if (!v) return '';
  return typeof v === 'string' ? v : JSON.stringify(v);
};

// Palabras que usa Quejas para el estado de un ticket (solo se envian tickets atendidos)
const ESTADO_EN_QUEJAS = { RECIBIDO: 'Abierta', EN_ATENCION: 'Abierta', ATENDIDO: 'Resuelta' };

// JSON que recibe Quejas. Si ellos piden otros nombres o valores (por ejemplo true/false en vez
// de SI/NO en "compensacion"), se cambia aqui.
export const armarCuerpoParaQuejas = (t) => ({
  No_Ticket_Seguimiento: t.noTicketSeguimiento,
  ID_Cliente: t.idCliente,
  NombreArea: t.nombreArea,
  DescripcionSituacion: t.descripcionSituacion, // la situacion original del ticket (Quejas la exige)
  estado: ESTADO_EN_QUEJAS[t.estado] || t.estado,
  respuesta: t.respuesta || '',
  folio_reservacion: t.folioReservacion || '',
  monto_devolucion: t.montoDevolucion ?? null,
  compensacion: t.compensacion ? 'SI' : 'NO',
  fechaHora: new Date(t.fechaRespuesta || Date.now()).toISOString(),
});

export const enviarTicketAQuejas = async (ticket, url = quejas.ticketsUrl) => {
  if (!url) throw new Error('la dirección de Quejas todavía no está configurada');
  const cuerpo = armarCuerpoParaQuejas(ticket);

  let resp;
  try {
    resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    throw new Error(`no se pudo conectar con ${url} (${causaDeRed(err)})`);
  }
  const data = await resp.json().catch(() => ({}));
  console.log('Respuesta de Quejas:', resp.status, JSON.stringify(data));
  if (!resp.ok) {
    const motivo = textoDeError(data);
    throw new Error(`Quejas respondió con estado ${resp.status}${motivo ? `: ${motivo}` : ''}`);
  }
  return data;
};
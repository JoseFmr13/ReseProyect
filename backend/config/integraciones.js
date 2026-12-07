// Configuracion de las conexiones con otros equipos. Edita los valores aqui.

export const integraciones = {
  // Banco (Equipo 1): API a la que Reservaciones envia el cobro.
  bancoUrl: 'https://cleveland-validity-elections-proceeding.trycloudflare.com/DATOS_TRANS',
  bancoApiKey: '',
  cuentaDestino: 'CTA-0005', // cuenta destino; cambia si Banco te da otra

  // Clave que el banco debe enviar al llamar a /api/reservaciones/estado-transaccion
  claveBanco: 'cambia-esta-clave-del-banco',

  // Check In (Equipo 11)
  checkinUrl: 'https://check-in-crucero-mouse-equipo.onrender.com/api/check-in/reservations',
  checkinApiKey: '',

  // Clave que Check In debe enviar al llamar a /api/reservaciones/checkin
  claveCheckin: 'cambia-esta-clave-de-checkin',

  claveAtencion: '',
};
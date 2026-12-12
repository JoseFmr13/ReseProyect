// Reglas de los viajes que se venden. Edita los valores aqui si cambian.
export const reglasViaje = {
  destino: 'Pacífico Mexicano', // unico destino que se ofrece
  diaSalida: 6,                 // dia de la semana de salida: 0 domingo, 1 lunes ... 6 sabado
};

// Reservaciones que ocupan cabinas del viaje (las canceladas y las de pago rechazado las liberan)
export const ESTADOS_QUE_OCUPAN_FECHA = ['pendiente_pago', 'confirmada', 'check_in'];

const sinAcentos = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

// true si el viaje cumple las reglas: destino permitido y salida en el dia de la semana indicado
export const viajeSeVende = (viaje) =>
  sinAcentos(viaje.destino) === sinAcentos(reglasViaje.destino) &&
  new Date(viaje.fechaSalida).getDay() === reglasViaje.diaSalida;

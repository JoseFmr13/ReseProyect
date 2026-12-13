// Avisos a Check In, Tours y Eventos despues de confirmar o cancelar una reservacion.
// En un servidor normal siguen solos despues de responder. En Vercel la funcion se congela en cuanto
// se responde, asi que ahi se espera a que terminen (los errores de cada aviso ya se atrapan antes).
export const enSegundoPlano = async (...tareas) => {
  const todas = Promise.allSettled(tareas.filter(Boolean));
  if (process.env.VERCEL) await todas;
};

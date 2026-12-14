// Reembolsos con Banco. Datos de prueba del proyecto escolar: edita los valores aqui.
// El dinero sale de la tarjeta de Reservaciones y se manda a la cuenta indicada.

export const reembolsos = {
  // Direccion de Banco para reembolsos. Si queda vacia ('') se usa la misma bancoUrl de los cobros.
  bancoUrl: '',

  // Tarjeta de Reservaciones (de donde sale el reembolso)
  numTarjeta: '4509000000000005',
  titular: 'Reservaciones',
  cvv: '105',

  // Cuenta a la que Banco manda el dinero del reembolso
  ctaDest: 'CTA-100007',
};

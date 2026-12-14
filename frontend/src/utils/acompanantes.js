// Pasajeros que viajan ademas del titular (el titular es el cliente de la reservacion).
// Con N pasajeros hay N-1 acompanantes.

export const acompananteVacio = () => ({
  nombreCompleto: '',
  fechaNacimiento: '',
  nacionalidad: 'Mexicana',
  telefono: '',
  correo: '',
});

// Deja la lista con exactamente (total - 1) acompanantes: agrega vacios si faltan o quita los ultimos si sobran
export const ajustarAcompanantes = (lista = [], total = 1) => {
  const n = Math.max(0, (Number(total) || 1) - 1);
  const base = lista.slice(0, n).map((a) => ({ ...acompananteVacio(), ...a }));
  while (base.length < n) base.push(acompananteVacio());
  return base;
};

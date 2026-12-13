// Conexion con el equipo de Cabinas. Edita las direcciones aqui.

export const cabinas = {
  // GET: catalogo y disponibilidad de cabinas
  catalogoUrl: 'https://cabinas.vercel.app/api/v1/disponibilidad',
  // POST: apartar una cabina al crear la reservacion; el pago se confirma en <apartadosUrl>/{id}/pago
  apartadosUrl: 'https://cabinas.vercel.app/api/v1/apartados',
};

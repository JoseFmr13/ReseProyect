// Paginacion simple: "Mostrando 1-10 de 37" y botones Anterior / Siguiente con el numero de pagina.
// Props: pagina (empieza en 1), total (cantidad de elementos), porPagina (por defecto 10), onCambiar(nuevaPagina)
export const POR_PAGINA = 10;

export const totalPaginas = (total, porPagina = POR_PAGINA) => Math.max(1, Math.ceil(total / porPagina));

export default function Paginacion({ pagina, total, porPagina = POR_PAGINA, onCambiar }) {
  if (total === 0) return null;
  const paginas = totalPaginas(total, porPagina);
  const desde = (pagina - 1) * porPagina + 1;
  const hasta = Math.min(pagina * porPagina, total);

  const boton = (activo) => ({
    height: 34,
    padding: '0 14px',
    borderRadius: 8,
    fontSize: 13,
    fontWeight: 600,
    cursor: activo ? 'pointer' : 'not-allowed',
    opacity: activo ? 1 : 0.5,
    background: '#ffffff',
    color: '#0d2b52',
    border: '1px solid #bdd6f7',
  });

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 10,
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '12px 4px',
        color: '#4a5b70',
        fontSize: 14,
      }}
    >
      <span>Mostrando {desde}-{hasta} de {total}</span>
      {paginas > 1 && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" disabled={pagina <= 1} onClick={() => onCambiar(pagina - 1)} style={boton(pagina > 1)}>
            Anterior
          </button>
          <span style={{ minWidth: 96, textAlign: 'center', color: '#0d2b52', fontWeight: 600 }}>
            Página {pagina} de {paginas}
          </span>
          <button type="button" disabled={pagina >= paginas} onClick={() => onCambiar(pagina + 1)} style={boton(pagina < paginas)}>
            Siguiente
          </button>
        </div>
      )}
    </div>
  );
}

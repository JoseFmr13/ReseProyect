import { useRef } from 'react';
import { ticketHtml, descargarTicket } from '../utils/ticket';

const icono = {
  width: 17,
  height: 17,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  flex: '0 0 auto',
};

const botonBase = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  height: 40,
  padding: '0 18px',
  borderRadius: 9,
  fontSize: 14,
  fontWeight: 700,
  cursor: 'pointer',
};

// Ticket de la reservacion pagada: datos de la reservacion y de la transaccion del banco.
// Props: reservacion (ya con el pago confirmado), onCerrar, onNueva (opcional: sin ella no sale el boton
// "Nueva reservación"), titulo (opcional)
export default function TicketModal({
  reservacion,
  onCerrar,
  onNueva,
  titulo = 'Pago confirmado: ticket de la reservación',
}) {
  const marco = useRef(null);

  const imprimir = () => {
    const ventana = marco.current?.contentWindow;
    if (!ventana) return;
    ventana.focus();
    ventana.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ticket de la reservación"
      onClick={onCerrar}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(10, 25, 50, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 800,
          height: 'min(92vh, 900px)',
          background: '#ffffff',
          borderRadius: 14,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 16px 48px rgba(0, 0, 0, 0.35)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '12px 18px',
            borderBottom: '1px solid #dbe4f2',
            color: '#0d2b52',
          }}
        >
          <strong style={{ fontSize: 16 }}>{titulo}</strong>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            style={{
              background: '#eef3fb',
              color: '#0d2b52',
              border: '1px solid #bdd6f7',
              borderRadius: 8,
              width: 34,
              height: 34,
              padding: 0,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg viewBox="0 0 24 24" style={icono} aria-hidden="true">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        <iframe
          ref={marco}
          title="Ticket de la reservación"
          srcDoc={ticketHtml(reservacion)}
          style={{ flex: 1, width: '100%', border: 'none', background: '#eef2f8' }}
        />

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 10,
            justifyContent: 'flex-end',
            padding: '12px 18px',
            borderTop: '1px solid #dbe4f2',
            background: '#f7f9fd',
          }}
        >
          {onNueva && (
            <button
              type="button"
              onClick={onNueva}
              style={{ ...botonBase, background: '#ffffff', color: '#4a5b70', border: '1px solid #cbd7ea' }}
            >
              Nueva reservación
            </button>
          )}
          <button
            type="button"
            onClick={imprimir}
            style={{ ...botonBase, background: '#eaf2fd', color: '#0d2b52', border: '1px solid #bdd6f7' }}
          >
            <svg viewBox="0 0 24 24" style={icono} aria-hidden="true">
              <path d="M6 9V3h12v6" />
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
              <rect x="6" y="14" width="12" height="8" rx="1" />
            </svg>
            Imprimir ticket
          </button>
          <button
            type="button"
            onClick={() => descargarTicket(reservacion)}
            style={{ ...botonBase, background: 'linear-gradient(90deg, #0d2b52, #153e73)', color: '#ffffff', border: '1px solid #0d2b52' }}
          >
            <svg viewBox="0 0 24 24" style={icono} aria-hidden="true">
              <path d="M12 3v12" />
              <path d="m7 10 5 5 5-5" />
              <path d="M5 21h14" />
            </svg>
            Descargar ticket (PDF)
          </button>
        </div>
      </div>
    </div>
  );
}

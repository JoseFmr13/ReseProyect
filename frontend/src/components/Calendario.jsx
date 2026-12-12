import { useState } from 'react';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const DIAS_LARGO = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];

const clave = (a, m, d) => `${a}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

const estiloBoton = (extra) => ({
  padding: '8px 0',
  border: '1px solid #cfd8e0',
  borderRadius: 6,
  background: '#fff',
  color: '#1f2933',
  cursor: 'pointer',
  font: 'inherit',
  ...extra,
});

// Calendario mensual visible. value: AAAA-MM-DD (o vacio). conLugar / agotados / reservados: Set de dias AAAA-MM-DD.
// soloDia: si se indica (0 domingo ... 6 sabado), los demas dias de la semana no se pueden elegir.
// reservados: dias que ya tomo una reservacion; salen marcados y no se pueden elegir.
export default function Calendario({ value, onChange, conLugar, agotados, reservados, soloDia, min }) {
  const inicial = value ? new Date(`${value}T12:00:00`) : new Date();
  const [anio, setAnio] = useState(inicial.getFullYear());
  const [mes, setMes] = useState(inicial.getMonth());

  const primerDia = new Date(anio, mes, 1).getDay();
  const diasDelMes = new Date(anio, mes + 1, 0).getDate();
  const celdas = [...Array(primerDia).fill(null), ...Array.from({ length: diasDelMes }, (_, i) => i + 1)];

  const mover = (delta) => {
    const f = new Date(anio, mes + delta, 1);
    setAnio(f.getFullYear());
    setMes(f.getMonth());
  };

  return (
    <div style={{ maxWidth: 340, margin: '8px 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <button type="button" onClick={() => mover(-1)} aria-label="Mes anterior" style={estiloBoton({ padding: '4px 12px' })}>&lt;</button>
        <strong>{MESES[mes]} {anio}</strong>
        <button type="button" onClick={() => mover(1)} aria-label="Mes siguiente" style={estiloBoton({ padding: '4px 12px' })}>&gt;</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, textAlign: 'center' }}>
        {DIAS.map((d) => <small key={d}><strong>{d}</strong></small>)}
        {celdas.map((d, i) => {
          if (d === null) return <span key={`v${i}`} />;
          const k = clave(anio, mes, d);
          const pasado = min && k < min;
          const otroDia = soloDia !== undefined && new Date(anio, mes, d).getDay() !== soloDia;
          const reservado = !pasado && !otroDia && reservados?.has(k);
          const lugar = conLugar?.has(k);
          const sinLugar = agotados?.has(k) && !lugar;
          const elegido = k === value;
          let estilo = {};
          if (pasado || otroDia) estilo = { background: '#f3f4f6', color: '#c3cbd3', cursor: 'not-allowed', borderColor: '#eceff2' };
          else if (reservado) estilo = { background: '#fdecea', color: '#8a2a1f', borderColor: '#c0392b', cursor: 'not-allowed', fontWeight: 700 };
          else if (elegido) estilo = { background: '#1f4e79', color: '#fff', borderColor: '#1f4e79', fontWeight: 700 };
          else if (lugar) estilo = { background: '#e6f4ea', borderColor: '#2e7d32', fontWeight: 700 };
          else if (sinLugar) estilo = { background: '#fdecea', borderColor: '#c0392b' };
          return (
            <button
              type="button"
              key={k}
              disabled={pasado || otroDia || reservado}
              onClick={() => onChange(k)}
              style={estiloBoton({ ...estilo, padding: reservado ? '4px 0' : '8px 0' })}
              title={
                otroDia ? 'Solo hay salidas los sábados'
                  : reservado ? 'Ya está reservada'
                    : lugar ? 'Hay viajes con lugar' : sinLugar ? 'Sin disponibilidad' : 'Sin viajes ese día'
              }
            >
              {d}
              {reservado && <span style={{ display: 'block', fontSize: 9, lineHeight: 1.1 }}>Reservada</span>}
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
        <small><span style={{ display: 'inline-block', width: 10, height: 10, background: '#e6f4ea', border: '1px solid #2e7d32' }} /> Con lugar</small>
        <small><span style={{ display: 'inline-block', width: 10, height: 10, background: '#fdecea', border: '1px solid #c0392b' }} /> {reservados ? 'Reservada' : 'Agotado'}</small>
        <small><span style={{ display: 'inline-block', width: 10, height: 10, background: '#1f4e79' }} /> Elegido</small>
      </div>
      {soloDia !== undefined && <small style={{ display: 'block', marginTop: 4, color: '#5d7083' }}>Solo hay salidas los {DIAS_LARGO[soloDia]}.</small>}
    </div>
  );
}

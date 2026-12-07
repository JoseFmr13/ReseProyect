import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useReserva } from '../context/ReservaContext';
import { fecha, moneda, errorMsg } from '../utils/format';

const INTERVALO_MS = 2500; // cada cuanto se consulta si el banco ya respondio
const MAX_INTENTOS = 48;   // unos 2 minutos

// Acepta MM/AA y revisa que la tarjeta no este vencida (vale hasta el ultimo dia del mes)
const vencimientoValido = (v) => {
  const m = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(v);
  if (!m) return false;
  const finDeMes = new Date(2000 + Number(m[2]), Number(m[1]), 0, 23, 59, 59);
  return finDeMes >= new Date();
};

// Escribe solo digitos y agrega la diagonal sola: 1228 -> 12/28
const formatearVencimiento = (texto) => {
  const d = texto.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

// Comprobante con los datos del pago que devolvio el banco
function ComprobantePago({ reservacion }) {
  const p = reservacion.pago || {};
  const momento = new Date(p.fechaPago || reservacion.updatedAt || Date.now());
  const dia = momento.toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' });
  const hora = momento.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
  return (
    <>
      <p>Folio de pago: <strong>{p.noTr || reservacion.folio}</strong></p>
      <p>Fecha: {dia}</p>
      <p>Hora: {hora}</p>
      <p>Monto pagado: <strong>{moneda(p.montoCobrado ?? reservacion.importe)}</strong></p>
      {p.folioComprobante && <p>Folio de comprobante: {p.folioComprobante}</p>}
      {p.ultimos4 && <p>Tarjeta: **** {p.ultimos4}</p>}
      <p>Folio de reservación: {reservacion.folio}</p>
      {reservacion.numeroCabina && <p>Cabina: {reservacion.numeroCabina}</p>}
    </>
  );
}

export default function Pago() {
  const { cliente, seleccion, reiniciar } = useReserva();
  const navigate = useNavigate();
  const [titular, setTitular] = useState(cliente?.nombreCompleto || '');
  const [tarjeta, setTarjeta] = useState('');
  const [vencimiento, setVencimiento] = useState('');
  const [cvv, setCvv] = useState('');
  const [resultado, setResultado] = useState(null); // { ok, reservacion } | { ok:false, msg }
  const [pendiente, setPendiente] = useState(null); // reservacion esperando la respuesta del banco
  const [cargando, setCargando] = useState(false);

  // Mientras la reservacion esta en 'pendiente_pago', se consulta hasta que el banco responda
  useEffect(() => {
    if (!pendiente) return undefined;
    let intentos = 0;
    const id = setInterval(async () => {
      intentos += 1;
      try {
        const { data } = await api.get(`/reservaciones/${pendiente._id}`);
        if (data.estado === 'pendiente_pago') {
          if (intentos >= MAX_INTENTOS) {
            clearInterval(id);
            setPendiente(null);
            setResultado({
              ok: false,
              msg: `El banco aún no confirma el pago. Folio ${data.folio}: revisa su estado más tarde en Administración.`,
            });
          }
          return;
        }
        clearInterval(id);
        setPendiente(null);
        if (data.estado === 'pago_rechazado') {
          const motivo = data.pago?.motivoRechazo;
          setResultado({ ok: false, msg: motivo ? `Pago rechazado por el banco: ${motivo}` : 'Pago rechazado por el banco' });
        } else {
          setResultado({ ok: true, reservacion: data });
        }
      } catch {
        // si falla una consulta, se reintenta en el siguiente ciclo
      }
    }, INTERVALO_MS);
    return () => clearInterval(id);
  }, [pendiente]);

  if (!cliente || !seleccion) return <Navigate to="/reservacion/cliente" replace />;

  const { viaje, tipoCamarote, cabina, numeroPasajeros, evento, tours = [] } = seleccion;
  const camarote = viaje.camarotes.find((c) => c.tipo === tipoCamarote);
  const importe = camarote.precioPorPersona * numeroPasajeros
    + (evento ? evento.precio * evento.numPersonas : 0)
    + tours.reduce((suma, t) => suma + t.precio * t.numPersonas, 0);

  const pagar = async (e) => {
    e.preventDefault();
    if (!vencimientoValido(vencimiento)) {
      setResultado({ ok: false, msg: 'Fecha de vencimiento inválida o tarjeta vencida (usa MM/AA)' });
      return;
    }
    setCargando(true);
    setResultado(null);
    try {
      // El backend cobra con el banco y, solo si el pago se confirma, avisa a Check In
      const { data } = await api.post('/reservaciones', {
        clienteId: cliente._id,
        viajeId: viaje._id,
        tipoCamarote,
        idCabina: cabina?.idCabina,
        numeroPasajeros,
        pago: { metodo: 'tarjeta', numeroTarjeta: tarjeta, nomCompleto: titular, vencimiento, cvv },
        evento: evento
          ? { idEvento: evento.idEvento, numPersonas: evento.numPersonas, requerimientosEspeciales: evento.requerimientosEspeciales }
          : undefined,
        tours: tours.map((t) => ({ idTour: t.idTour, numPersonas: t.numPersonas })),
      });
      if (data.estado === 'pendiente_pago') setPendiente(data);
      else setResultado({ ok: true, reservacion: data });
    } catch (err) {
      setResultado({ ok: false, msg: errorMsg(err) });
    }
    setTarjeta('');
    setVencimiento('');
    setCvv('');
    setCargando(false);
  };

  const terminar = () => { reiniciar(); navigate('/'); };

  return (
    <>
      <h2>Pago y confirmación</h2>
      <div className="tarjeta">
        <h3>Resumen de la reservación</h3>
        <p>Cliente: {cliente.nombreCompleto} ({cliente.identificacion})</p>
        <p>Destino: {viaje.destino} · Salida {fecha(viaje.fechaSalida)} · {viaje.duracionDias} días</p>
        <p>Camarote: {tipoCamarote} · Pasajeros: {numeroPasajeros}</p>
        {cabina && <p>Cabina: {cabina.numeroCabina} · {cabina.categoriaTipo}</p>}
        {evento && (
          <p>
            Evento: {evento.nombre} · {evento.fecha?.split('-').reverse().join('/')} {evento.horaInicio} · {evento.numPersonas} persona(s) · {moneda(evento.precio * evento.numPersonas)}
          </p>
        )}
        {tours.map((t) => (
          <p key={t.idTour}>
            Tour: {t.nombre} · {t.fecha?.split('-').reverse().join('/')} {t.horaInicio} · {t.numPersonas} persona(s) · {moneda(t.precio * t.numPersonas)}
          </p>
        ))}
        <p>Importe a pagar: <strong>{moneda(importe)}</strong></p>
      </div>

      {pendiente && (
        <div className="tarjeta">
          <p>Esperando la confirmación del banco...</p>
          <p>Folio: <strong>{pendiente.folio}</strong></p>
          <small>No cierres esta pantalla. Puede tardar unos segundos.</small>
        </div>
      )}

      {!pendiente && !resultado?.ok && (
        <form className="tarjeta" onSubmit={pagar} autoComplete="off">
          <h3>Pago con tarjeta</h3>
          <label>Nombre del titular</label>
          <input value={titular} onChange={(e) => setTitular(e.target.value)} placeholder="Como aparece en la tarjeta" required />
          <label>Número de tarjeta</label>
          <input
            value={tarjeta}
            onChange={(e) => setTarjeta(e.target.value)}
            placeholder="4111 1111 1111 1111"
            inputMode="numeric"
            required
          />
          <label>Fecha de vencimiento (MM/AA)</label>
          <input
            value={vencimiento}
            onChange={(e) => setVencimiento(formatearVencimiento(e.target.value))}
            placeholder="12/28"
            inputMode="numeric"
            maxLength={5}
            required
          />
          <label>CVV</label>
          <input
            type="password"
            value={cvv}
            onChange={(e) => setCvv(e.target.value)}
            placeholder="123"
            inputMode="numeric"
            maxLength={4}
            required
          />
          <small>Para probar un rechazo con el banco simulado, usa una tarjeta que termine en 0000.</small>
          {resultado && !resultado.ok && <p className="error">{resultado.msg}</p>}
          <br /><br />
          <button type="submit" disabled={cargando}>{cargando ? 'Procesando...' : 'Pagar'}</button>
        </form>
      )}

      {resultado?.ok && (
        <div className="tarjeta">
          <p className="exito">Pago aprobado. Reservación confirmada.</p>
          <ComprobantePago reservacion={resultado.reservacion} />
          <button onClick={terminar}>Volver al panel</button>
        </div>
      )}
    </>
  );
}

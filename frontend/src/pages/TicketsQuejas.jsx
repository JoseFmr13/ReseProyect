import { Fragment, useEffect, useState } from 'react';
import api from '../services/api';
import { moneda, errorMsg } from '../utils/format';

const ETIQUETA = { RECIBIDO: 'Recibido', EN_ATENCION: 'En atención', ATENDIDO: 'Atendido' };

const fechaHora = (valor) => (valor ? new Date(valor).toLocaleString('es-MX') : '—');

// Tickets que manda Atencion a Clientes (Quejas): se les responde con estado, descripcion y
// el monto de devolucion de una reservacion del cliente. Quejas lo ve al consultar sus tickets.
export default function TicketsQuejas() {
  const [tickets, setTickets] = useState([]);
  const [filtro, setFiltro] = useState('');
  const [abierto, setAbierto] = useState(null); // No_Ticket_Seguimiento del ticket que se esta respondiendo
  const [form, setForm] = useState({ estado: 'RECIBIDO', folio: '', monto: '', respuesta: '', compensacion: false });
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState(null); // { ok, texto }

  const cargar = async () => {
    try {
      const { data } = await api.get('/tickets', { params: filtro ? { estado: filtro } : {} });
      setTickets(data);
    } catch (err) {
      setAviso({ ok: false, texto: errorMsg(err) });
    }
  };

  useEffect(() => { cargar(); }, [filtro]);

  const abrir = (t) => {
    setAviso(null);
    setAbierto(t.No_Ticket_Seguimiento);
    setForm({
      estado: t.estado,
      folio: t.folio_reservacion || '',
      monto: t.monto_devolucion ?? '',
      respuesta: t.respuesta || '',
      compensacion: t.compensacion === 'SI',
    });
  };

  const cambiarFolio = (folio) => setForm({ ...form, folio, monto: folio ? form.monto : '' });

  const guardar = async (t) => {
    setGuardando(true);
    setAviso(null);
    try {
      const { data } = await api.patch(`/tickets/${encodeURIComponent(t.No_Ticket_Seguimiento)}`, {
        estado: form.estado,
        respuesta: form.respuesta,
        folioReservacion: form.folio,
        montoDevolucion: form.monto === '' ? null : Number(form.monto),
        compensacion: form.compensacion,
      });
      setAbierto(null);
      // El ticket atendido se manda a Quejas al guardar: se avisa si el envio funciono
      if (form.estado !== 'ATENDIDO') {
        setAviso({ ok: true, texto: `Ticket ${t.No_Ticket_Seguimiento} actualizado.` });
      } else if (data.envio_quejas?.enviado) {
        setAviso({ ok: true, texto: `Ticket ${t.No_Ticket_Seguimiento} actualizado y enviado a Quejas.` });
      } else {
        setAviso({
          ok: false,
          texto: `Ticket ${t.No_Ticket_Seguimiento} guardado, pero no se pudo enviar a Quejas: ${data.envio_quejas?.error || 'sin detalle'}. Puedes volver a guardarlo para reenviarlo.`,
        });
      }
      await cargar();
    } catch (err) {
      setAviso({ ok: false, texto: errorMsg(err) });
    }
    setGuardando(false);
  };

  return (
    <div className="tarjeta">
      <h3>Tickets de Atención a Clientes (Quejas)</h3>
      <small>
        Responde cada ticket con su estado, una descripción y, si aplica, el monto de devolución de una reservación
        del cliente y si se realizó la compensación. Al guardar un ticket como Atendido se envía a Quejas.
        Registrar el monto aquí no mueve dinero: el reembolso real se aprueba desde la solicitud de reembolso
        de la reservación.
      </small>

      <div className="fila">
        <div>
          <label>Estado</label>
          <select value={filtro} onChange={(e) => setFiltro(e.target.value)}>
            <option value="">Todos</option>
            <option value="RECIBIDO">Recibido</option>
            <option value="EN_ATENCION">En atención</option>
            <option value="ATENDIDO">Atendido</option>
          </select>
        </div>
        <button onClick={cargar}>Actualizar</button>
      </div>

      {aviso && <p className={aviso.ok ? 'exito' : 'error'}>{aviso.texto}</p>}

      {tickets.length === 0 ? (
        <p>No hay tickets{filtro ? ' con ese estado' : ' por ahora'}.</p>
      ) : (
        <table>
          <thead>
            <tr><th>Ticket</th><th>Cliente</th><th>Situación</th><th>Estado</th><th>Respuesta</th><th>Acciones</th></tr>
          </thead>
          <tbody>
            {tickets.map((t) => {
              const seleccionada = t.reservaciones.find((r) => r.folio === form.folio);
              return (
                <Fragment key={t.No_Ticket_Seguimiento}>
                  <tr>
                    <td>{t.No_Ticket_Seguimiento}<br /><small>{fechaHora(t.fecha_recepcion)}</small></td>
                    <td>{t.nombreCliente}<br /><small>{t.ID_Cliente}</small></td>
                    <td><small>{t.NombreArea}</small><br />{t.DescripcionSituacion}</td>
                    <td><span className="etiqueta">{ETIQUETA[t.estado] || t.estado}</span></td>
                    <td>
                      {t.respuesta || t.folio_reservacion ? (
                        <>
                          {t.respuesta}
                          {t.folio_reservacion && (
                            <><br /><small>
                              Devolución: {t.monto_devolucion != null ? moneda(t.monto_devolucion) : 'sin monto'} · {t.folio_reservacion}
                            </small></>
                          )}
                          <br /><small>Compensación realizada: {t.compensacion === 'SI' ? 'Sí' : 'No'}</small>
                          {t.estado === 'ATENDIDO' && (
                            <><br /><small>
                              {t.envio_quejas?.enviado ? 'Enviado a Quejas' : 'Pendiente de enviar a Quejas'}
                              {t.envio_quejas?.error && `: ${t.envio_quejas.error}`}
                            </small></>
                          )}
                        </>
                      ) : '—'}
                    </td>
                    <td>
                      {abierto === t.No_Ticket_Seguimiento
                        ? <button className="btn-sec" onClick={() => setAbierto(null)}>Cerrar</button>
                        : <button onClick={() => abrir(t)}>Responder</button>}
                    </td>
                  </tr>

                  {abierto === t.No_Ticket_Seguimiento && (
                    <tr>
                      <td colSpan="6">
                        <div className="fila">
                          <div>
                            <label>Estado del ticket</label>
                            <select value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })}>
                              <option value="RECIBIDO">Recibido</option>
                              <option value="EN_ATENCION">En atención</option>
                              <option value="ATENDIDO">Atendido</option>
                            </select>
                          </div>
                          <div>
                            <label>Reservación de la devolución</label>
                            <select value={form.folio} onChange={(e) => cambiarFolio(e.target.value)}>
                              <option value="">-- Sin devolución --</option>
                              {t.reservaciones.map((r) => (
                                <option key={r.folio} value={r.folio}>
                                  {r.folio} · {r.destino || 'Viaje'} · {moneda(r.importe)}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label>Monto de devolución</label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              max={seleccionada ? seleccionada.importe : undefined}
                              disabled={!form.folio}
                              value={form.monto}
                              onChange={(e) => setForm({ ...form, monto: e.target.value })}
                              placeholder="0.00"
                            />
                            {seleccionada && <small>Máximo: {moneda(seleccionada.importe)} (importe de la reservación)</small>}
                          </div>
                        </div>
                        {t.reservaciones.length === 0 && (
                          <small>Este cliente no tiene reservaciones confirmadas, así que no se puede indicar una devolución.</small>
                        )}
                        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <input
                            type="checkbox"
                            style={{ width: 'auto' }}
                            checked={form.compensacion}
                            onChange={(e) => setForm({ ...form, compensacion: e.target.checked })}
                          />
                          La compensación se realizó
                        </label>
                        <label>Descripción de la respuesta</label>
                        <textarea
                          rows="3"
                          maxLength="1000"
                          value={form.respuesta}
                          onChange={(e) => setForm({ ...form, respuesta: e.target.value })}
                          placeholder="Qué se resolvió o cómo se atendió el ticket"
                        />
                        <button disabled={guardando} onClick={() => guardar(t)}>
                          {guardando ? 'Guardando...' : 'Guardar respuesta'}
                        </button>{' '}
                        <button className="btn-sec" onClick={() => setAbierto(null)}>Cancelar</button>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
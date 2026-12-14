import { Fragment, useEffect, useRef, useState } from 'react';
import api from '../services/api';
import { moneda, errorMsg } from '../utils/format';
import Paginacion, { POR_PAGINA, totalPaginas } from '../components/Paginacion';
import { inicioDia, finDia, sinVacios, filtrosActivos, rangoInvalido } from '../utils/filtros';

const FILTROS_INICIALES = {
  q: '', estado: '', devolucion: '', compensacion: '', envio: '', orden: 'recientes', desde: '', hasta: '',
};

const ETIQUETA = { RECIBIDO: 'Recibido', EN_ATENCION: 'En atención', ATENDIDO: 'Atendido' };

const fechaHora = (valor) => (valor ? new Date(valor).toLocaleString('es-MX') : '—');

// Tickets que manda Atencion a Clientes (Quejas): se les responde con estado, descripcion y
// el monto de devolucion de una reservacion del cliente. Quejas lo ve al consultar sus tickets.
export default function TicketsQuejas() {
  const [tickets, setTickets] = useState([]);
  const [filtros, setFiltros] = useState(FILTROS_INICIALES);
  const [pagina, setPagina] = useState(1);
  const [abierto, setAbierto] = useState(null); // No_Ticket_Seguimiento del ticket que se esta respondiendo
  const [form, setForm] = useState({ estado: 'RECIBIDO', folio: '', monto: '', respuesta: '', compensacion: false });
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState(null); // { ok, texto }

  const cambiar = (campo, valor) => setFiltros((f) => ({ ...f, [campo]: valor }));
  const activos = filtrosActivos(filtros, FILTROS_INICIALES);

  // Para ignorar respuestas viejas si llegan despues de una consulta mas reciente
  const consulta = useRef(0);
  const primeraVez = useRef(true);

  const cargar = async (f = filtros) => {
    const numero = ++consulta.current;
    const params = sinVacios({
      q: f.q.trim(),
      estado: f.estado,
      devolucion: f.devolucion,
      compensacion: f.compensacion,
      envio: f.envio,
      orden: f.orden === 'recientes' ? '' : f.orden,
      desde: inicioDia(f.desde),
      hasta: finDia(f.hasta),
    });
    try {
      const { data } = await api.get('/tickets', { params });
      if (numero !== consulta.current) return;
      setTickets(data);
    } catch (err) {
      if (numero !== consulta.current) return;
      setAviso({ ok: false, texto: errorMsg(err) });
    }
  };

  // Al buscar o limpiar se vuelve a la primera pagina
  const buscar = () => {
    setPagina(1);
    cargar();
  };

  const limpiar = () => {
    setFiltros(FILTROS_INICIALES);
    setPagina(1);
    cargar(FILTROS_INICIALES);
  };

  // Los filtros de lista y fecha se aplican al elegirlos; el texto, con el boton Buscar o la tecla Enter
  useEffect(() => {
    setPagina(1);
    cargar();
  }, [filtros.estado, filtros.devolucion, filtros.compensacion, filtros.envio, filtros.orden, filtros.desde, filtros.hasta]);

  // El texto de busqueda se aplica solo, medio segundo despues de dejar de escribir
  useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return undefined;
    }
    const espera = setTimeout(() => {
      setPagina(1);
      cargar();
    }, 500);
    return () => clearTimeout(espera);
  }, [filtros.q]);

  // Si al actualizar la lista ya no existe la pagina actual, se retrocede
  useEffect(() => {
    const ultima = totalPaginas(tickets.length);
    if (pagina > ultima) setPagina(ultima);
  }, [tickets, pagina]);

  const visibles = tickets.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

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

      <div className="adm-filtros-grid">
        <div className="adm-campo adm-campo-ancho">
          <label>Buscar</label>
          <input
            value={filtros.q}
            onChange={(e) => cambiar('q', e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && buscar()}
            placeholder="Ticket, cliente, ID o texto de la situación"
          />
        </div>
        <div className="adm-campo">
          <label>Estado</label>
          <select value={filtros.estado} onChange={(e) => cambiar('estado', e.target.value)}>
            <option value="">Todos</option>
            <option value="RECIBIDO">Recibido</option>
            <option value="EN_ATENCION">En atención</option>
            <option value="ATENDIDO">Atendido</option>
          </select>
        </div>
        <div className="adm-campo">
          <label>Devolución</label>
          <select value={filtros.devolucion} onChange={(e) => cambiar('devolucion', e.target.value)}>
            <option value="">Todos</option>
            <option value="si">Con reservación de devolución</option>
            <option value="no">Sin devolución</option>
          </select>
        </div>
        <div className="adm-campo">
          <label>Compensación</label>
          <select value={filtros.compensacion} onChange={(e) => cambiar('compensacion', e.target.value)}>
            <option value="">Todos</option>
            <option value="si">Realizada</option>
            <option value="no">No realizada</option>
          </select>
        </div>
        <div className="adm-campo">
          <label>Envío a Quejas</label>
          <select value={filtros.envio} onChange={(e) => cambiar('envio', e.target.value)}>
            <option value="">Todos</option>
            <option value="enviado">Enviados</option>
            <option value="pendiente">Atendidos pendientes de enviar</option>
          </select>
        </div>
        <div className="adm-campo">
          <label>Recibido desde</label>
          <input type="date" value={filtros.desde} onChange={(e) => cambiar('desde', e.target.value)} />
        </div>
        <div className="adm-campo">
          <label>Recibido hasta</label>
          <input type="date" value={filtros.hasta} onChange={(e) => cambiar('hasta', e.target.value)} />
        </div>
        <div className="adm-campo">
          <label>Ordenar por</label>
          <select value={filtros.orden} onChange={(e) => cambiar('orden', e.target.value)}>
            <option value="recientes">Más recientes primero</option>
            <option value="antiguas">Más antiguos primero</option>
          </select>
        </div>
      </div>
      {rangoInvalido(filtros.desde, filtros.hasta) && (
        <p className="error">La fecha "desde" es posterior a la fecha "hasta": no habrá resultados.</p>
      )}
      <div className="fila adm-filtros-botones" style={{ alignItems: 'center' }}>
        <button onClick={buscar}>Buscar</button>
        <button className="btn-sec" onClick={limpiar} disabled={activos === 0}>Limpiar filtros</button>
        <small>{activos === 0 ? 'Sin filtros: se muestran los tickets más recientes.' : `Filtros activos: ${activos}`}</small>
      </div>

      {aviso && <p className={aviso.ok ? 'exito' : 'error'}>{aviso.texto}</p>}

      {tickets.length === 0 ? (
        <p>No hay tickets{activos > 0 ? ' con esos filtros' : ' por ahora'}.</p>
      ) : (
        <table>
          <thead>
            <tr><th>Ticket</th><th>Cliente</th><th>Situación</th><th>Estado</th><th>Respuesta</th><th>Acciones</th></tr>
          </thead>
          <tbody>
            {visibles.map((t) => {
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
      <Paginacion pagina={pagina} total={tickets.length} onCambiar={setPagina} />
    </div>
  );
}
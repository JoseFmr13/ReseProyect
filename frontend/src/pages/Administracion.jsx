import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { fecha, moneda, errorMsg } from '../utils/format';
import TicketsQuejas from './TicketsQuejas';
import './Administracion.css';

// Iconos de linea (SVG) para los botones
const ICONOS = {
  editar: (
    <>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </>
  ),
  cancelar: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="m15 9-6 6" />
      <path d="m9 9 6 6" />
    </>
  ),
  reembolso: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </>
  ),
  aprobar: <path d="M20 6 9 17l-5-5" />,
  rechazar: (
    <>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </>
  ),
  guardar: (
    <>
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" />
      <path d="M17 21v-8H7v8" />
      <path d="M7 3v5h8" />
    </>
  ),
  buscar: (
    <>
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </>
  ),
  enviar: (
    <>
      <path d="m22 2-7 20-4-9-9-4Z" />
      <path d="M22 2 11 13" />
    </>
  ),
};

function Boton({ tipo, icono, children, ...props }) {
  return (
    <button type="button" className={`adm-btn adm-${tipo}`} {...props}>
      <svg viewBox="0 0 24 24" aria-hidden="true">{ICONOS[icono]}</svg>
      {children}
    </button>
  );
}

export default function Administracion() {
  const { usuario } = useAuth();
  const esAdmin = usuario.rol === 'admin';
  const [params] = useSearchParams();

  const [lista, setLista] = useState([]);
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState('');
  const [soloPend, setSoloPend] = useState(params.get('pendientes') === '1');
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState({ notas: '', numeroPasajeros: 1 });
  const [msg, setMsg] = useState('');
  const [eventos, setEventos] = useState([]);
  const [eventoEnvio, setEventoEnvio] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [avisoEnvio, setAvisoEnvio] = useState(null); // { ok, texto }

  const cargar = async () => {
    const p = {};
    if (q) p.q = q;
    if (estado) p.estado = estado;
    if (soloPend) p.solicitud = 'pendiente';
    try {
      const { data } = await api.get('/reservaciones', { params: p });
      setLista(data);
      setMsg('');
    } catch (err) {
      setMsg(`No se pudieron cargar las reservaciones: ${errorMsg(err)}`);
    }
  };

  useEffect(() => { cargar(); }, [estado, soloPend]);

  // Solo el administrador envia listas de pasajeros: se carga el catalogo de Eventos
  useEffect(() => {
    if (!esAdmin) return;
    api.get('/eventos/catalogo')
      .then(({ data }) => setEventos(data))
      .catch((err) => setAvisoEnvio({ ok: false, texto: errorMsg(err) }));
  }, [esAdmin]);

  const enviarLista = async () => {
    setEnviando(true);
    setAvisoEnvio(null);
    try {
      const { data } = await api.post(`/eventos/${eventoEnvio}/pasajeros`);
      setAvisoEnvio({
        ok: true,
        texto: `Lista enviada a Eventos: ${data.reservaciones} reservaciones, ${data.asistentes_esperados} asistentes esperados.`,
      });
    } catch (err) {
      setAvisoEnvio({ ok: false, texto: errorMsg(err) });
    }
    setEnviando(false);
  };

  const ejecutar = async (accion) => {
    try {
      await accion();
      setMsg('');
      await cargar();
    } catch (err) {
      setMsg(errorMsg(err));
    }
  };

  const abrirEdicion = (r) => {
    setEditando(r._id);
    setForm({ notas: r.notas, numeroPasajeros: r.numeroPasajeros });
  };

  const guardar = (id) =>
    ejecutar(async () => {
      await api.put(`/reservaciones/${id}`, { notas: form.notas, numeroPasajeros: Number(form.numeroPasajeros) });
      setEditando(null);
    });

  const solicitar = (id, tipo) => {
    const motivo = window.prompt('Motivo de la solicitud:');
    if (motivo === null) return;
    ejecutar(() => api.post(`/reservaciones/${id}/solicitud`, { tipo, motivo }));
  };

  const resolver = (id, decision) =>
    ejecutar(() => api.patch(`/reservaciones/${id}/solicitud`, { decision }));

  return (
    <>
      <h2>Administración de reservaciones</h2>

      <div className="fila tarjeta">
        <div><label>Folio</label><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="RES-..." /></div>
        <div>
          <label>Estado</label>
          <select value={estado} onChange={(e) => setEstado(e.target.value)}>
            <option value="">Todos</option>
            <option value="confirmada">Confirmada</option>
            <option value="cancelada">Cancelada</option>
          </select>
        </div>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" style={{ width: 'auto' }} checked={soloPend} onChange={(e) => setSoloPend(e.target.checked)} />
          Solo solicitudes pendientes
        </label>
        <Boton tipo="primario" icono="buscar" onClick={cargar}>Buscar</Boton>
      </div>

      {msg && <p className="error">{msg}</p>}

      {esAdmin && (
        <div className="tarjeta">
          <h3>Lista de pasajeros de un evento</h3>
          <small>Envía a Eventos las reservaciones confirmadas que incluyen el evento elegido. Cada envío reemplaza la lista anterior.</small>
          <div className="fila">
            <select value={eventoEnvio} onChange={(e) => setEventoEnvio(e.target.value)}>
              <option value="">-- Selecciona un evento --</option>
              {eventos.map((ev) => (
                <option key={ev.idEvento} value={ev.idEvento}>{ev.idEvento} · {ev.nombre}</option>
              ))}
            </select>
            <Boton tipo="primario" icono="enviar" disabled={!eventoEnvio || enviando} onClick={enviarLista}>
              {enviando ? 'Enviando...' : 'Enviar lista de pasajeros'}
            </Boton>
          </div>
          {avisoEnvio && <p className={avisoEnvio.ok ? 'exito' : 'error'}>{avisoEnvio.texto}</p>}
        </div>
      )}

      <TicketsQuejas />

      <table>
        <thead>
          <tr><th>Folio</th><th>Cliente</th><th>Viaje</th><th>Pasajeros</th><th>Importe</th><th>Estado</th><th>Solicitud</th><th>Acciones</th></tr>
        </thead>
        <tbody>
          {lista.map((r) => (
            <tr key={r._id}>
              <td>{r.folio}</td>
              <td>{r.cliente?.nombreCompleto}</td>
              <td>{r.viaje?.destino}<br /><small>{r.viaje && fecha(r.viaje.fechaSalida)} · {r.tipoCamarote}</small>
                {r.cabinas?.length > 0 && <><br /><small>Cabinas: {r.cabinas.map((c) => c.numeroCabina).join(', ')}</small></>}
                {r.evento?.idEvento && <><br /><small>Evento: {r.evento.nombre} ({r.evento.numPersonas} pers.)</small></>}
                {r.tours?.length > 0 && <><br /><small>Tours: {r.tours.map((t) => t.nombre).join(', ')}</small></>}
              </td>
              <td>
                {editando === r._id
                  ? <input type="number" min="1" value={form.numeroPasajeros} onChange={(e) => setForm({ ...form, numeroPasajeros: e.target.value })} />
                  : r.numeroPasajeros}
              </td>
              <td>{moneda(r.importe)}<br /><small>pago: {r.pago?.estado}</small>
                {r.pago?.reembolso?.noTr && <><br /><small>reembolso: {r.pago.reembolso.noTr}</small></>}
              </td>
              <td><span className="etiqueta">{r.estado}</span></td>
              <td>
                {r.solicitud?.estado
                  ? <>{r.solicitud.tipo} <span className="etiqueta">{r.solicitud.estado}</span><br /><small>{r.solicitud.motivo}</small></>
                  : '—'}
              </td>
              <td>
                {editando === r._id ? (
                  <div className="adm-acciones-edicion">
                    <textarea rows="2" placeholder="Notas" value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })} />
                    <div className="adm-acciones">
                      <Boton tipo="primario" icono="guardar" onClick={() => guardar(r._id)}>Guardar</Boton>
                      <Boton tipo="neutro" icono="rechazar" onClick={() => setEditando(null)}>Cancelar</Boton>
                    </div>
                  </div>
                ) : (
                  r.estado === 'confirmada' && (
                    <div className="adm-acciones">
                      <Boton tipo="editar" icono="editar" onClick={() => abrirEdicion(r)}>Editar</Boton>
                      {r.solicitud?.estado !== 'pendiente' && (
                        <>
                          <Boton tipo="cancelar" icono="cancelar" onClick={() => solicitar(r._id, 'cancelacion')}>Solicitar cancelación</Boton>
                          <Boton tipo="reembolso" icono="reembolso" onClick={() => solicitar(r._id, 'reembolso')}>Solicitar reembolso</Boton>
                        </>
                      )}
                      {esAdmin && r.solicitud?.estado === 'pendiente' && (
                        <>
                          <Boton tipo="aprobar" icono="aprobar" onClick={() => resolver(r._id, 'aprobada')}>Aprobar</Boton>
                          <Boton tipo="neutro" icono="rechazar" onClick={() => resolver(r._id, 'rechazada')}>Rechazar</Boton>
                        </>
                      )}
                      {!esAdmin && r.solicitud?.estado === 'pendiente' && <small className="adm-espera">Esperando al administrador</small>}
                    </div>
                  )
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

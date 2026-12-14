import { Fragment, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { fecha, moneda, errorMsg } from '../utils/format';
import TicketsQuejas from './TicketsQuejas';
import TicketModal from '../components/TicketModal';
import Acompanantes from '../components/Acompanantes';
import { ajustarAcompanantes } from '../utils/acompanantes';
import Paginacion, { POR_PAGINA, totalPaginas } from '../components/Paginacion';
import { inicioDia, finDia, sinVacios, filtrosActivos, rangoInvalido } from '../utils/filtros';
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
  ticket: (
    <>
      <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" />
      <path d="M14 3v6h6" />
      <path d="M8 13h8" />
      <path d="M8 17h5" />
    </>
  ),
  enviar: (
    <>
      <path d="m22 2-7 20-4-9-9-4Z" />
      <path d="M22 2 11 13" />
    </>
  ),
};

const ESTADOS = [
  ['confirmada', 'Confirmada'],
  ['cancelada', 'Cancelada'],
  ['pago_rechazado', 'Pago rechazado'],
];

const ESTADOS_PAGO = [
  ['aprobado', 'Aprobado'],
  ['rechazado', 'Rechazado'],
  ['reembolsado', 'Reembolsado'],
];

const SOLICITUDES = [
  ['pendiente', 'Pendiente de resolver'],
  ['aprobada', 'Aprobada'],
  ['rechazada', 'Rechazada'],
  ['ninguna', 'Sin solicitud'],
];

const ORDENES = [
  ['recientes', 'Más recientes primero'],
  ['antiguas', 'Más antiguas primero'],
  ['importe_desc', 'Mayor importe'],
  ['importe_asc', 'Menor importe'],
];

const FILTROS_INICIALES = {
  q: '', estado: '', pago: '', solicitud: '', incluye: '', orden: 'recientes',
  salidaDesde: '', salidaHasta: '', creadaDesde: '', creadaHasta: '',
};

// El ticket se puede ver mientras exista el pago hecho (aprobado o ya reembolsado)
const tieneTicket = (r) => ['aprobado', 'reembolsado'].includes(r.pago?.estado);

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
  const [seccion, setSeccion] = useState(params.get('seccion') === 'tickets' ? 'tickets' : 'reservaciones');
  const [pagina, setPagina] = useState(1);

  const [lista, setLista] = useState([]);
  const [filtros, setFiltros] = useState({
    ...FILTROS_INICIALES,
    solicitud: params.get('pendientes') === '1' ? 'pendiente' : '',
  });
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState({ notas: '', numeroPasajeros: 1, numeroOriginal: 1, acompanantes: [], acompanantesInicial: '[]' });
  const [msg, setMsg] = useState('');
  const [eventos, setEventos] = useState([]);
  const [eventoEnvio, setEventoEnvio] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [avisoEnvio, setAvisoEnvio] = useState(null); // { ok, texto }
  const [ticketDe, setTicketDe] = useState(null); // reservacion cuyo ticket se esta viendo

  const cambiar = (campo, valor) => setFiltros((f) => ({ ...f, [campo]: valor }));

  // Para ignorar respuestas viejas si llegan despues de una consulta mas reciente
  const consulta = useRef(0);
  const primeraVez = useRef(true);

  const cargar = async (f = filtros) => {
    const numero = ++consulta.current;
    const p = sinVacios({
      q: f.q.trim(),
      estado: f.estado,
      pago: f.pago,
      solicitud: f.solicitud,
      incluye: f.incluye,
      orden: f.orden === 'recientes' ? '' : f.orden,
      salidaDesde: inicioDia(f.salidaDesde),
      salidaHasta: finDia(f.salidaHasta),
      creadaDesde: inicioDia(f.creadaDesde),
      creadaHasta: finDia(f.creadaHasta),
    });
    try {
      const { data } = await api.get('/reservaciones', { params: p });
      if (numero !== consulta.current) return;
      setLista(data);
      setMsg('');
    } catch (err) {
      if (numero !== consulta.current) return;
      setMsg(`No se pudieron cargar las reservaciones: ${errorMsg(err)}`);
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
  }, [filtros.estado, filtros.pago, filtros.solicitud, filtros.incluye, filtros.orden,
    filtros.salidaDesde, filtros.salidaHasta, filtros.creadaDesde, filtros.creadaHasta]);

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

  // Si al actualizar la lista ya no existe la pagina actual (por ejemplo, la ultima quedo vacia), se retrocede
  useEffect(() => {
    const ultima = totalPaginas(lista.length);
    if (pagina > ultima) setPagina(ultima);
  }, [lista, pagina]);

  const visibles = lista.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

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
    const acompanantes = ajustarAcompanantes(r.acompanantes || [], r.numeroPasajeros);
    setForm({
      notas: r.notas,
      numeroPasajeros: r.numeroPasajeros,
      numeroOriginal: r.numeroPasajeros,
      acompanantes,
      acompanantesInicial: JSON.stringify(acompanantes),
    });
  };

  // Al cambiar el numero de pasajeros la lista de acompanantes se ajusta (se agregan vacios o se quitan los ultimos)
  const cambiarNumeroPasajeros = (valor) =>
    setForm((f) => ({ ...f, numeroPasajeros: valor, acompanantes: ajustarAcompanantes(f.acompanantes, Number(valor) || 1) }));

  const guardar = (id) =>
    ejecutar(async () => {
      const total = Number(form.numeroPasajeros);
      const cuerpo = { notas: form.notas, numeroPasajeros: total };
      // Los acompanantes se mandan solo si cambio el numero de pasajeros o se tocaron sus datos
      // (asi una reservacion anterior, sin esos datos, se puede seguir editando solo en notas)
      if (total !== form.numeroOriginal || JSON.stringify(form.acompanantes) !== form.acompanantesInicial) {
        cuerpo.acompanantes = form.acompanantes;
      }
      await api.put(`/reservaciones/${id}`, cuerpo);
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
      <h2>Administración de reservaciones y atención al cliente</h2>

      <div className="adm-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={seccion === 'reservaciones'}
          className={`adm-tab${seccion === 'reservaciones' ? ' adm-tab-activa' : ''}`}
          onClick={() => setSeccion('reservaciones')}
        >
          Reservaciones
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={seccion === 'tickets'}
          className={`adm-tab${seccion === 'tickets' ? ' adm-tab-activa' : ''}`}
          onClick={() => setSeccion('tickets')}
        >
          Tickets de atención al cliente
        </button>
      </div>

      {seccion === 'reservaciones' && (
        <>
          <div className="tarjeta adm-filtros">
            <div className="adm-filtros-grid">
              <div className="adm-campo adm-campo-ancho">
                <label>Buscar</label>
                <input
                  value={filtros.q}
                  onChange={(e) => cambiar('q', e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && buscar()}
                  placeholder="Folio, nombre o identificación del cliente"
                />
              </div>
              <div className="adm-campo">
                <label>Estado de la reservación</label>
                <select value={filtros.estado} onChange={(e) => cambiar('estado', e.target.value)}>
                  <option value="">Todos</option>
                  {ESTADOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              </div>
              <div className="adm-campo">
                <label>Estado del pago</label>
                <select value={filtros.pago} onChange={(e) => cambiar('pago', e.target.value)}>
                  <option value="">Todos</option>
                  {ESTADOS_PAGO.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              </div>
              <div className="adm-campo">
                <label>Solicitud de cancelación o reembolso</label>
                <select value={filtros.solicitud} onChange={(e) => cambiar('solicitud', e.target.value)}>
                  <option value="">Todas</option>
                  {SOLICITUDES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              </div>
              <div className="adm-campo">
                <label>Incluye</label>
                <select value={filtros.incluye} onChange={(e) => cambiar('incluye', e.target.value)}>
                  <option value="">Cualquiera</option>
                  <option value="tours">Tours</option>
                  <option value="evento">Evento</option>
                  <option value="sin">Sin tours ni evento</option>
                </select>
              </div>
              <div className="adm-campo">
                <label>Salida del viaje, desde</label>
                <input type="date" value={filtros.salidaDesde} onChange={(e) => cambiar('salidaDesde', e.target.value)} />
              </div>
              <div className="adm-campo">
                <label>Salida del viaje, hasta</label>
                <input type="date" value={filtros.salidaHasta} onChange={(e) => cambiar('salidaHasta', e.target.value)} />
              </div>
              <div className="adm-campo">
                <label>Reservada desde</label>
                <input type="date" value={filtros.creadaDesde} onChange={(e) => cambiar('creadaDesde', e.target.value)} />
              </div>
              <div className="adm-campo">
                <label>Reservada hasta</label>
                <input type="date" value={filtros.creadaHasta} onChange={(e) => cambiar('creadaHasta', e.target.value)} />
              </div>
              <div className="adm-campo">
                <label>Ordenar por</label>
                <select value={filtros.orden} onChange={(e) => cambiar('orden', e.target.value)}>
                  {ORDENES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              </div>
            </div>
            {(rangoInvalido(filtros.salidaDesde, filtros.salidaHasta) || rangoInvalido(filtros.creadaDesde, filtros.creadaHasta)) && (
              <p className="error">Una fecha "desde" es posterior a su fecha "hasta": no habrá resultados.</p>
            )}
            <div className="adm-acciones adm-filtros-botones">
              <Boton tipo="primario" icono="buscar" onClick={buscar}>Buscar</Boton>
              <Boton tipo="neutro" icono="rechazar" onClick={limpiar} disabled={filtrosActivos(filtros, FILTROS_INICIALES) === 0}>Limpiar filtros</Boton>
              <small className="adm-espera">
                {filtrosActivos(filtros, FILTROS_INICIALES) === 0
                  ? 'Sin filtros: se muestran las reservaciones más recientes.'
                  : `Filtros activos: ${filtrosActivos(filtros, FILTROS_INICIALES)}`}
              </small>
            </div>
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

          <table>
            <thead>
              <tr><th>Folio</th><th>Cliente</th><th>Viaje</th><th>Pasajeros</th><th>Importe</th><th>Estado</th><th>Solicitud</th><th>Acciones</th></tr>
            </thead>
            <tbody>
              {visibles.map((r) => (
                <Fragment key={r._id}>
                <tr>
                  <td>{r.folio}</td>
                  <td>{r.cliente?.nombreCompleto}</td>
                  <td>{r.viaje?.destino}<br /><small>{r.viaje && fecha(r.viaje.fechaSalida)} · {r.tipoCamarote}</small>
                    {r.cabinas?.length > 0 && <><br /><small>Cabinas: {r.cabinas.map((c) => c.numeroCabina).join(', ')}</small></>}
                    {r.evento?.idEvento && <><br /><small>Evento: {r.evento.nombre} ({r.evento.numPersonas} pers.)</small></>}
                    {r.tours?.length > 0 && <><br /><small>Tours: {r.tours.map((t) => t.nombre).join(', ')}</small></>}
                  </td>
                  <td>
                    {editando === r._id
                      ? <input type="number" min="1" value={form.numeroPasajeros} onChange={(e) => cambiarNumeroPasajeros(e.target.value)} />
                      : r.numeroPasajeros}
                    {editando !== r._id && r.numeroPasajeros > 1 && (r.acompanantes || []).length < r.numeroPasajeros - 1 && (
                      <><br /><small>Faltan datos de {r.numeroPasajeros - 1 - (r.acompanantes || []).length} pasajero(s)</small></>
                    )}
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
                      (r.estado === 'confirmada' || tieneTicket(r)) && (
                        <div className="adm-acciones">
                          {tieneTicket(r) && <Boton tipo="ticket" icono="ticket" onClick={() => setTicketDe(r)}>Ver ticket</Boton>}
                          {r.estado === 'confirmada' && (
                            <>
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
                            </>
                          )}
                        </div>
                      )
                    )}
                  </td>
                </tr>
                {editando === r._id && form.acompanantes.length > 0 && (
                  <tr>
                    <td colSpan={8}>
                      <strong>Datos de los demás pasajeros</strong>
                      <Acompanantes
                        valor={form.acompanantes}
                        onCambiar={(lista) => setForm((f) => ({ ...f, acompanantes: lista }))}
                        obligatorio={false}
                      />
                    </td>
                  </tr>
                )}
                </Fragment>
              ))}
            </tbody>
          </table>
          {lista.length === 0 && <p>No hay reservaciones{filtrosActivos(filtros, FILTROS_INICIALES) > 0 ? ' con esos filtros' : ''}.</p>}
          <Paginacion pagina={pagina} total={lista.length} onCambiar={setPagina} />
        </>
      )}

      {seccion === 'tickets' && <TicketsQuejas />}

      {ticketDe && (
        <TicketModal
          reservacion={ticketDe}
          titulo={`Ticket de la reservación ${ticketDe.folio}`}
          onCerrar={() => setTicketDe(null)}
        />
      )}
    </>
  );
}

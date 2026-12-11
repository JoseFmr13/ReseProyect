import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { moneda, fecha, errorMsg } from '../utils/format';
import './Clientes.css';

const vacio = { nombreCompleto: '', identificacion: '', telefono: '', email: '', domicilio: '' };

const ESTADOS = {
  pendiente_pago: 'Pendiente de pago',
  confirmada: 'Confirmada',
  check_in: 'Check in',
  cancelada: 'Cancelada',
  pago_rechazado: 'Pago rechazado',
};

const Svg = ({ children }) => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
       strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const IconoMas = () => <Svg><path d="M12 5v14M5 12h14" /></Svg>;
const IconoLapiz = () => <Svg><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></Svg>;
const IconoReservar = () => <Svg><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></Svg>;
const IconoLista = () => <Svg><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></Svg>;

// Ventana para crear o editar un cliente (sin crear reservacion)
function ClienteModal({ cliente, onCerrar, onGuardado }) {
  const editando = Boolean(cliente?._id);
  const [form, setForm] = useState(editando
    ? {
      nombreCompleto: cliente.nombreCompleto || '',
      identificacion: cliente.identificacion || '',
      telefono: cliente.telefono || '',
      email: cliente.email || '',
      domicilio: cliente.domicilio || '',
    }
    : vacio);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cambiar = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const enviar = async (e) => {
    e.preventDefault();
    setError('');
    setGuardando(true);
    try {
      const { data } = editando
        ? await api.put(`/clientes/${cliente._id}`, form)
        : await api.post('/clientes', form);
      onGuardado(data, editando);
    } catch (err) {
      setError(errorMsg(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="cl-fondo" onClick={onCerrar}>
      <form className="cl-modal" onClick={(e) => e.stopPropagation()} onSubmit={enviar} autoComplete="off">
        <h3>{editando ? 'Editar cliente' : 'Nuevo cliente'}</h3>
        {editando && <p className="cl-id">ID de cliente: {cliente.idCliente}</p>}

        <label>Nombre completo</label>
        <input name="nombreCompleto" value={form.nombreCompleto} onChange={cambiar} required />
        <label>Identificación (INE, pasaporte...)</label>
        <input name="identificacion" value={form.identificacion} onChange={cambiar} required />
        <label>Teléfono</label>
        <input name="telefono" value={form.telefono} onChange={cambiar} required />
        <label>Correo electrónico</label>
        <input type="email" name="email" value={form.email} onChange={cambiar} required />
        <label>Domicilio</label>
        <input name="domicilio" value={form.domicilio} onChange={cambiar} required />

        {error && <p className="error">{error}</p>}

        <div className="cl-modal-botones">
          <button type="button" className="cl-btn cl-btn-sec" onClick={onCerrar}>Cancelar</button>
          <button type="submit" className="cl-btn cl-btn-principal" disabled={guardando}>
            {guardando ? 'Guardando...' : editando ? 'Guardar cambios' : 'Crear cliente'}
          </button>
        </div>
      </form>
    </div>
  );
}

// Historial de reservaciones de un cliente
function HistorialReservaciones({ clienteId }) {
  const [lista, setLista] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/clientes/${clienteId}/reservaciones`)
      .then(({ data }) => setLista(data))
      .catch((err) => setError(errorMsg(err)));
  }, [clienteId]);

  if (error) return <p className="error">{error}</p>;
  if (!lista) return <p className="cl-vacio">Cargando reservaciones...</p>;
  if (lista.length === 0) return <p className="cl-vacio">Este cliente todavía no tiene reservaciones.</p>;

  return (
    <table className="cl-historial">
      <thead>
        <tr><th>Folio</th><th>Destino</th><th>Salida</th><th>Camarote</th><th>Pasajeros</th><th>Importe</th><th>Estado</th></tr>
      </thead>
      <tbody>
        {lista.map((r) => (
          <tr key={r._id}>
            <td>{r.folio}</td>
            <td>{r.viaje?.destino || '-'}</td>
            <td>{r.viaje?.fechaSalida ? fecha(r.viaje.fechaSalida) : '-'}</td>
            <td>{r.tipoCamarote}</td>
            <td>{r.numeroPasajeros}</td>
            <td>{moneda(r.importe)}</td>
            <td><span className={`cl-estado cl-estado-${r.estado}`}>{ESTADOS[r.estado] || r.estado}</span></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Clientes() {
  const [clientes, setClientes] = useState([]);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState(null); // { texto, cliente }
  const [modal, setModal] = useState(null); // null | {} (nuevo) | cliente (editar)
  const [abierto, setAbierto] = useState(null); // id del cliente con historial desplegado
  const navigate = useNavigate();

  const buscar = async (texto = q) => {
    try {
      const { data } = await api.get('/clientes', { params: { q: texto } });
      setClientes(data);
      setError('');
    } catch (err) {
      setError(errorMsg(err));
    }
  };

  useEffect(() => { buscar(''); }, []);

  // Abre la pantalla de reservaciones con los datos del cliente ya llenos
  const reservar = (c) => navigate('/reservaciones', { state: { cliente: c } });

  const guardado = (cliente, editando) => {
    setModal(null);
    setAviso({
      texto: editando
        ? `Los datos de ${cliente.nombreCompleto} se actualizaron.`
        : `Cliente ${cliente.nombreCompleto} creado con el ID ${cliente.idCliente}.`,
      cliente: editando ? null : cliente,
    });
    buscar();
  };

  return (
    <>
      <div className="cl-encabezado">
        <h2>Clientes</h2>
        <button className="cl-btn cl-btn-principal" onClick={() => setModal({})}>
          <IconoMas /> Nuevo cliente
        </button>
      </div>

      {aviso && (
        <div className="cl-aviso">
          <span>{aviso.texto}</span>
          {aviso.cliente && (
            <button className="cl-btn cl-btn-borde" onClick={() => reservar(aviso.cliente)}>Crear reservación</button>
          )}
          <button className="cl-btn cl-btn-texto" onClick={() => setAviso(null)}>Cerrar</button>
        </div>
      )}

      <form className="fila tarjeta" onSubmit={(e) => { e.preventDefault(); buscar(); }}>
        <input
          placeholder="Buscar por nombre, identificación, teléfono, correo o ID"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button type="submit" className="cl-btn cl-btn-principal">Buscar</button>
      </form>

      {error && <p className="error">{error}</p>}

      <table className="cl-tabla">
        <thead>
          <tr>
            <th>Cliente</th><th>Identificación</th><th>Contacto</th>
            <th className="cl-centro">Reservaciones</th><th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {clientes.length === 0 && !error && (
            <tr><td colSpan="5" className="cl-vacio">No hay clientes que mostrar.</td></tr>
          )}
          {clientes.map((c) => (
            <FilaCliente
              key={c._id}
              c={c}
              abierto={abierto === c._id}
              onHistorial={() => setAbierto(abierto === c._id ? null : c._id)}
              onEditar={() => setModal(c)}
              onReservar={() => reservar(c)}
            />
          ))}
        </tbody>
      </table>

      {modal && <ClienteModal cliente={modal} onCerrar={() => setModal(null)} onGuardado={guardado} />}
    </>
  );
}

function FilaCliente({ c, abierto, onHistorial, onEditar, onReservar }) {
  return (
    <>
      <tr>
        <td>
          <strong>{c.nombreCompleto}</strong>
          <div className="cl-id">{c.idCliente}</div>
        </td>
        <td>{c.identificacion}</td>
        <td>
          <div>{c.telefono}</div>
          <div className="cl-id">{c.email}</div>
        </td>
        <td className="cl-centro">
          <button className="cl-contador" onClick={onHistorial} title="Ver reservaciones del cliente">
            {c.totalReservaciones}
          </button>
          {c.totalReservaciones > 0 && c.reservacionesVigentes !== c.totalReservaciones && (
            <div className="cl-id">{c.reservacionesVigentes} vigente(s)</div>
          )}
        </td>
        <td>
          <div className="cl-acciones">
            <button className="cl-btn cl-btn-principal" onClick={onReservar}><IconoReservar /> Reservar</button>
            <button className="cl-btn cl-btn-borde" onClick={onEditar}><IconoLapiz /> Editar</button>
            <button className="cl-btn cl-btn-borde" onClick={onHistorial}>
              <IconoLista /> {abierto ? 'Ocultar' : 'Historial'}
            </button>
          </div>
        </td>
      </tr>
      {abierto && (
        <tr className="cl-fila-historial">
          <td colSpan="5">
            <div className="cl-panel-historial">
              <div className="cl-id">Domicilio: {c.domicilio}</div>
              <HistorialReservaciones clienteId={c._id} />
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

import { useEffect, useState } from 'react';
import { useSearchParams, useLocation } from 'react-router-dom';
import api from '../services/api';
import { fecha, moneda, errorMsg } from '../utils/format';
import Administracion from './Administracion';
import Calendario from '../components/Calendario';
import TicketModal from '../components/TicketModal';
import Acompanantes from '../components/Acompanantes';
import { ajustarAcompanantes } from '../utils/acompanantes';
import './ReservacionesUnificadas.css';

const INTERVALO_MS = 2500;
const MAX_INTENTOS = 48;

const IMAGEN_CRUCERO_HERO =
  'https://images.unsplash.com/photo-1548574505-5e239809ee19?auto=format&fit=crop&w=700&q=80';

const IMAGENES_DESTINO = {
  caribe: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=300&q=75',
  alaska: 'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=300&q=75',
  mediterraneo: 'https://images.unsplash.com/photo-1533105079780-92b9be482077?auto=format&fit=crop&w=300&q=75',
  pacifico: 'https://images.unsplash.com/photo-1519046904884-53103b34b206?auto=format&fit=crop&w=300&q=75',
};

const obtenerFotoDestino = (destino = '') => {
  const normalizado = destino
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const clave = Object.keys(IMAGENES_DESTINO).find((k) => normalizado.includes(k));
  return clave ? IMAGENES_DESTINO[clave] : IMAGEN_CRUCERO_HERO;
};

const fechaEvento = (f) => (f ? f.split('-').reverse().join('/') : '');

// Dia del viaje como AAAA-MM-DD en hora local (igual que la fecha que se muestra en pantalla)
const claveDia = (f) => {
  const d = new Date(f);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const diaLegible = (clave) => clave.split('-').reverse().join('/');
const agotado = (v) => v.camarotes.every((c) => c.disponibles === 0);
const manana = claveDia(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() + 1));

const vencimientoValido = (v) => {
  const m = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(v);
  if (!m) return false;
  const finDeMes = new Date(2000 + Number(m[2]), Number(m[1]), 0, 23, 59, 59);
  return finDeMes >= new Date();
};

const formatearVencimiento = (texto) => {
  const d = texto.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

const clienteInicial = {
  nombreCompleto: '',
  identificacion: '',
  telefono: '',
  email: '',
  domicilio: '',
};

export default function ReservacionesUnificadas({ vistaInicial = 'nueva' }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const vistaActual = searchParams.get('vista') || vistaInicial;
  const location = useLocation();

  // Datos del cliente
  const [clienteForm, setClienteForm] = useState(clienteInicial);
  // Cliente elegido en el directorio (boton Reservar de Clientes): sus datos llegan ya llenos
  const [clienteDirectorio, setClienteDirectorio] = useState(null);

  useEffect(() => {
    const c = location.state?.cliente;
    if (!c) return;
    setClienteForm({
      nombreCompleto: c.nombreCompleto || '',
      identificacion: c.identificacion || '',
      telefono: c.telefono || '',
      email: c.email || '',
      domicilio: c.domicilio || '',
    });
    setClienteDirectorio(c);
  }, []);

  // Catálogos y selección de viaje
  const [viajes, setViajes] = useState([]);
  const [viaje, setViaje] = useState(null);
  const [tipo, setTipo] = useState('');
  const [pasajeros, setPasajeros] = useState(1);
  // Datos de los pasajeros que viajan ademas del titular (uno menos que el numero de pasajeros)
  const [acompanantes, setAcompanantes] = useState([]);
  const [dia, setDia] = useState(''); // dia elegido en el calendario (AAAA-MM-DD); vacio = todas las fechas

  // Cabinas, eventos y tours
  const [cabinas, setCabinas] = useState([]);
  const [avisoCabinas, setAvisoCabinas] = useState('');
  const [cabinasSel, setCabinasSel] = useState(['']); // una casilla por cabina; se pueden agregar mas

  const [eventos, setEventos] = useState([]);
  const [avisoEventos, setAvisoEventos] = useState('');
  const [eventoId, setEventoId] = useState('');
  const [personasEvento, setPersonasEvento] = useState(1);
  const [requerimientos, setRequerimientos] = useState('');

  const [toursCat, setToursCat] = useState([]);
  const [avisoTours, setAvisoTours] = useState('');
  const [personasTourNuevo, setPersonasTourNuevo] = useState(1);
  const [toursSel, setToursSel] = useState([]);

  // Pago y términos
  const [metodoPago, setMetodoPago] = useState('tarjeta');
  const [tarjeta, setTarjeta] = useState('');
  const [vencimiento, setVencimiento] = useState('');
  const [cvv, setCvv] = useState('');
  const [titular, setTitular] = useState(null); // null = usar el nombre del cliente hasta que se escriba otro
  const [aceptoTerminos, setAceptoTerminos] = useState(true);

  // Estado de envío / banco
  const [cargando, setCargando] = useState(false);
  const [pendiente, setPendiente] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [ticketAbierto, setTicketAbierto] = useState(false);

  // Cargar viajes, eventos y tours al montar
  useEffect(() => {
    api.get('/viajes').then(({ data }) => {
      setViajes(data);
    });

    api.get('/eventos/catalogo')
      .then(({ data }) => setEventos(data))
      .catch((err) => setAvisoEventos(errorMsg(err)));

    api.get('/tours/catalogo')
      .then(({ data }) => setToursCat(data))
      .catch((err) => setAvisoTours(errorMsg(err)));
  }, []);

  // Cargar cabinas cuando cambia el viaje
  useEffect(() => {
    setCabinasSel(['']);
    setCabinas([]);
    setAvisoCabinas('');
    if (!viaje) return;
    api.get('/cabinas/catalogo', { params: { viajeId: viaje._id } })
      .then(({ data }) => setCabinas(data))
      .catch((err) => setAvisoCabinas(errorMsg(err)));
  }, [viaje]);

  // En cuanto el pago queda confirmado se muestra el ticket con los datos de la reservacion y del banco
  useEffect(() => {
    if (resultado?.ok) setTicketAbierto(true);
  }, [resultado]);

  // Polling mientras el banco confirma pagos pendientes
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
              msg: `El banco aún no confirma el pago. Folio ${data.folio}: revisa su estado en "Reservaciones registradas".`,
            });
          }
          return;
        }
        clearInterval(id);
        setPendiente(null);
        if (data.estado === 'pago_rechazado') {
          const motivo = data.pago?.motivoRechazo;
          setResultado({
            ok: false,
            msg: motivo ? `Pago rechazado por el banco: ${motivo}` : 'Pago rechazado por el banco',
          });
        } else {
          setResultado({ ok: true, reservacion: data });
        }
      } catch {
        // reintenta en el siguiente ciclo
      }
    }, INTERVALO_MS);
    return () => clearInterval(id);
  }, [pendiente]);

  // Cálculos en vivo para el resumen
  const camarote = viaje?.camarotes.find((c) => c.tipo === tipo);
  // Los pasajeros no se limitan a la capacidad de una cabina: se agregan mas cabinas al mismo precio por persona
  const maxPasajeros = viaje?.tarifas?.maxPasajeros ?? camarote?.capacidadPersonas ?? 6;
  const opcionesPasajeros = Array.from({ length: maxPasajeros }, (_, i) => i + 1);
  const opcionesAsistentes = Array.from({ length: Math.max(1, Number(pasajeros) || 1) }, (_, i) => i + 1);

  const evento = eventos.find((e) => e.idEvento === eventoId);
  const personasEv = Number(personasEvento) || 1;
  const totalEvento = evento ? evento.precio * personasEv : 0;

  const toursElegidos = toursSel
    .map((sel) => ({
      ...toursCat.find((t) => t.idTour === sel.idTour),
      numPersonas: Number(sel.numPersonas) || 1,
    }))
    .filter((t) => t.idTour);

  const totalTours = toursElegidos.reduce((suma, t) => suma + t.precio * t.numPersonas, 0);

  const delTipo = tipo
    ? cabinas.filter((c) => c.categoriaTipo.toLowerCase() === tipo.toLowerCase())
    : [];
  const hayCoincidencia = delTipo.length > 0;
  const cabinasMostradas = hayCoincidencia ? delTipo : cabinas;
  // Opciones de una casilla: las cabinas que no estan elegidas en otra casilla
  const opcionesCabina = (indice) =>
    cabinasMostradas.filter((c) => c.idCabina === cabinasSel[indice] || !cabinasSel.includes(c.idCabina));
  // Cabinas elegidas (sin casillas vacias) y su capacidad en conjunto
  const cabinasElegidas = cabinasSel
    .map((id) => cabinas.find((c) => c.idCabina === id))
    .filter(Boolean);
  const capacidadTotal = cabinasElegidas.length > 0
    ? cabinasElegidas.reduce((suma, c) => suma + c.capacidad, 0)
    : (camarote?.capacidadPersonas ?? 0);
  const faltanLugares = Math.max(0, Number(pasajeros || 1) - capacidadTotal);
  const capacidadCompleta = cabinasElegidas.length > 0 && faltanLugares === 0;
  // Una casilla vacia se bloquea si las otras cabinas ya cubren a todos los pasajeros
  const casillaBloqueada = (indice) =>
    !cabinasSel[indice] &&
    cabinasSel.reduce((suma, id, i) => (i === indice ? suma : suma + (cabinas.find((c) => c.idCabina === id)?.capacidad || 0)), 0) >=
      Number(pasajeros || 1);

  // Mismo precio por persona sin importar cuantas cabinas se agreguen
  const subtotalViaje = camarote ? camarote.precioPorPersona * Number(pasajeros || 1) : 0;
  const total = subtotalViaje + totalEvento + totalTours;
  const nombreTitular = (titular ?? clienteForm.nombreCompleto ?? '').trim();

  // Calendario: viajes del dia elegido y proximas fechas con lugar
  const noDisponible = (v) => v.reservado || agotado(v);
  const viajesMostrados = dia ? viajes.filter((v) => claveDia(v.fechaSalida) === dia) : [];
  const hayLugarEnElDia = viajesMostrados.some((v) => !noDisponible(v));
  // Una fecha reservada (ya la tomo otra reservacion) no se puede elegir
  const setReservados = new Set(viajes.filter((v) => v.reservado).map((v) => claveDia(v.fechaSalida)));
  const setConLugar = new Set(viajes.filter((v) => !noDisponible(v)).map((v) => claveDia(v.fechaSalida)));
  const setAgotados = new Set(viajes.filter((v) => agotado(v) && !v.reservado).map((v) => claveDia(v.fechaSalida)));
  const diasConLugar = [...setConLugar].sort().slice(0, 6);

  const elegirDia = (nuevo) => {
    setDia(nuevo);
    setViaje(null);
    setTipo('');
    setCabinasSel(['']);
  };

  const cambiarCliente = (e) =>
    setClienteForm({ ...clienteForm, [e.target.name]: e.target.value });

  const cambiarCabina = (indice, id) =>
    setCabinasSel((prev) => prev.map((c, i) => (i === indice ? id : c)));

  const agregarCabina = () => setCabinasSel((prev) => [...prev, '']);

  const quitarCabina = (indice) =>
    setCabinasSel((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== indice) : ['']));

  const cambiarPasajeros = (valor) => {
    const num = Number(valor) || 1;
    setPasajeros(num);
    setAcompanantes((prev) => ajustarAcompanantes(prev, num));
    setCabinasSel((prev) => prev.slice(0, Math.max(1, num))); // no mas cabinas que pasajeros
    if (Number(personasEvento) > num) setPersonasEvento(num);
    if (Number(personasTourNuevo) > num) setPersonasTourNuevo(num);
    setToursSel((prev) =>
      prev.map((t) => ({ ...t, numPersonas: Math.min(Number(t.numPersonas), num) }))
    );
  };

  const agregarTour = (id) => {
    if (!id || toursSel.some((t) => t.idTour === id)) return;
    const cant = Math.min(
      Math.max(1, Number(personasTourNuevo) || 1),
      Math.max(1, Number(pasajeros) || 1)
    );
    setToursSel([...toursSel, { idTour: id, numPersonas: cant }]);
  };

  const cambiarPersonasTour = (id, valor) =>
    setToursSel(toursSel.map((t) => (t.idTour === id ? { ...t, numPersonas: valor } : t)));

  const quitarTour = (id) => setToursSel(toursSel.filter((t) => t.idTour !== id));

  const limpiarFormulario = () => {
    setClienteForm(clienteInicial);
    setClienteDirectorio(null);
    setTipo('');
    setPasajeros(1);
    setAcompanantes([]);
    setCabinasSel(['']);
    setEventoId('');
    setPersonasEvento(1);
    setPersonasTourNuevo(1);
    setToursSel([]);
    setTarjeta('');
    setVencimiento('');
    setCvv('');
    setTitular(null);
    setResultado(null);
    setPendiente(null);
    setTicketAbierto(false);
  };

  const confirmarReservacion = async (e) => {
    e.preventDefault();
    setResultado(null);

    if (!viaje || !camarote) {
      setResultado({ ok: false, msg: 'Selecciona un viaje y un tipo de camarote antes de continuar.' });
      return;
    }
    if (cabinasMostradas.length > 0 && cabinasElegidas.length === 0) {
      setResultado({ ok: false, msg: 'Selecciona una cabina disponible.' });
      return;
    }
    if (faltanLugares > 0) {
      setResultado({
        ok: false,
        msg: `Las cabinas elegidas tienen lugar para ${capacidadTotal} persona(s). Agrega otra cabina para los ${pasajeros} pasajeros.`,
      });
      return;
    }
    if (!aceptoTerminos) {
      setResultado({ ok: false, msg: 'Debes aceptar los términos y condiciones.' });
      return;
    }
    if (metodoPago === 'tarjeta' && !nombreTitular) {
      setResultado({ ok: false, msg: 'Escribe el nombre del titular de la tarjeta.' });
      return;
    }
    if (metodoPago === 'tarjeta' && !vencimientoValido(vencimiento)) {
      setResultado({ ok: false, msg: 'Fecha de vencimiento inválida o tarjeta vencida (usa MM/AA).' });
      return;
    }

    setCargando(true);
    try {
      // 1. Registrar o recuperar cliente existente
      let clienteRegistrado;
      try {
        const { data } = await api.post('/clientes', clienteForm);
        clienteRegistrado = data;
      } catch (err) {
        if (err.response?.status === 409 && err.response.data?.cliente) {
          clienteRegistrado = err.response.data.cliente;
        } else {
          throw err;
        }
      }

      // 2. Crear reservación y procesar pago
      const payloadPago =
        metodoPago === 'tarjeta'
          ? {
              metodo: 'tarjeta',
              numeroTarjeta: tarjeta,
              nomCompleto: nombreTitular,
              vencimiento,
              cvv,
            }
          : {
              metodo: metodoPago,
              nomCompleto: clienteForm.nombreCompleto,
            };

      const { data } = await api.post('/reservaciones', {
        clienteId: clienteRegistrado._id,
        viajeId: viaje._id,
        tipoCamarote: tipo,
        idsCabinas: cabinasElegidas.map((c) => c.idCabina),
        numeroPasajeros: Number(pasajeros),
        acompanantes,
        pago: payloadPago,
        evento: evento
          ? {
              idEvento: evento.idEvento,
              numPersonas: personasEv,
              requerimientosEspeciales: requerimientos.trim(),
            }
          : undefined,
        tours: toursElegidos.map((t) => ({ idTour: t.idTour, numPersonas: t.numPersonas })),
      });

      if (data.estado === 'pendiente_pago') {
        setPendiente(data);
      } else {
        setResultado({ ok: true, reservacion: data });
      }
      setTarjeta('');
      setVencimiento('');
      setCvv('');
      setTitular(null);
    } catch (err) {
      setResultado({ ok: false, msg: errorMsg(err) });
    }
    setCargando(false);
  };

  const cambiarVista = (v) => {
    setSearchParams(v === 'nueva' ? {} : { vista: v });
  };

  return (
    <div className="ru-page">
      <div className="ru-topbar">
        <h1 className="ru-titulo">
          <span className="ru-titulo-icono">🚢</span>
          Reservación de Crucero
        </h1>

        <div className="ru-tabs">
          <button
            type="button"
            className={`ru-tab ${vistaActual === 'nueva' ? 'activa' : ''}`}
            onClick={() => cambiarVista('nueva')}
          >
            + Nueva reservación
          </button>
          <button
            type="button"
            className={`ru-tab ${vistaActual === 'lista' ? 'activa' : ''}`}
            onClick={() => cambiarVista('lista')}
          >
            Reservaciones registradas
          </button>
        </div>
      </div>

      {vistaActual === 'lista' ? (
        <div className="ru-lista-panel">
          <Administracion />
        </div>
      ) : (
        <div className="ru-grid">
          {/* COLUMNA IZQUIERDA: FORMULARIO UNIFICADO */}
          <form className="ru-form-panel" onSubmit={confirmarReservacion} autoComplete="off">
            {/* 1. Datos del Cliente */}
            <section className="ru-bloque">
              <div className="ru-bloque-header">  Datos del Cliente</div>
              <div className="ru-bloque-body">
                {clienteDirectorio && (
                  <p style={{ margin: '0 0 12px', color: '#33475b', fontSize: 14 }}>
                    Datos cargados del cliente {clienteDirectorio.idCliente}. Si cambias la identificación
                    se registrará como otro cliente; para corregir sus datos usa Editar en Clientes.
                  </p>
                )}
                <div className="ru-row-3">
                  <div className="ru-field">
                    <label>Nombre completo <span>*</span></label>
                    <input
                      name="nombreCompleto"
                      placeholder="Ej. Andrea Lara Cortez"
                      value={clienteForm.nombreCompleto}
                      onChange={cambiarCliente}
                      required
                    />
                  </div>
                  <div className="ru-field">
                    <label>Identificación (INE, pasaporte, ..) <span>*</span></label>
                    <input
                      name="identificacion"
                      placeholder="Ej. 123456789"
                      value={clienteForm.identificacion}
                      onChange={cambiarCliente}
                      required
                    />
                  </div>
                  <div className="ru-field">
                    <label>Teléfono <span>*</span></label>
                    <input
                      name="telefono"
                      placeholder="Ej. 8112345678"
                      value={clienteForm.telefono}
                      onChange={cambiarCliente}
                      required
                    />
                  </div>
                </div>

                <div className="ru-row-2">
                  <div className="ru-field">
                    <label>Correo electrónico <span>*</span></label>
                    <input
                      type="email"
                      name="email"
                      placeholder="ejemplo@correo.com"
                      value={clienteForm.email}
                      onChange={cambiarCliente}
                      required
                    />
                  </div>
                  <div className="ru-field">
                    <label>Domicilio <span>*</span></label>
                    <input
                      name="domicilio"
                      placeholder="Calle, número, colonia..."
                      value={clienteForm.domicilio}
                      onChange={cambiarCliente}
                      required
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* 2. Selecciona tu viaje */}
            <section className="ru-bloque">
              <div className="ru-bloque-header"> Selecciona tu viaje</div>
              <div className="ru-bloque-body">
                <div>
                  <strong style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>Día de la reservación (fecha de salida)</strong>
                  <Calendario value={dia} onChange={elegirDia} conLugar={setConLugar} agotados={setAgotados} reservados={setReservados} soloDia={6} min={manana} />
                  {dia && !hayLugarEnElDia && (
                    <div className="ru-alerta error" style={{ marginTop: 8 }}>
                      Sin disponibilidad para el {diaLegible(dia)}.
                      {diasConLugar.length > 0 && (
                        <>
                          {' '}Fechas con lugar:{' '}
                          {diasConLugar.map((d) => (
                            <button
                              type="button"
                              key={d}
                              onClick={() => elegirDia(d)}
                              style={{ marginLeft: 6 }}
                            >
                              {diaLegible(d)}
                            </button>
                          ))}
                        </>
                      )}
                    </div>
                  )}
                </div>

                {!dia && (
                  <div className="ru-alerta info" style={{ marginTop: 8 }}>
                    Elige un día en el calendario para ver los viajes disponibles.
                  </div>
                )}

                <div className="ru-viajes-grid">
                  {viajesMostrados.map((v) => {
                    const activo = viaje?._id === v._id;
                    return (
                      <div
                        key={v._id}
                        className={`ru-viaje-card ${activo ? 'seleccionado' : ''}`}
                        style={noDisponible(v) ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}
                        onClick={() => {
                          if (noDisponible(v)) return;
                          setViaje(v);
                          setTipo('');
                          setCabinasSel(['']);
                        }}
                      >
                        <span className="ru-radio-dot" />
                        <img
                          src={obtenerFotoDestino(v.destino)}
                          alt={v.destino}
                          className="ru-viaje-thumb"
                        />
                        <div className="ru-viaje-info">
                          <strong>{v.destino}</strong>
                          <div>Salida: {fecha(v.fechaSalida)}</div>
                          <div>Duración: {v.duracionDias} días</div>
                          {v.reservado && <div><strong>Ya está reservada</strong></div>}
                          {!v.reservado && agotado(v) && <div><strong>Sin disponibilidad</strong></div>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 3. Selecciona tu camarote (solo 3 campos) */}
            <section className="ru-bloque">
              <div className="ru-bloque-header"> Selecciona tu camarote</div>
              <div className="ru-bloque-body">
                <div className="ru-row-3">
                  <div className="ru-field">
                    <label>Tipo de camarote <span>*</span></label>
                    <select
                      value={tipo}
                      onChange={(e) => {
                        setTipo(e.target.value);
                        setCabinasSel(['']);
                      }}
                      required
                    >
                      <option value="">-- Selecciona --</option>
                      {viaje?.camarotes.map((c) => (
                        <option key={c.tipo} value={c.tipo} disabled={c.disponibles === 0}>
                          {c.tipo} ({moneda(c.precioPorPersona)}/pers · cap. {c.capacidadPersonas} · {c.disponibles} disp.)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="ru-field">
                    <label>Número de pasajeros <span>*</span></label>
                    <select
                      value={pasajeros}
                      onChange={(e) => cambiarPasajeros(e.target.value)}
                      required
                    >
                      {opcionesPasajeros.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="ru-field">
                    <label>Cabina 1 <span>*</span></label>
                    <select
                      value={cabinasSel[0] || ''}
                      onChange={(e) => cambiarCabina(0, e.target.value)}
                      disabled={cabinasMostradas.length === 0 || casillaBloqueada(0)}
                    >
                      <option value="">-- Selecciona una cabina --</option>
                      {opcionesCabina(0).map((c) => (
                        <option key={c.idCabina} value={c.idCabina}>
                          Cabina {c.numeroCabina} · {c.categoriaTipo} (cap. {c.capacidad})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {cabinasMostradas.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
                    {cabinasSel.slice(1).map((id, i) => (
                      <div
                        key={i + 1}
                        style={{
                          flex: '1 1 240px',
                          maxWidth: 360,
                          border: '1px solid #bdd6f7',
                          borderRadius: 10,
                          padding: '10px 12px',
                          background: '#ffffff',
                          display: 'grid',
                          gap: 6,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong style={{ color: '#163258', fontSize: 13.5 }}>Cabina {i + 2}</strong>
                          <button
                            type="button"
                            onClick={() => quitarCabina(i + 1)}
                            style={{
                              background: '#d93025',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: 6,
                              padding: '3px 10px',
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            Quitar
                          </button>
                        </div>
                        <div className="ru-field">
                          <select value={id} onChange={(e) => cambiarCabina(i + 1, e.target.value)} disabled={casillaBloqueada(i + 1)}>
                            <option value="">-- Selecciona una cabina --</option>
                            {opcionesCabina(i + 1).map((c) => (
                              <option key={c.idCabina} value={c.idCabina}>
                                Cabina {c.numeroCabina} · {c.categoriaTipo} (cap. {c.capacidad})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={agregarCabina}
                      disabled={
                        capacidadCompleta ||
                        cabinasSel.includes('') ||
                        cabinasSel.length >= Number(pasajeros || 1) ||
                        cabinasSel.length >= cabinasMostradas.length
                      }
                      style={{
                        background: '#ffffff',
                        color: '#0d2b52',
                        border: '2px solid #153e73',
                        borderRadius: 10,
                        padding: '10px 20px',
                        fontSize: 14,
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      + Agregar cabina
                    </button>
                  </div>
                )}

                {capacidadCompleta && (
                  <span className="ru-hint">
                    Capacidad completa: las cabinas elegidas tienen lugar para los {pasajeros} pasajeros.
                  </span>
                )}

                {camarote && faltanLugares > 0 && (
                  <span className="ru-hint">
                    Las cabinas elegidas tienen lugar para {capacidadTotal} persona(s). Agrega otra cabina para las{' '}
                    {faltanLugares} restante(s); el precio por persona es el mismo.
                  </span>
                )}

                {avisoCabinas && (
                  <span className="ru-hint">
                    Catálogo de cabinas no disponible ({avisoCabinas}). Puedes continuar sin cabina.
                  </span>
                )}
              </div>
            </section>

            {/* Pasajeros: el titular es el cliente; aqui van los demas */}
            {Number(pasajeros) > 1 && (
              <section className="ru-bloque">
                <div className="ru-bloque-header">Datos de los demás pasajeros</div>
                <div className="ru-bloque-body">
                  <p className="acomp-nota">
                    El titular es el cliente registrado arriba. Captura a los otros {Number(pasajeros) - 1} pasajero(s):
                    estos datos se envían a Check In.
                  </p>
                  <Acompanantes valor={acompanantes} onCambiar={setAcompanantes} />
                </div>
              </section>
            )}

            {/* 4. Eventos y Tours (opcional) - Bloque separado */}
            <section className="ru-bloque">
              <div className="ru-bloque-header"> Eventos y Tours (opcional)</div>
              <div className="ru-bloque-body">
                <div className="ru-row-4">
                  <div className="ru-field">
                    <label>📅 Evento a bordo (opcional)</label>
                    <select
                      value={eventoId}
                      onChange={(e) => {
                        setEventoId(e.target.value);
                        setPersonasEvento(Math.min(Number(personasEvento) || 1, Number(pasajeros) || 1));
                        setRequerimientos('');
                      }}
                    >
                      <option value="">Sin evento</option>
                      {eventos.map((ev) => (
                        <option key={ev.idEvento} value={ev.idEvento}>
                          {ev.nombre} · {fechaEvento(ev.fecha)} ({moneda(ev.precio)}/pers)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="ru-field">
                    <label>¿Cuántas personas?</label>
                    <select
                      value={personasEvento}
                      onChange={(e) => setPersonasEvento(Number(e.target.value))}
                      disabled={!eventoId}
                    >
                      {opcionesAsistentes.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="ru-field">
                    <label>📍 Tour (opcional, puedes agregar varios)</label>
                    <select value="" onChange={(e) => agregarTour(e.target.value)}>
                      <option value="">-- Selecciona un tour --</option>
                      {toursCat
                        .filter((t) => !toursSel.some((sel) => sel.idTour === t.idTour))
                        .map((t) => (
                          <option key={t.idTour} value={t.idTour}>
                            {t.nombre} · {fechaEvento(t.fecha)} ({moneda(t.precio)}/pers)
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="ru-field">
                    <label>¿Cuántas personas?</label>
                    <select
                      value={personasTourNuevo}
                      onChange={(e) => setPersonasTourNuevo(Number(e.target.value))}
                    >
                      {opcionesAsistentes.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {evento && (
                  <div className="ru-field">
                    <label>Requerimientos especiales para el evento (opcional)</label>
                    <input
                      maxLength={200}
                      placeholder="Dieta, movilidad, alergias..."
                      value={requerimientos}
                      onChange={(e) => setRequerimientos(e.target.value)}
                    />
                  </div>
                )}

                {toursElegidos.length > 0 && (
                  <div className="ru-tours-lista">
                    {toursElegidos.map((t) => (
                      <div key={t.idTour} className="ru-tour-chip">
                        <span>
                          <strong>{t.nombre}</strong> ({moneda(t.precio)} c/u)
                        </span>
                        <input
                          type="number"
                          min="1"
                          max={pasajeros}
                          value={toursSel.find((s) => s.idTour === t.idTour)?.numPersonas || 1}
                          onChange={(e) => cambiarPersonasTour(t.idTour, e.target.value)}
                          title="Personas en este tour"
                        />
                        <button type="button" onClick={() => quitarTour(t.idTour)}>
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {(avisoEventos || avisoTours) && (
                  <span className="ru-hint">
                    {avisoEventos && `Eventos: ${avisoEventos}. `}
                    {avisoTours && `Tours: ${avisoTours}.`}
                  </span>
                )}
              </div>
            </section>

            {/* 5. Método de pago */}
            <section className="ru-bloque">
              <div className="ru-bloque-header"> Método de pago</div>
              <div className="ru-bloque-body">
                <div className="ru-metodos-row">
                  <div
                    className={`ru-metodo-opcion ${metodoPago === 'tarjeta' ? 'activo' : ''}`}
                    onClick={() => setMetodoPago('tarjeta')}
                  >
                    <span className="ru-radio-dot" />
                    <span>💳 Tarjeta de crédito</span>
                  </div>

                  <div
                    className={`ru-metodo-opcion ${metodoPago === 'paypal' ? 'activo' : ''}`}
                    onClick={() => setMetodoPago('paypal')}
                  >
                    <span className="ru-radio-dot" />
                    <span>🅿️ PayPal</span>
                  </div>

                  <div
                    className={`ru-metodo-opcion ${metodoPago === 'transferencia' ? 'activo' : ''}`}
                    onClick={() => setMetodoPago('transferencia')}
                  >
                    <span className="ru-radio-dot" />
                    <span>🏛️ Transferencia bancaria</span>
                  </div>
                </div>

                {metodoPago === 'tarjeta' ? (
                  <>
                  <div className="ru-field" style={{ marginBottom: 12 }}>
                    <label>Nombre del titular de la cuenta <span>*</span></label>
                    <input
                      placeholder="Como aparece en la tarjeta"
                      value={titular ?? clienteForm.nombreCompleto ?? ''}
                      onChange={(e) => setTitular(e.target.value)}
                      required
                    />
                  </div>
                  <div className="ru-row-3">
                    <div className="ru-field">
                      <label>Número de tarjeta <span>*</span></label>
                      <input
                        placeholder="1234 5678 9012 3456"
                        inputMode="numeric"
                        value={tarjeta}
                        onChange={(e) => setTarjeta(e.target.value)}
                        required
                      />
                    </div>
                    <div className="ru-field">
                      <label>Fecha de vencimiento <span>*</span></label>
                      <input
                        placeholder="MM/AA"
                        inputMode="numeric"
                        maxLength={5}
                        value={vencimiento}
                        onChange={(e) => setVencimiento(formatearVencimiento(e.target.value))}
                        required
                      />
                    </div>
                    <div className="ru-field">
                      <label>CVV <span>*</span></label>
                      <input
                        type="password"
                        placeholder="123"
                        inputMode="numeric"
                        maxLength={4}
                        value={cvv}
                        onChange={(e) => setCvv(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  </>
                ) : (
                  <span className="ru-hint">
                    Se generará la referencia de {metodoPago === 'paypal' ? 'PayPal' : 'transferencia SPEI'} a nombre de{' '}
                    <strong>{clienteForm.nombreCompleto || 'el titular'}</strong> al confirmar.
                  </span>
                )}
              </div>
            </section>

            {/* Mensajes de estado o resultado */}
            {pendiente && (
              <div className="ru-alerta info">
                ⏳ Esperando confirmación del banco para el folio <strong>{pendiente.folio}</strong>... No cierres esta ventana.
              </div>
            )}

            {resultado && !resultado.ok && (
              <div className="ru-alerta error">{resultado.msg}</div>
            )}

            {resultado?.ok && (
              <div className="ru-alerta exito">
                ✅ <strong>¡Reservación confirmada!</strong> Folio: <strong>{resultado.reservacion.folio}</strong> · Monto:{' '}
                <strong>{moneda(resultado.reservacion.importe)}</strong>{' '}
                <button
                  type="button"
                  onClick={() => setTicketAbierto(true)}
                  style={{ marginLeft: 10, padding: '4px 12px', borderRadius: 6, border: '1px solid #137333', background: '#ffffff', color: '#137333', fontWeight: 600, cursor: 'pointer' }}
                >
                  Ver ticket
                </button>
                <button
                  type="button"
                  onClick={limpiarFormulario}
                  style={{ marginLeft: 8, padding: '4px 10px', borderRadius: 6, border: 'none', background: '#137333', color: '#fff', cursor: 'pointer' }}
                >
                  Nueva reservación
                </button>
              </div>
            )}

            {/* Pie: Términos y botón Confirmar */}
            <div className="ru-footer-acciones">
              <label className="ru-terminos">
                <input
                  type="checkbox"
                  checked={aceptoTerminos}
                  onChange={(e) => setAceptoTerminos(e.target.checked)}
                />
                Acepto los términos y condiciones
              </label>

              <button type="submit" className="ru-btn-confirmar" disabled={cargando || Boolean(pendiente)}>
                {cargando ? 'Procesando...' : 'Confirmar reservación ›'}
              </button>
            </div>
          </form>

          {/* COLUMNA DERECHA: RESUMEN EN VIVO */}
          <aside className="ru-resumen-card">
            <img src={IMAGEN_CRUCERO_HERO} alt="Crucero" className="ru-resumen-hero" />
            <div className="ru-resumen-header">Resumen de tu reservación</div>

            <div className="ru-resumen-body">
              <div className="ru-resumen-item">
                <span className="ru-resumen-ico">👤</span>
                <div>
                  <strong>Cliente:</strong>
                  <span>{clienteForm.nombreCompleto.trim() || 'Sin especificar'}</span>
                </div>
              </div>

              <div className="ru-resumen-item">
                <span className="ru-resumen-ico">🚢</span>
                <div>
                  <strong>Viaje:</strong>
                  {viaje ? (
                    <span>
                      {viaje.destino}
                      <br />
                      Salida: {fecha(viaje.fechaSalida)} • {viaje.duracionDias} días
                    </span>
                  ) : (
                    <span>Sin seleccionar</span>
                  )}
                </div>
              </div>

              <div className="ru-resumen-item">
                <span className="ru-resumen-ico">🛏️</span>
                <div>
                  <strong>Camarote:</strong>
                  <span>
                    {tipo || 'Sin seleccionar'}
                    <br />
                    {pasajeros} {Number(pasajeros) === 1 ? 'pasajero' : 'pasajeros'}
                    {cabinasElegidas.length > 0
                      ? ` · ${cabinasElegidas.length === 1 ? 'Cabina' : 'Cabinas'} ${cabinasElegidas.map((c) => c.numeroCabina).join(', ')}`
                      : ''}
                  </span>
                </div>
              </div>

              <div className="ru-resumen-item">
                <span className="ru-resumen-ico">⭐</span>
                <div>
                  <strong>Evento a bordo:</strong>
                  <span>{evento ? `${evento.nombre} (${personasEv} pers.)` : 'Sin evento'}</span>
                </div>
              </div>

              <div className="ru-resumen-item">
                <span className="ru-resumen-ico">📍</span>
                <div>
                  <strong>Tour:</strong>
                  <span>
                    {toursElegidos.length > 0
                      ? toursElegidos.map((t) => t.nombre).join(', ')
                      : 'Sin tour'}
                  </span>
                </div>
              </div>

              <div className="ru-resumen-total">
                <span>Total:</span>
                <strong>{moneda(total)} MXN</strong>
              </div>
            </div>
          </aside>
        </div>
      )}

      {ticketAbierto && resultado?.ok && (
        <TicketModal
          reservacion={resultado.reservacion}
          onCerrar={() => setTicketAbierto(false)}
          onNueva={limpiarFormulario}
        />
      )}
    </div>
  );
}
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { fecha, moneda, errorMsg } from '../utils/format';
import Administracion from './Administracion';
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

  // Datos del cliente
  const [clienteForm, setClienteForm] = useState(clienteInicial);

  // Catálogos y selección de viaje
  const [viajes, setViajes] = useState([]);
  const [viaje, setViaje] = useState(null);
  const [tipo, setTipo] = useState('');
  const [pasajeros, setPasajeros] = useState(1);

  // Cabinas, eventos y tours
  const [cabinas, setCabinas] = useState([]);
  const [avisoCabinas, setAvisoCabinas] = useState('');
  const [cabinaId, setCabinaId] = useState('');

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
  const [aceptoTerminos, setAceptoTerminos] = useState(true);

  // Estado de envío / banco
  const [cargando, setCargando] = useState(false);
  const [pendiente, setPendiente] = useState(null);
  const [resultado, setResultado] = useState(null);

  // Cargar viajes, eventos y tours al montar
  useEffect(() => {
    api.get('/viajes').then(({ data }) => {
      setViajes(data);
      if (data.length > 0) setViaje(data[0]);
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
    setCabinaId('');
    setCabinas([]);
    setAvisoCabinas('');
    if (!viaje) return;
    api.get('/cabinas/catalogo', { params: { viajeId: viaje._id } })
      .then(({ data }) => setCabinas(data))
      .catch((err) => setAvisoCabinas(errorMsg(err)));
  }, [viaje]);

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
  const maxPasajerosCamarote = camarote?.capacidadPersonas || 6;
  const opcionesPasajeros = Array.from({ length: maxPasajerosCamarote }, (_, i) => i + 1);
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
  const total = camarote
    ? camarote.precioPorPersona * Number(pasajeros || 1) + totalEvento + totalTours
    : totalEvento + totalTours;

  const delTipo = tipo
    ? cabinas.filter((c) => c.categoriaTipo.toLowerCase() === tipo.toLowerCase())
    : [];
  const hayCoincidencia = delTipo.length > 0;
  const cabinasMostradas = hayCoincidencia ? delTipo : cabinas;
  const cabina = cabinas.find((c) => c.idCabina === cabinaId);

  const cambiarCliente = (e) =>
    setClienteForm({ ...clienteForm, [e.target.name]: e.target.value });

  const cambiarPasajeros = (valor) => {
    const num = Number(valor) || 1;
    setPasajeros(num);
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
    setTipo('');
    setPasajeros(1);
    setCabinaId('');
    setEventoId('');
    setPersonasEvento(1);
    setPersonasTourNuevo(1);
    setToursSel([]);
    setTarjeta('');
    setVencimiento('');
    setCvv('');
    setResultado(null);
    setPendiente(null);
  };

  const confirmarReservacion = async (e) => {
    e.preventDefault();
    setResultado(null);

    if (!viaje || !camarote) {
      setResultado({ ok: false, msg: 'Selecciona un viaje y un tipo de camarote antes de continuar.' });
      return;
    }
    if (cabinasMostradas.length > 0 && !cabina) {
      setResultado({ ok: false, msg: 'Selecciona una cabina disponible.' });
      return;
    }
    if (!aceptoTerminos) {
      setResultado({ ok: false, msg: 'Debes aceptar los términos y condiciones.' });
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
              nomCompleto: clienteForm.nombreCompleto,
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
        idCabina: cabina?.idCabina,
        numeroPasajeros: Number(pasajeros),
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
                <div className="ru-viajes-grid">
                  {viajes.map((v) => {
                    const activo = viaje?._id === v._id;
                    return (
                      <div
                        key={v._id}
                        className={`ru-viaje-card ${activo ? 'seleccionado' : ''}`}
                        onClick={() => {
                          setViaje(v);
                          setTipo('');
                          setCabinaId('');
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
                        setCabinaId('');
                      }}
                      required
                    >
                      <option value="">-- Selecciona --</option>
                      {viaje?.camarotes.map((c) => (
                        <option key={c.tipo} value={c.tipo} disabled={c.disponibles === 0}>
                          {c.tipo} ({moneda(c.precioPorPersona)}/pers · {c.disponibles} disp.)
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
                    <label>Cabina <span>*</span></label>
                    <select
                      value={cabinaId}
                      onChange={(e) => setCabinaId(e.target.value)}
                      disabled={cabinasMostradas.length === 0}
                    >
                      <option value="">-- Selecciona una cabina --</option>
                      {cabinasMostradas.map((c) => (
                        <option key={c.idCabina} value={c.idCabina} disabled={c.capacidad < Number(pasajeros)}>
                          Cabina {c.numeroCabina} · {c.categoriaTipo} (cap. {c.capacidad})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {avisoCabinas && (
                  <span className="ru-hint">
                    Catálogo de cabinas no disponible ({avisoCabinas}). Puedes continuar sin cabina.
                  </span>
                )}
              </div>
            </section>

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
                  onClick={limpiarFormulario}
                  style={{ marginLeft: 10, padding: '4px 10px', borderRadius: 6, border: 'none', background: '#137333', color: '#fff', cursor: 'pointer' }}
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
                    {cabina ? ` · Cabina ${cabina.numeroCabina}` : ''}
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
    </div>
  );
}
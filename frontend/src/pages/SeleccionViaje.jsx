import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useReserva } from '../context/ReservaContext';
import { fecha, moneda, errorMsg } from '../utils/format';

// Las fechas de Eventos vienen como AAAA-MM-DD: se muestran tal cual, sin pasar por zona horaria
const fechaEvento = (f) => (f ? f.split('-').reverse().join('/') : '');

export default function SeleccionViaje() {
  const { cliente, setSeleccion } = useReserva();
  const navigate = useNavigate();
  const [viajes, setViajes] = useState([]);
  const [destino, setDestino] = useState('');
  const [viaje, setViaje] = useState(null);
  const [tipo, setTipo] = useState('');
  const [pasajeros, setPasajeros] = useState(1);
  const [eventos, setEventos] = useState([]);
  const [avisoEventos, setAvisoEventos] = useState('');
  const [eventoId, setEventoId] = useState('');
  const [personasEvento, setPersonasEvento] = useState(1);
  const [requerimientos, setRequerimientos] = useState('');
  const [toursCat, setToursCat] = useState([]);
  const [avisoTours, setAvisoTours] = useState('');
  const [toursSel, setToursSel] = useState([]); // [{ idTour, numPersonas }]
  const [cabinas, setCabinas] = useState([]);
  const [avisoCabinas, setAvisoCabinas] = useState('');
  const [cabinaId, setCabinaId] = useState('');

  const cargar = async () => {
    const { data } = await api.get('/viajes', { params: { destino } });
    setViajes(data);
  };

  useEffect(() => { cargar(); }, []);

  // Catalogo de eventos que publica el equipo de Eventos (si falla, se puede reservar sin evento)
  useEffect(() => {
    api.get('/eventos/catalogo')
      .then(({ data }) => setEventos(data))
      .catch((err) => setAvisoEventos(errorMsg(err)));
  }, []);

  // Catalogo de tours que publica el equipo de Tours (si falla, se puede reservar sin tours)
  useEffect(() => {
    api.get('/tours/catalogo')
      .then(({ data }) => setToursCat(data))
      .catch((err) => setAvisoTours(errorMsg(err)));
  }, []);

  // Cabinas disponibles del equipo de Cabinas para el viaje elegido (si falla, se puede reservar sin cabina)
  useEffect(() => {
    setCabinaId('');
    setCabinas([]);
    setAvisoCabinas('');
    if (!viaje) return;
    api.get('/cabinas/catalogo', { params: { viajeId: viaje._id } })
      .then(({ data }) => setCabinas(data))
      .catch((err) => setAvisoCabinas(errorMsg(err)));
  }, [viaje]);

  if (!cliente) return <Navigate to="/reservacion/cliente" replace />;

  const camarote = viaje?.camarotes.find((c) => c.tipo === tipo);
  const evento = eventos.find((e) => e.idEvento === eventoId);
  const personas = Number(personasEvento);
  const totalEvento = evento ? evento.precio * personas : 0;
  const toursElegidos = toursSel
    .map((sel) => ({ ...toursCat.find((t) => t.idTour === sel.idTour), numPersonas: Number(sel.numPersonas) }))
    .filter((t) => t.idTour);
  const totalTours = toursElegidos.reduce((suma, t) => suma + t.precio * t.numPersonas, 0);
  const total = camarote ? camarote.precioPorPersona * pasajeros + totalEvento + totalTours : 0;
  const eventoValido = !evento || (Number.isInteger(personas) && personas >= 1 && personas <= Number(pasajeros));
  const toursValidos = toursElegidos.every((t) => Number.isInteger(t.numPersonas) && t.numPersonas >= 1 && t.numPersonas <= Number(pasajeros));
  // Cabinas libres de la categoria del camarote elegido; si ninguna coincide, se muestran todas
  const delTipo = tipo ? cabinas.filter((c) => c.categoriaTipo.toLowerCase() === tipo.toLowerCase()) : [];
  const hayCoincidencia = delTipo.length > 0;
  const cabinasMostradas = hayCoincidencia ? delTipo : cabinas;
  const cabina = cabinas.find((c) => c.idCabina === cabinaId);
  // Si hay cabinas para ofrecer, el cliente debe elegir una; si el catalogo falla o esta vacio, se puede seguir sin cabina
  const cabinaValida = cabinasMostradas.length === 0 || (cabina && cabina.capacidad >= Number(pasajeros));
  const valido = camarote && camarote.disponibles > 0 && pasajeros >= 1
    && pasajeros <= camarote.capacidadPersonas && eventoValido && toursValidos && cabinaValida;

  const agregarTour = (id) => {
    if (!id || toursSel.some((t) => t.idTour === id)) return;
    setToursSel([...toursSel, { idTour: id, numPersonas: Number(pasajeros) || 1 }]);
  };
  const cambiarPersonasTour = (id, valor) =>
    setToursSel(toursSel.map((t) => (t.idTour === id ? { ...t, numPersonas: valor } : t)));
  const quitarTour = (id) => setToursSel(toursSel.filter((t) => t.idTour !== id));

  const elegirEvento = (id) => {
    setEventoId(id);
    setPersonasEvento(Number(pasajeros) || 1);
    setRequerimientos('');
  };

  const continuar = () => {
    setSeleccion({
      viaje,
      tipoCamarote: tipo,
      cabina: cabina
        ? {
            idCabina: cabina.idCabina,
            numeroCabina: cabina.numeroCabina,
            categoriaTipo: cabina.categoriaTipo,
            capacidad: cabina.capacidad,
          }
        : null,
      numeroPasajeros: Number(pasajeros),
      evento: evento
        ? {
            idEvento: evento.idEvento,
            nombre: evento.nombre,
            fecha: evento.fecha,
            horaInicio: evento.horaInicio,
            precio: evento.precio,
            puntoReunion: evento.puntoReunion,
            numPersonas: personas,
            requerimientosEspeciales: requerimientos.trim(),
          }
        : null,
      tours: toursElegidos.map((t) => ({
        idTour: t.idTour,
        nombre: t.nombre,
        fecha: t.fecha,
        horaInicio: t.horaInicio,
        precio: t.precio,
        puntoReunion: t.puntoReunion,
        numPersonas: t.numPersonas,
      })),
    });
    navigate('/reservacion/pago');
  };

  return (
    <>
      <h2>Selección de viaje y camarote</h2>
      <p>Cliente: <strong>{cliente.nombreCompleto}</strong></p>

      <div className="fila tarjeta">
        <input placeholder="Filtrar por destino" value={destino} onChange={(e) => setDestino(e.target.value)} />
        <button onClick={cargar}>Buscar</button>
      </div>

      {viajes.map((v) => (
        <div
          key={v._id}
          className={`opcion-viaje ${viaje?._id === v._id ? 'activa' : ''}`}
          onClick={() => { setViaje(v); setTipo(''); }}
        >
          <strong>{v.destino}</strong> · Salida: {fecha(v.fechaSalida)} · Duración: {v.duracionDias} días
        </div>
      ))}

      {viaje && (
        <div className="tarjeta">
          <label>Tipo de camarote</label>
          <select value={tipo} onChange={(e) => { setTipo(e.target.value); setCabinaId(''); }}>
            <option value="">-- Selecciona --</option>
            {viaje.camarotes.map((c) => (
              <option key={c.tipo} value={c.tipo} disabled={c.disponibles === 0}>
                {c.tipo} · {moneda(c.precioPorPersona)} por persona · {c.disponibles} disponibles
              </option>
            ))}
          </select>

          <label>Número de pasajeros {camarote && `(máx. ${camarote.capacidadPersonas})`}</label>
          <input type="number" min="1" value={pasajeros} onChange={(e) => setPasajeros(e.target.value)} />

          <label>Cabina</label>
          <select value={cabinaId} onChange={(e) => setCabinaId(e.target.value)} disabled={cabinasMostradas.length === 0}>
            <option value="">-- Selecciona una cabina --</option>
            {cabinasMostradas.map((c) => (
              <option key={c.idCabina} value={c.idCabina} disabled={c.capacidad < Number(pasajeros)}>
                Cabina {c.numeroCabina} · {c.categoriaTipo} · capacidad {c.capacidad}
              </option>
            ))}
          </select>
          {tipo && cabinas.length > 0 && !hayCoincidencia && (
            <small>Ninguna cabina libre es de la categoría {tipo}: se muestran todas las disponibles.</small>
          )}
          {!avisoCabinas && cabinas.length === 0 && <small>No hay cabinas disponibles para este viaje.</small>}
          {avisoCabinas && (
            <small className="error">No se pudo cargar el catálogo de cabinas: {avisoCabinas}. Puedes continuar sin elegir cabina.</small>
          )}

          <label>Evento a bordo (opcional)</label>
          <select value={eventoId} onChange={(e) => elegirEvento(e.target.value)}>
            <option value="">Sin evento</option>
            {eventos.map((ev) => (
              <option key={ev.idEvento} value={ev.idEvento}>
                {ev.nombre} · {fechaEvento(ev.fecha)} {ev.horaInicio} · {moneda(ev.precio)} por persona
              </option>
            ))}
          </select>
          {avisoEventos && <small className="error">No se pudo cargar el catálogo de eventos: {avisoEventos}</small>}

          {evento && (
            <>
              <small>{evento.descripcion} Punto de reunión: {evento.puntoReunion}.</small>
              <label>Personas que asisten al evento (máx. {pasajeros})</label>
              <input type="number" min="1" max={pasajeros} value={personasEvento} onChange={(e) => setPersonasEvento(e.target.value)} />
              <label>Requerimientos especiales (opcional)</label>
              <input maxLength={200} value={requerimientos} onChange={(e) => setRequerimientos(e.target.value)} placeholder="Dieta, movilidad, alergias..." />
              <p>Evento: <strong>{moneda(totalEvento)}</strong></p>
            </>
          )}

          <label>Tours (opcional, puedes agregar varios)</label>
          <select value="" onChange={(e) => agregarTour(e.target.value)}>
            <option value="">Agregar un tour...</option>
            {toursCat.filter((t) => !toursSel.some((sel) => sel.idTour === t.idTour)).map((t) => (
              <option key={t.idTour} value={t.idTour}>
                {t.nombre} · {fechaEvento(t.fecha)} {t.horaInicio} · {moneda(t.precio)} por persona
              </option>
            ))}
          </select>
          {avisoTours && <small className="error">No se pudo cargar el catálogo de tours: {avisoTours}</small>}

          {toursElegidos.map((t) => (
            <div key={t.idTour} className="fila">
              <div>
                <strong>{t.nombre}</strong>
                <br />
                <small>{t.descripcion} Punto de reunión: {t.puntoReunion}.</small>
              </div>
              <input
                type="number"
                min="1"
                max={pasajeros}
                value={toursSel.find((sel) => sel.idTour === t.idTour).numPersonas}
                onChange={(e) => cambiarPersonasTour(t.idTour, e.target.value)}
                title="Personas en este tour"
              />
              <button onClick={() => quitarTour(t.idTour)}>Quitar</button>
            </div>
          ))}
          {toursElegidos.length > 0 && <p>Tours: <strong>{moneda(totalTours)}</strong></p>}

          {camarote && <p>Total estimado: <strong>{moneda(total)}</strong></p>}
          <button disabled={!valido} onClick={continuar}>Continuar al pago</button>
        </div>
      )}
    </>
  );
}
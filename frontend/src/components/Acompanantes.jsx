import './Acompanantes.css';

// Datos de los pasajeros que viajan ademas del titular. `valor` es la lista (uno por pasajero),
// `onCambiar` recibe la lista completa actualizada. Con obligatorio=false (edicion de una reservacion
// vieja) los campos no se marcan como requeridos en el navegador; el servidor valida al guardar.
export default function Acompanantes({ valor, onCambiar, obligatorio = true }) {
  const hoy = new Date().toLocaleDateString('en-CA'); // AAAA-MM-DD en hora local

  const cambiar = (indice, clave, texto) =>
    onCambiar(valor.map((a, i) => (i === indice ? { ...a, [clave]: texto } : a)));

  if (valor.length === 0) return null;

  return (
    <div className="acomp">
      {valor.map((a, i) => (
        <fieldset className="acomp-card" key={i}>
          <legend>Pasajero {i + 2}</legend>
          <div className="acomp-grid">
            <label className="acomp-campo acomp-ancho">
              <span>Nombre completo {obligatorio && <b>*</b>}</span>
              <input
                value={a.nombreCompleto}
                onChange={(e) => cambiar(i, 'nombreCompleto', e.target.value)}
                placeholder="Nombre y apellidos"
                maxLength={120}
                required={obligatorio}
              />
            </label>
            <label className="acomp-campo">
              <span>Fecha de nacimiento {obligatorio && <b>*</b>}</span>
              <input
                type="date"
                value={a.fechaNacimiento}
                onChange={(e) => cambiar(i, 'fechaNacimiento', e.target.value)}
                min="1900-01-01"
                max={hoy}
                required={obligatorio}
              />
            </label>
            <label className="acomp-campo">
              <span>Nacionalidad</span>
              <input
                value={a.nacionalidad}
                onChange={(e) => cambiar(i, 'nacionalidad', e.target.value)}
                maxLength={60}
              />
            </label>
            <label className="acomp-campo">
              <span>Teléfono (opcional)</span>
              <input
                value={a.telefono}
                onChange={(e) => cambiar(i, 'telefono', e.target.value)}
                placeholder="Ej. 6671234567"
                maxLength={20}
              />
            </label>
            <label className="acomp-campo">
              <span>Correo (opcional)</span>
              <input
                type="email"
                value={a.correo}
                onChange={(e) => cambiar(i, 'correo', e.target.value)}
                placeholder="correo@ejemplo.com"
              />
            </label>
          </div>
        </fieldset>
      ))}
    </div>
  );
}

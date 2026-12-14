// Ticket de una reservacion pagada: datos, vista HTML (pantalla e impresion) y archivo PDF.
// No usa librerias externas.

const MARCA = 'Crucero Mouse';
const AREA = 'Reservaciones';
const PROCESO = 'PROC05';

const METODOS = {
  tarjeta: 'Tarjeta de crédito',
  paypal: 'PayPal',
  transferencia: 'Transferencia bancaria',
  spei: 'Transferencia SPEI',
};

const dinero = (n) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(n) || 0);

const soloFecha = (f) => {
  if (!f) return '-';
  const d = new Date(f);
  if (Number.isNaN(d.getTime())) return String(f);
  return d.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

const fechaHora = (f) => {
  if (!f) return '-';
  const d = new Date(f);
  if (Number.isNaN(d.getTime())) return String(f);
  return d.toLocaleString('es-MX', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
};

// Ordena la reservacion (y su transaccion del banco) en secciones listas para mostrar
export function datosTicket(r) {
  const pago = r.pago || {};
  const pasajeros = Number(r.numeroPasajeros) || 1;

  const evento = r.evento?.idEvento || r.evento?.nombre ? r.evento : null;
  const importeEvento = evento ? (Number(evento.precio) || 0) * (Number(evento.numPersonas) || 0) : 0;
  const tours = (r.tours || []).map((t) => ({
    ...t,
    importe: (Number(t.precio) || 0) * (Number(t.numPersonas) || 0),
  }));
  const importeTours = tours.reduce((suma, t) => suma + t.importe, 0);
  const importeViaje = Math.max(0, (Number(r.importe) || 0) - importeEvento - importeTours);

  const cabinas = (r.cabinas || []).map((c) => c.numeroCabina).filter(Boolean);
  if (cabinas.length === 0 && r.numeroCabina) cabinas.push(r.numeroCabina);

  const metodo = METODOS[pago.metodo] || pago.metodo || '-';
  const tarjeta = pago.ultimos4 ? `${metodo} terminación ${pago.ultimos4}` : metodo;

  const reservacion = [
    ['Folio', r.folio || '-'],
    ['Cliente', r.cliente?.nombreCompleto || '-'],
    ['Identificación', r.cliente?.identificacion || '-'],
    ['Destino', r.viaje?.destino || '-'],
    ['Fecha de salida', soloFecha(r.viaje?.fechaSalida)],
    ['Duración', r.viaje?.duracionDias ? `${r.viaje.duracionDias} días` : '-'],
    ['Camarote', r.tipoCamarote || '-'],
    ['Cabinas', cabinas.length ? cabinas.join(', ') : 'Sin cabina asignada'],
    ['Pasajeros', String(pasajeros)],
  ];
  if (evento) {
    reservacion.push(['Evento', `${evento.nombre || evento.idEvento} (${evento.numPersonas} persona(s))${evento.fecha ? ` - ${evento.fecha}` : ''}`]);
  }
  tours.forEach((t, i) => {
    reservacion.push([i === 0 ? 'Tours' : '', `${t.nombre || t.idTour} (${t.numPersonas} persona(s))${t.fecha ? ` - ${t.fecha}` : ''}`]);
  });

  const transaccion = [
    ['Número de transacción', pago.noTr || '-'],
    ['Folio del comprobante', pago.folioComprobante || '-'],
    ['Fecha y hora del pago', fechaHora(pago.fechaPago)],
    ['Método de pago', tarjeta],
    ['Titular de la cuenta', pago.titular || r.cliente?.nombreCompleto || '-'],
    ['Referencia', pago.referencia || r.folio || '-'],
    ['Estado del pago', pago.estado === 'aprobado' ? 'Aprobado por el banco' : (pago.estado || '-')],
    ['Monto cobrado', dinero(pago.montoCobrado ?? r.importe)],
  ];

  const desglose = [
    [`Viaje (${pasajeros} pasajero(s) x ${dinero(importeViaje / pasajeros)})`, dinero(importeViaje)],
  ];
  if (evento) desglose.push([`Evento: ${evento.nombre || evento.idEvento}`, dinero(importeEvento)]);
  tours.forEach((t) => desglose.push([`Tour: ${t.nombre || t.idTour}`, dinero(t.importe)]));

  return {
    folio: r.folio || '',
    estadoPago: pago.estado === 'reembolsado' ? 'PAGO REEMBOLSADO' : 'PAGO CONFIRMADO',
    emitido: fechaHora(pago.fechaPago || r.updatedAt || new Date()),
    reservacion,
    transaccion,
    desglose,
    total: dinero(r.importe),
  };
}

const esc = (t) =>
  String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Documento HTML completo del ticket: se ve en pantalla y se imprime tal cual
export function ticketHtml(r) {
  const d = datosTicket(r);
  const filas = (lista) =>
    lista.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('');
  const desglose = d.desglose
    .map(([k, v]) => `<tr><td>${esc(k)}</td><td class="monto">${esc(v)}</td></tr>`)
    .join('');

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Ticket ${esc(d.folio)}</title>
<style>
  @page { margin: 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 18px; background: #eef2f8; font-family: "Segoe UI", Arial, sans-serif; color: #1c2b3f; font-size: 13px; }
  .ticket { max-width: 720px; margin: 0 auto; background: #fff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 18px rgba(13,43,82,.15); }
  .cabecera { background: linear-gradient(90deg, #0d2b52, #153e73); color: #fff; padding: 18px 24px; display: flex; justify-content: space-between; align-items: center; gap: 16px; }
  .cabecera h1 { margin: 0; font-size: 20px; letter-spacing: .5px; }
  .cabecera p { margin: 2px 0 0; font-size: 12px; opacity: .85; }
  .cabecera .claves { margin-top: 6px; font-size: 12px; font-weight: 600; opacity: 1; letter-spacing: .3px; }
  .folio { text-align: right; }
  .folio small { display: block; font-size: 11px; opacity: .8; }
  .folio strong { font-size: 17px; letter-spacing: .5px; }
  .estado { background: #e3f4e8; color: #137333; font-weight: 700; text-align: center; padding: 9px; letter-spacing: 1px; font-size: 12px; }
  .cuerpo { padding: 18px 24px 22px; }
  h2 { margin: 18px 0 6px; font-size: 13px; text-transform: uppercase; letter-spacing: .8px; color: #153e73; border-bottom: 2px solid #bdd6f7; padding-bottom: 4px; }
  h2:first-child { margin-top: 0; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-weight: 500; color: #5b6b82; width: 38%; padding: 4px 8px 4px 0; vertical-align: top; }
  td { padding: 4px 0; font-weight: 600; vertical-align: top; }
  .desglose td { border-bottom: 1px dashed #c9d3e6; font-weight: 500; }
  .desglose .monto { text-align: right; font-weight: 600; white-space: nowrap; }
  .total { display: flex; justify-content: space-between; align-items: baseline; margin-top: 10px; padding: 10px 14px; background: #eef3fb; border-radius: 8px; }
  .total span { font-weight: 700; color: #153e73; }
  .total strong { font-size: 20px; color: #0d2b52; }
  .pie { text-align: center; color: #5b6b82; font-size: 11px; padding: 0 24px 18px; }
  @media print {
    body { background: #fff; padding: 0; }
    .ticket { box-shadow: none; border-radius: 0; }
    .cabecera, .estado, .total { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style></head>
<body>
  <div class="ticket">
    <div class="cabecera">
      <div><h1>${MARCA}</h1><p>Ticket de reservación</p><p class="claves">Área: ${AREA} &nbsp;|&nbsp; Proceso: ${PROCESO}</p></div>
      <div class="folio"><small>Folio</small><strong>${esc(d.folio)}</strong></div>
    </div>
    <div class="estado">${esc(d.estadoPago)}</div>
    <div class="cuerpo">
      <h2>Datos de la reservación</h2>
      <table>${filas(d.reservacion)}</table>
      <h2>Transacción bancaria</h2>
      <table>${filas(d.transaccion)}</table>
      <h2>Desglose del importe</h2>
      <table class="desglose">${desglose}</table>
      <div class="total"><span>Total pagado</span><strong>${esc(d.total)}</strong></div>
    </div>
    <div class="pie">Emitido el ${esc(d.emitido)} - Conserva este ticket como comprobante de tu reservación.</div>
  </div>
</body></html>`;
}

// ---------------------------------------------------------------------------
// PDF (generado a mano, solo texto y figuras simples; fuentes estandar Helvetica)
// ---------------------------------------------------------------------------

const ANCHO = 612;
const MARGEN = 40;

// Caracteres fuera de Latin-1 que WinAnsi si tiene
const WIN_ANSI = { '—': 0x97, '–': 0x96, '“': 0x93, '”': 0x94, '‘': 0x91, '’': 0x92, '€': 0x80, '•': 0x95 };

const aBytes = (texto) => {
  let salida = '';
  for (const ch of String(texto)) {
    const codigo = ch.charCodeAt(0);
    if (WIN_ANSI[ch]) salida += String.fromCharCode(WIN_ANSI[ch]);
    else if (codigo <= 255) salida += ch;
    else salida += '?';
  }
  return salida;
};

const escPdf = (t) => aBytes(t).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

// Ancho aproximado en puntos con Helvetica: los digitos y signos de dinero son exactos
const anchoTexto = (texto, tam, negrita) => {
  let u = 0;
  for (const ch of String(texto)) {
    if (/[0-9$]/.test(ch)) u += 0.556;
    else if (/[.,:;'| ]/.test(ch)) u += 0.278;
    else if (/[A-ZÁÉÍÓÚÑ]/.test(ch)) u += 0.68;
    else if (/[ilIjt()]/.test(ch)) u += 0.3;
    else if (/[mwMW]/.test(ch)) u += 0.8;
    else u += 0.53;
  }
  return u * tam * (negrita ? 1.06 : 1);
};

const dividir = (texto, tam, maxAncho) => {
  const palabras = String(texto).split(/\s+/);
  const lineas = [];
  let actual = '';
  palabras.forEach((p) => {
    const prueba = actual ? `${actual} ${p}` : p;
    if (anchoTexto(prueba, tam, false) <= maxAncho || !actual) actual = prueba;
    else {
      lineas.push(actual);
      actual = p;
    }
  });
  if (actual) lineas.push(actual);
  return lineas.length ? lineas : [''];
};

const num = (n) => Number(n.toFixed(2));

export function ticketPdfBlob(r) {
  const d = datosTicket(r);
  const ops = []; // cada operacion usa y medida desde arriba; se convierte al final
  let y = 0;

  const texto = (x, yy, str, tam, { negrita = false, color = [0.11, 0.17, 0.25], alinear = 'izq' } = {}) => {
    const xx = alinear === 'der' ? x - anchoTexto(str, tam, negrita) : x;
    ops.push({ tipo: 't', x: xx, y: yy, str, tam, negrita, color });
  };
  const rect = (x, yy, w, h, color) => ops.push({ tipo: 'r', x, y: yy, w, h, color });
  const linea = (x1, yy, x2, color, grosor = 0.8, guion = false) =>
    ops.push({ tipo: 'l', x1, y: yy, x2, color, grosor, guion });

  const AZUL = [0.05, 0.17, 0.32];
  const AZUL2 = [0.08, 0.24, 0.45];
  const GRIS = [0.36, 0.42, 0.51];

  // Encabezado
  rect(0, 0, ANCHO, 92, AZUL);
  texto(MARGEN, 36, MARCA.toUpperCase(), 21, { negrita: true, color: [1, 1, 1] });
  texto(MARGEN, 55, 'Ticket de reservación', 11, { color: [0.82, 0.88, 0.97] });
  texto(MARGEN, 74, `Área: ${AREA}   |   Proceso: ${PROCESO}`, 10.5, { negrita: true, color: [1, 1, 1] });
  texto(ANCHO - MARGEN, 34, 'Folio', 9, { color: [0.82, 0.88, 0.97], alinear: 'der' });
  texto(ANCHO - MARGEN, 56, d.folio, 17, { negrita: true, color: [1, 1, 1], alinear: 'der' });

  // Estado
  rect(0, 92, ANCHO, 26, [0.89, 0.96, 0.91]);
  texto(ANCHO / 2 - anchoTexto(d.estadoPago, 11, true) / 2, 109, d.estadoPago, 11, { negrita: true, color: [0.07, 0.45, 0.2] });
  y = 144;

  const seccion = (titulo) => {
    texto(MARGEN, y, titulo.toUpperCase(), 10.5, { negrita: true, color: AZUL2 });
    linea(MARGEN, y + 5, ANCHO - MARGEN, [0.74, 0.84, 0.97], 1.4);
    y += 22;
  };

  const filas = (lista) => {
    lista.forEach(([k, v]) => {
      const lineas = dividir(v, 10, ANCHO - MARGEN - 200);
      texto(MARGEN, y, k, 9.5, { color: GRIS });
      lineas.forEach((l, i) => {
        texto(200, y + i * 13, l, 10, { negrita: true });
      });
      y += Math.max(1, lineas.length) * 13 + 4;
    });
  };

  seccion('Datos de la reservación');
  filas(d.reservacion);
  y += 10;
  seccion('Transacción bancaria');
  filas(d.transaccion);
  y += 10;
  seccion('Desglose del importe');
  d.desglose.forEach(([k, v]) => {
    const lineas = dividir(k, 10, ANCHO - MARGEN * 2 - 110);
    lineas.forEach((l, i) => texto(MARGEN, y + i * 13, l, 10));
    texto(ANCHO - MARGEN, y, v, 10, { negrita: true, alinear: 'der' });
    y += lineas.length * 13 + 3;
    linea(MARGEN, y - 8, ANCHO - MARGEN, [0.79, 0.83, 0.9], 0.6, true);
  });
  y += 8;
  rect(MARGEN, y, ANCHO - MARGEN * 2, 38, [0.93, 0.95, 0.98]);
  texto(MARGEN + 14, y + 24, 'Total pagado', 12, { negrita: true, color: AZUL2 });
  texto(ANCHO - MARGEN - 14, y + 25, d.total, 17, { negrita: true, color: AZUL, alinear: 'der' });
  y += 66;
  const pie = `Emitido el ${d.emitido} - Conserva este ticket como comprobante de tu reservación.`;
  texto(ANCHO / 2 - anchoTexto(pie, 8.5, false) / 2, y, pie, 8.5, { color: GRIS });
  y += 36;

  const alto = Math.max(792, Math.ceil(y));
  const py = (yy) => num(alto - yy);

  let contenido = '';
  ops.forEach((o) => {
    if (o.tipo === 'r') {
      contenido += `${o.color.join(' ')} rg ${num(o.x)} ${py(o.y + o.h)} ${num(o.w)} ${num(o.h)} re f\n`;
    } else if (o.tipo === 'l') {
      contenido += `${o.color.join(' ')} RG ${o.grosor} w ${o.guion ? '[3 3] 0 d' : '[] 0 d'} ${num(o.x1)} ${py(o.y)} m ${num(o.x2)} ${py(o.y)} l S\n`;
    } else {
      contenido += `BT /${o.negrita ? 'F2' : 'F1'} ${o.tam} Tf ${o.color.join(' ')} rg ${num(o.x)} ${py(o.y)} Td (${escPdf(o.str)}) Tj ET\n`;
    }
  });

  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${alto}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>`,
    `<< /Length ${contenido.length} >>\nstream\n${contenido}endstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];

  let pdf = '%PDF-1.4\n';
  const posiciones = [];
  objetos.forEach((o, i) => {
    posiciones.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const inicioXref = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  posiciones.forEach((p) => {
    pdf += `${String(p).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i += 1) bytes[i] = pdf.charCodeAt(i) & 0xff;
  return new Blob([bytes], { type: 'application/pdf' });
}

export function descargarTicket(r) {
  const url = URL.createObjectURL(ticketPdfBlob(r));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `Ticket-${r.folio || 'reservacion'}.pdf`;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

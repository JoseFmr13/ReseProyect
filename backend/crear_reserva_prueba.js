// Crea UNA reservacion de prueba ya confirmada y con evento, directo en la base de datos.
// Sirve para probar el envio de la lista de pasajeros a Eventos sin pasar por el banco.
// Uso (desde la carpeta backend):  node crear_reserva_prueba.js
import 'dotenv/config';
import mongoose from 'mongoose';
import conectarDB from './config/db.js';
import Cliente from './models/Cliente.js';
import Viaje from './models/Viaje.js';
import Usuario from './models/Usuario.js';
import Reservacion from './models/Reservacion.js';

// Datos de la prueba: cambialos si hace falta
const ID_CLIENTE = 'CLI-79652';       // si no existe, se usa el cliente mas reciente
const TIPO_CAMAROTE = 'interior';
const PASAJEROS = 1;
const EVENTO = {
  idEvento: 'EV-102',
  nombre: 'Noche Tropical en Cubierta',
  fecha: '2026-12-05',
  precio: 350,                        // por persona
  numPersonas: 1,                     // personas que asisten al evento
  requerimientosEspeciales: 'Menú vegetariano',
};

await conectarDB();

const cliente = (await Cliente.findOne({ idCliente: ID_CLIENTE }))
  || (await Cliente.findOne().sort({ createdAt: -1 }));
if (!cliente) {
  console.log('No hay clientes en la base de datos. Registra uno desde la pagina primero.');
  await mongoose.disconnect();
  process.exit(1);
}

// Viaje proximo que tenga camarotes de ese tipo disponibles (si no hay proximo, cualquiera)
const filtroCamarote = { $elemMatch: { tipo: TIPO_CAMAROTE, disponibles: { $gte: 1 } } };
const viaje = (await Viaje.findOne({ fechaSalida: { $gte: new Date() }, camarotes: filtroCamarote }).sort({ fechaSalida: 1 }))
  || (await Viaje.findOne({ camarotes: filtroCamarote }));
if (!viaje) {
  console.log(`No hay ningun viaje con camarotes ${TIPO_CAMAROTE} disponibles.`);
  await mongoose.disconnect();
  process.exit(1);
}

const camarote = viaje.camarotes.find((c) => c.tipo === TIPO_CAMAROTE);
const importe = camarote.precioPorPersona * PASAJEROS + EVENTO.precio * EVENTO.numPersonas;

// Igual que en una reservacion real, se aparta el camarote
await Viaje.updateOne(
  { _id: viaje._id, camarotes: filtroCamarote },
  { $inc: { 'camarotes.$.disponibles': -1 } }
);

const admin = await Usuario.findOne({ usuario: 'admin' });
const ahora = Date.now();

const reservacion = await Reservacion.create({
  folio: `RES-${ahora.toString(36).toUpperCase()}`,
  cliente: cliente._id,
  viaje: viaje._id,
  tipoCamarote: TIPO_CAMAROTE,
  numeroPasajeros: PASAJEROS,
  importe,
  evento: EVENTO,
  estado: 'confirmada',
  notas: 'RESERVACION DE PRUEBA creada directamente en la base de datos',
  pago: {
    metodo: 'tarjeta',
    ultimos4: '3334',
    estado: 'aprobado',
    referencia: `PAY-${ahora}`,
    noTr: `TRX-PRUEBA-${ahora}`,
    folioComprobante: 'PRUEBA',
    fechaPago: new Date(),
    montoCobrado: importe,
  },
  creadaPor: admin?._id,
});

console.log('Reservacion de prueba creada:');
console.log(`  Folio:    ${reservacion.folio}`);
console.log(`  Cliente:  ${cliente.nombreCompleto} (${cliente.idCliente || cliente._id})`);
console.log(`  Viaje:    ${viaje.destino}`);
console.log(`  Evento:   ${EVENTO.idEvento}, ${EVENTO.numPersonas} persona(s)`);
console.log(`  Importe:  ${importe}`);

await mongoose.disconnect();
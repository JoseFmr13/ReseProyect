import dns from 'dns';
import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import conectarDB from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import clienteRoutes from './routes/clienteRoutes.js';
import viajeRoutes from './routes/viajeRoutes.js';
import reservacionRoutes from './routes/reservacionRoutes.js';
import checkinRoutes from './routes/checkinRoutes.js';
import estadoTransaccionRoutes from './routes/estadoTransaccionRoutes.js';
import ticketRoutes from './routes/ticketRoutes.js';
import ticketAdminRoutes from './routes/ticketAdminRoutes.js';
import eventoRoutes from './routes/eventoRoutes.js';
import consultaRoutes from './routes/consultaRoutes.js';
import tourRoutes from './routes/tourRoutes.js';
import cabinaRoutes from './routes/cabinaRoutes.js';

// DNS de Google solo en la computadora local (algunas redes no resuelven bien la direccion de Atlas).
// En Vercel se usan los de la plataforma.
if (!process.env.VERCEL) dns.setServers(['8.8.8.8', '8.8.4.4']);

dotenv.config();
conectarDB();

const app = express();

// FRONTEND_URL puede traer varias direcciones separadas por coma (la local y la de Vercel).
// Se quita la diagonal final por si se pega con ella. Los otros equipos llaman desde su servidor,
// asi que CORS solo afecta a la pantalla de React.
const origenesPermitidos = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);
app.use(cors({ origin: origenesPermitidos }));
app.use(express.json());

// En Vercel cada peticion se asegura de tener la base de datos conectada antes de seguir
app.use(async (req, res, next) => {
  if (process.env.VERCEL) await conectarDB();
  next();
});

app.get('/', (req, res) => res.send('API Reservaciones - Crucero'));
app.use('/api/auth', authRoutes);
app.use('/api/clientes', clienteRoutes);
app.use('/api/viajes', viajeRoutes);
// APIs que usan otros equipos: deben ir ANTES de /api/reservaciones,
// porque ese router exige token de empleado a todo lo que cuelga de el
app.use('/api/reservaciones/checkin', checkinRoutes);                       // API-5-5 (Check In)
app.use('/api/reservaciones/estado-transaccion', estadoTransaccionRoutes);  // API-5-2 (Banco)
app.use('/api/reservaciones/tickets', ticketRoutes);                        // API-5-3 (Quejas / Atencion a Clientes)
app.use('/api/reservaciones/consulta', consultaRoutes);                    // GET para Quejas: folio, idCliente, nombre
app.use('/api/reservaciones', reservacionRoutes);
app.use('/api/eventos', eventoRoutes);                                      // catalogo y lista de pasajeros (Eventos)
app.use('/api/tickets', ticketAdminRoutes);                                 // dashboard: responder tickets de Quejas
app.use('/api/cabinas', cabinaRoutes);                                      // catalogo de Cabinas (elegir cabina)
app.use('/api/tours', tourRoutes);                                          // catalogo de Tours y lista de pasajeros para Tours

// Manejo de errores (Express 5 captura los errores de funciones async automáticamente)
app.use((err, req, res, next) => {
  console.error(err);
  const status = err.name === 'ValidationError' ? 400 : 500;
  res.status(status).json({ msg: err.message });
});

// En Vercel no se abre un puerto: la plataforma recibe la app exportada y la ejecuta por cada peticion
if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 4000;
  // 0.0.0.0 permite que otras computadoras de la red lleguen a la API
  app.listen(PORT, '0.0.0.0', () => console.log(`Servidor funcionando en el puerto ${PORT}`));
}

export default app;

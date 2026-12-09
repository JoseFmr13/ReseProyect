import dns from 'dns';
dns.setServers(['8.8.8.8', '8.8.4.4']);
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

dotenv.config();
conectarDB();

const app = express();
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173' }));
app.use(express.json());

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

const PORT = process.env.PORT || 4000;
// 0.0.0.0 permite que otras computadoras de la red lleguen a la API
app.listen(PORT, '0.0.0.0', () => console.log(`Servidor funcionando en el puerto ${PORT}`));

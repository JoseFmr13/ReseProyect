import mongoose from 'mongoose';

// Ticket que Atencion a Clientes (PR006) manda a Reservaciones (API-5-3 TICKET_ATN)
const ticketSchema = new mongoose.Schema({
  noTicketSeguimiento: { type: String, required: true, unique: true },
  cliente: { type: mongoose.Schema.Types.ObjectId, ref: 'Cliente', required: true },
  idCliente: { type: String, required: true },
  nombreArea: { type: String, required: true },
  descripcionSituacion: { type: String, required: true },
  estado: { type: String, enum: ['RECIBIDO', 'EN_ATENCION', 'ATENDIDO'], default: 'RECIBIDO' },
  // Respuesta de Reservaciones al ticket (se captura en el dashboard; Quejas la consulta por GET)
  respuesta: { type: String, default: '' },
  folioReservacion: { type: String, default: '' }, // reservacion del cliente a la que se refiere la devolucion
  montoDevolucion: { type: Number, default: null },
  fechaRespuesta: { type: Date, default: null },
  compensacion: { type: Boolean, default: false }, // true = la compensacion se realizo
  // Resultado del ultimo envio del ticket atendido a Quejas
  envioQuejas: {
    enviado: { type: Boolean, default: false },
    fecha: Date,
    error: { type: String, default: '' },
  },
}, { timestamps: true });

export default mongoose.model('Ticket', ticketSchema);
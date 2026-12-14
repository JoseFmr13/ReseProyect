import mongoose from 'mongoose';

const reservacionSchema = new mongoose.Schema({
  folio: { type: String, unique: true },
  cliente: { type: mongoose.Schema.Types.ObjectId, ref: 'Cliente', required: true },
  viaje: { type: mongoose.Schema.Types.ObjectId, ref: 'Viaje', required: true },
  tipoCamarote: { type: String, required: true },
  numeroPasajeros: { type: Number, required: true, min: 1 },
  importe: { type: Number, required: true },
  notas: { type: String, default: '' },
  // pendiente_pago: esperando al banco | pago_rechazado: el banco rechazó el cobro
  estado: {
    type: String,
    enum: ['pendiente_pago', 'confirmada', 'check_in', 'cancelada', 'pago_rechazado'],
    default: 'pendiente_pago',
  },
  idCabina: { type: String, default: null },
  numeroCabina: { type: String, default: null }, // numero visible de la cabina elegida (catalogo de Cabinas)
  // Todas las cabinas de la reservacion (puede ser mas de una); idCabina/numeroCabina guardan la primera
  cabinas: [{
    _id: false,
    idCabina: String,
    numeroCabina: String,
    capacidad: Number,
  }],
  // Pasajeros que viajan ademas del titular (el titular es el cliente de la reservacion).
  // Check In recibe a todos: el titular mas estos.
  acompanantes: [{
    _id: false,
    nombreCompleto: String,
    fechaNacimiento: String, // AAAA-MM-DD
    nacionalidad: String,
    telefono: String,
    correo: String,
  }],
  // Evento que el cliente agrego a la reservacion (opcional); el catalogo lo publica Eventos
  evento: {
    idEvento: String,
    nombre: String,
    fecha: String,
    precio: Number, // precio por persona al momento de reservar
    numPersonas: Number, // personas de la reservacion que asisten al evento
    requerimientosEspeciales: String,
  },
  // Tours que el cliente agrego (puede ser mas de uno); el catalogo lo publica Tours
  tours: [{
    _id: false,
    idTour: String,
    nombre: String,
    fecha: String,
    precio: Number, // precio por persona al momento de reservar
    numPersonas: Number, // personas de la reservacion que van al tour
  }],
  checkIn: {
    fecha: Date,
  },
  pago: {
    metodo: String,
    ultimos4: String,
    titular: String, // titular de la cuenta con la que se pago
    estado: { type: String, enum: ['pendiente', 'aprobado', 'rechazado', 'reembolsado'], default: 'pendiente' },
    referencia: String,
    noTr: String, // numero de transaccion que asigna el banco (es el folio de pago)
    folioComprobante: String, // folio del comprobante que emite el banco
    fechaPago: Date, // fecha y hora del cobro
    montoCobrado: Number, // monto que confirmo el banco
    motivoRechazo: String, // descripcion del rechazo, si el banco rechazo
    // Reembolso hecho por el banco cuando se aprueba una solicitud de reembolso
    reembolso: {
      noTr: String,
      folioComprobante: String,
      fecha: Date,
      monto: Number,
    },
  },
  // Resultado del envio de la reservacion al servicio de Check In
  sincronizacionCheckin: {
    enviado: { type: Boolean, default: false },
    fecha: Date,
    error: String,
  },
  // Apartados hechos en Cabinas (uno por cabina) al crear la reservacion; despues del pago se les
  // confirma el resultado (APROBADO / RECHAZADO). Si no llega en 15 minutos, Cabinas vence el apartado.
  apartadosCabinas: [{
    _id: false,
    idCabina: String,
    numeroCabina: String,
    apartadoId: String, // id que devuelve Cabinas al apartar
    resultado: String,  // APROBADO | RECHAZADO una vez que Cabinas ya lo recibio
    error: String,
  }],
  sincronizacionCabinas: {
    enviado: { type: Boolean, default: false }, // true cuando todos los apartados ya tienen resultado
    fecha: Date,
    error: String,
  },
  // Ultimo envio de la lista de pasajeros del evento a Eventos (automatico al confirmar o cancelar)
  sincronizacionEvento: {
    enviado: Boolean,
    fecha: Date,
    error: String,
  },
  // Aviso a Tours de los lugares vendidos (para que descuenten su disponibilidad), por tour
  sincronizacionTours: {
    enviado: { type: Boolean, default: false }, // true cuando todos los tours ya se descontaron
    fecha: Date,
    error: String,
    tours: [{ _id: false, idTour: String, enviado: Boolean, liberado: Boolean }],
  },
  solicitud: {
    tipo: { type: String, enum: ['cancelacion', 'reembolso'] },
    motivo: String,
    estado: { type: String, enum: ['pendiente', 'aprobada', 'rechazada'] },
  },
  creadaPor: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario' },
}, { timestamps: true });

export default mongoose.model('Reservacion', reservacionSchema);

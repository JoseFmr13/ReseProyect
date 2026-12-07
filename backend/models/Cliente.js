import mongoose from 'mongoose';
import crypto from 'crypto';

const clienteSchema = new mongoose.Schema({
  idCliente: { type: String, unique: true, sparse: true },
  nombreCompleto: { type: String, required: true, trim: true },
  identificacion: { type: String, required: true, unique: true, trim: true },
  telefono: { type: String, required: true, trim: true },
  email: { type: String, required: true, trim: true, lowercase: true },
  domicilio: { type: String, required: true, trim: true },
}, { timestamps: true });

// Asigna un identificador legible (CLI-12345) al crear el cliente
clienteSchema.pre('save', async function () {
  if (!this.idCliente) {
    this.idCliente = 'CLI-' + crypto.randomInt(10000, 100000);
  }
});

export default mongoose.model('Cliente', clienteSchema);
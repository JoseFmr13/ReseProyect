// Deja listos los viajes que se venden: Pacifico Mexicano, con salida solo los sabados.
//  - Crea los sabados que falten, desde el proximo sabado hasta SEMANAS semanas adelante.
//  - Restaura los camarotes consumidos en los sabados que todavia no tienen reservacion.
//  - No borra nada: los viajes de otros destinos o de otros dias siguen en la base, pero la
//    aplicacion ya no los muestra ni permite reservarlos (reglas en config/viajes.js).
// Se puede correr varias veces. Uso (desde la carpeta backend): node preparar_demo.js
import dns from 'dns';
dns.setServers(['8.8.8.8', '8.8.4.4']);
import 'dotenv/config';
import mongoose from 'mongoose';
import conectarDB from './config/db.js';
import Viaje from './models/Viaje.js';
import Reservacion from './models/Reservacion.js';
import { reglasViaje, viajeSeVende, ESTADOS_QUE_OCUPAN_FECHA } from './config/viajes.js';

const SEMANAS = 26; // cuantos sabados hacia adelante tendran viaje

await conectarDB();

const claveDia = (f) => {
  const d = new Date(f);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const DISPONIBLES_BASE = { interior: 20, exterior: 15, balcon: 10, suite: 5 };
const MULT = 0.7; // precio del Pacifico Mexicano respecto al Caribe
const DURACION = 5;

const camarotes = () => [
  { tipo: 'interior', precioPorPersona: 12000 * MULT, capacidadPersonas: 4, disponibles: DISPONIBLES_BASE.interior },
  { tipo: 'exterior', precioPorPersona: 16000 * MULT, capacidadPersonas: 4, disponibles: DISPONIBLES_BASE.exterior },
  { tipo: 'balcon',   precioPorPersona: 22000 * MULT, capacidadPersonas: 3, disponibles: DISPONIBLES_BASE.balcon },
  { tipo: 'suite',    precioPorPersona: 40000 * MULT, capacidadPersonas: 2, disponibles: DISPONIBLES_BASE.suite },
];

const ahora = new Date();
const inicioHoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
const futuros = (await Viaje.find()).filter((v) => new Date(v.fechaSalida) >= inicioHoy);
const validos = futuros.filter(viajeSeVende);
console.log(`Viajes futuros: ${futuros.length}; los que se venden (${reglasViaje.destino}, sabado): ${validos.length}`);

// Fechas que ya tiene una reservacion activa: no se tocan
const ocupados = new Set(
  (await Reservacion.distinct('viaje', { estado: { $in: ESTADOS_QUE_OCUPAN_FECHA } })).map(String)
);

// 1) Restaurar camarotes en los sabados sin reservacion
let restaurados = 0;
for (const v of validos) {
  if (ocupados.has(String(v._id))) continue;
  let cambio = false;
  v.camarotes.forEach((c) => {
    const base = DISPONIBLES_BASE[c.tipo] ?? 5;
    if (c.disponibles < base) {
      c.disponibles = base;
      cambio = true;
    }
  });
  if (cambio) {
    await v.save();
    restaurados += 1;
  }
}
console.log(`Sabados con disponibilidad restaurada: ${restaurados}`);

// 2) Crear los sabados que falten
const existentes = new Set(validos.map((v) => claveDia(v.fechaSalida)));
let creados = 0;
const primero = new Date(inicioHoy);
primero.setDate(primero.getDate() + ((reglasViaje.diaSalida - primero.getDay() + 7) % 7 || 7)); // proximo sabado (nunca hoy)
for (let i = 0; i < SEMANAS; i += 1) {
  const f = new Date(primero.getFullYear(), primero.getMonth(), primero.getDate() + i * 7, 12, 0, 0);
  if (existentes.has(claveDia(f))) continue;
  await Viaje.create({ destino: reglasViaje.destino, fechaSalida: f, duracionDias: DURACION, camarotes: camarotes() });
  creados += 1;
}
console.log(`Sabados creados: ${creados}`);

const final = (await Viaje.find().sort({ fechaSalida: 1 })).filter((v) => new Date(v.fechaSalida) >= inicioHoy && viajeSeVende(v));
console.log(`Sabados disponibles para vender: ${final.length} (reservados: ${final.filter((v) => ocupados.has(String(v._id))).length})`);
console.log(`Del ${claveDia(final[0].fechaSalida)} al ${claveDia(final[final.length - 1].fechaSalida)}`);

await mongoose.disconnect();

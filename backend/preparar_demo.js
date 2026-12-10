// Deja disponibilidad en todos los dias: 3 viajes con lugar por cada dia, desde manana hasta DIAS dias despues.
//  - Restaura los camarotes consumidos por reservaciones de prueba en todos los viajes futuros.
//  - Completa hasta 3 viajes por dia (Caribe, Pacifico Mexicano y Alaska) en los dias que tengan menos.
//  - Opcional para la demostracion del guion: node preparar_demo.js --agotar13
//    deja el 13 de diciembre de 2026 sin disponibilidad (sin esa opcion el 13 tambien tiene lugar).
// Se puede correr varias veces. Uso (desde la carpeta backend): node preparar_demo.js
import dns from 'dns';
dns.setServers(['8.8.8.8', '8.8.4.4']);
import 'dotenv/config';
import mongoose from 'mongoose';
import conectarDB from './config/db.js';
import Viaje from './models/Viaje.js';

const DIAS = 60; // cuantos dias hacia adelante tendran viaje
const agotar13 = process.argv.includes('--agotar13');

await conectarDB();

const claveDia = (f) => {
  const d = new Date(f);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const DISPONIBLES_BASE = { interior: 20, exterior: 15, balcon: 10, suite: 5 };

const camarotes = (mult = 1) => [
  { tipo: 'interior', precioPorPersona: 12000 * mult, capacidadPersonas: 4, disponibles: DISPONIBLES_BASE.interior },
  { tipo: 'exterior', precioPorPersona: 16000 * mult, capacidadPersonas: 4, disponibles: DISPONIBLES_BASE.exterior },
  { tipo: 'balcon',   precioPorPersona: 22000 * mult, capacidadPersonas: 3, disponibles: DISPONIBLES_BASE.balcon },
  { tipo: 'suite',    precioPorPersona: 40000 * mult, capacidadPersonas: 2, disponibles: DISPONIBLES_BASE.suite },
];

const VIAJES_POR_DIA = 3;
const ofertas = [
  { destino: 'Caribe', mult: 1, dias: 7 },
  { destino: 'Pacífico Mexicano', mult: 0.7, dias: 5 },
  { destino: 'Alaska', mult: 1.4, dias: 10 },
];

const ahora = new Date();
const todos = await Viaje.find();
const futuros = todos.filter((v) => new Date(v.fechaSalida) >= ahora);
console.log(`Viajes en la base: ${todos.length} (futuros: ${futuros.length}, pasados: ${todos.length - futuros.length})`);

// 1) Restaurar camarotes consumidos en los viajes futuros que ya existen
let restaurados = 0;
for (const v of futuros) {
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
console.log(`Viajes con disponibilidad restaurada: ${restaurados}`);

// 2) Completar hasta 3 viajes con lugar en cada dia
const porDia = new Map();
for (const v of futuros) {
  const k = claveDia(v.fechaSalida);
  porDia.set(k, [...(porDia.get(k) || []), v.destino]);
}
let creados = 0;
for (let i = 1; i <= DIAS; i += 1) {
  const fecha = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + i, 12, 0, 0);
  const clave = claveDia(fecha);
  const destinosDelDia = porDia.get(clave) || [];
  let faltan = VIAJES_POR_DIA - destinosDelDia.length;
  for (const o of ofertas) {
    if (faltan <= 0) break;
    if (destinosDelDia.includes(o.destino)) continue;
    await Viaje.create({
      destino: o.destino,
      fechaSalida: fecha,
      duracionDias: o.dias,
      camarotes: camarotes(o.mult),
    });
    destinosDelDia.push(o.destino);
    faltan -= 1;
    creados += 1;
  }
}
console.log(`Viajes creados: ${creados}`);

// 3) Opcional: 13 de diciembre agotado para el guion de la demostracion
if (agotar13) {
  const del13 = (await Viaje.find()).filter((v) => claveDia(v.fechaSalida) === '2026-12-13');
  for (const v of del13) {
    v.camarotes.forEach((c) => { c.disponibles = 0; });
    await v.save();
  }
  console.log(`13/12/2026 sin disponibilidad (${del13.length} viaje(s))`);
} else {
  console.log('Todos los dias tienen 3 viajes con lugar (usa --agotar13 para la demostracion del guion)');
}

// Resultado
const final = (await Viaje.find().sort({ fechaSalida: 1 })).filter((v) => new Date(v.fechaSalida) >= new Date());
const sinLugar = final.filter((v) => v.camarotes.every((c) => c.disponibles === 0)).length;
console.log(`Viajes futuros: ${final.length}, sin lugar: ${sinLugar}`);
console.log(`Del ${claveDia(final[0].fechaSalida)} al ${claveDia(final[final.length - 1].fechaSalida)}`);

await mongoose.disconnect();

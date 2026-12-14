// Receptor de prueba: imprime en la terminal lo que tu sistema manda por POST (por ejemplo, el aviso a Tours).
// Uso (desde la carpeta backend):
//   node receptor_prueba.js          -> escucha en http://localhost:5050
// Luego pon en config/tours.js:  reservacionesUrl: 'http://localhost:5050/tours'
import http from 'node:http';

const PUERTO = process.env.PUERTO || 5050;

http
  .createServer((req, res) => {
    let cuerpo = '';
    req.on('data', (parte) => (cuerpo += parte));
    req.on('end', () => {
      console.log(`\n[${new Date().toLocaleTimeString()}] ${req.method} ${req.url}`);
      try {
        console.log(JSON.stringify(JSON.parse(cuerpo), null, 2));
      } catch {
        console.log(cuerpo || '(sin cuerpo)');
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, recibido: true }));
    });
  })
  .listen(PUERTO, () => console.log(`Receptor de prueba escuchando en http://localhost:${PUERTO}`));

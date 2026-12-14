import mongoose from 'mongoose';

// Una sola conexion compartida. En Vercel cada peticion puede llegar a una copia nueva o dormida del
// servidor, por eso se revisa el estado antes de usarla y se vuelve a conectar si hace falta.
let conectando = null;

const conectarDB = async () => {
    const estado = mongoose.connection.readyState; // 0 desconectado, 1 conectado, 2 conectando
    if (estado === 1) return;
    if (estado === 0) conectando = null;

    if (!conectando) {
        conectando = mongoose
            // maxPoolSize bajo: en Vercel pueden existir varias copias del servidor a la vez y Atlas gratis limita las conexiones
            .connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000, maxPoolSize: 10 })
            .then((db) => {
                const url = `${db.connection.host}:${db.connection.port}`;
                console.log(`MongoDB conectado en: ${url}`);
            })
            .catch((error) => {
                conectando = null;
                console.log(`error: ${error.message}`);
                // En Vercel no se cierra el proceso: la siguiente peticion vuelve a intentar la conexion
                if (!process.env.VERCEL) process.exit(1);
            });
    }
    await conectando;
};

export default conectarDB;

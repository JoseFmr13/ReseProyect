import { Routes, Route, Navigate, useSearchParams } from 'react-router-dom';
import RutaProtegida from './components/RutaProtegida';
import Login from './pages/Login';
import Panel from './pages/Panel';
import Clientes from './pages/Clientes';
import Disponibilidad from './pages/Disponibilidad';
import Administracion from './pages/Administracion';
import ReservacionesUnificadas from './pages/ReservacionesUnificadas';

function RutaAdministracion() {
  const [params] = useSearchParams();
  if (params.get('pendientes') === '1') {
    return <Administracion />;
  }
  return <ReservacionesUnificadas vistaInicial="lista" />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<RutaProtegida />}>
        <Route path="/" element={<Panel />} />
        <Route path="/clientes" element={<Clientes />} />
        <Route path="/disponibilidad" element={<Disponibilidad />} />
        <Route path="/reservaciones" element={<ReservacionesUnificadas />} />
        <Route path="/reservacion/*" element={<Navigate to="/reservaciones" replace />} />
        <Route path="/administracion" element={<RutaAdministracion />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
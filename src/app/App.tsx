import { Capacitor } from '@capacitor/core';
import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { EpicLoader } from './components/EpicLoader';
import { apiFetch } from './lib/api';
import { DownloadAppPage } from './pages/DownloadAppPage';
import { LandingPage } from './pages/LandingPage';
import { GraciasPage } from './pages/GraciasPage';
import { LoginPage } from './pages/LoginPage';
import { MenuPage } from './pages/MenuPage';
import { TrackingPage } from './pages/TrackingPage';
import { AdminCatalogPage } from './pages/admin/AdminCatalogPage';
import { AdminCustomersPage } from './pages/admin/AdminCustomersPage';
import { AdminHomePage } from './pages/admin/AdminHomePage';
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminNotificationsPage } from './pages/admin/AdminNotificationsPage';
import { AdminOrdersPage } from './pages/admin/AdminOrdersPage';
import { AdminQrDesignerPage } from './pages/admin/AdminQrDesignerPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AdminStaffPage } from './pages/admin/AdminStaffPage';
import { CashierPage } from './pages/staff/CashierPage';
import { DriverPage } from './pages/staff/DriverPage';
import { KitchenPage } from './pages/staff/KitchenPage';
import { WaiterPage } from './pages/staff/WaiterPage';
import { SuperadminPage } from './pages/superadmin/SuperadminPage';
import { AdminProspectsPage } from './pages/admin/AdminProspectsPage';

function RootPage() {
  const isNative = Capacitor.isNativePlatform();
  const [mode, setMode] = useState<'loading' | 'custom' | 'landing'>(
    isNative ? 'landing' : 'loading',
  );

  useEffect(() => {
    if (isNative) return;
    apiFetch<{ isCustomDomain?: boolean }>('/api/public/platform')
      .then((res) => setMode(res.isCustomDomain ? 'custom' : 'landing'))
      .catch(() => setMode('landing'));
  }, [isNative]);

  if (isNative) return <Navigate to="/login" replace />;
  if (mode === 'loading') {
    return <EpicLoader variant="splash" title="Iniciando Menú Digital..." subtitle="Cargando experiencia en vivo" />;
  }
  return mode === 'custom' ? <MenuPage /> : <LandingPage />;
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RootPage />} />
        <Route path="/m/:slug" element={<MenuPage />} />
        <Route path="/pedido/:token" element={<TrackingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/gracias" element={<GraciasPage />} />
        <Route path="/descargar" element={<DownloadAppPage />} />
        <Route path="/app" element={<DownloadAppPage />} />

        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="/admin/resumen" replace />} />
          <Route path="resumen" element={<AdminHomePage />} />
          <Route path="pedidos" element={<AdminOrdersPage />} />
          <Route path="catalogo" element={<AdminCatalogPage />} />
          <Route path="clientes" element={<AdminCustomersPage />} />
          <Route path="personal" element={<AdminStaffPage />} />
          <Route path="notificaciones" element={<AdminNotificationsPage />} />
          <Route path="qr" element={<AdminQrDesignerPage />} />
          <Route path="ajustes" element={<AdminSettingsPage />} />
          <Route path="prospectos" element={<AdminProspectsPage />} />
        </Route>

        <Route path="/cocina" element={<KitchenPage />} />
        <Route path="/mesero" element={<WaiterPage />} />
        <Route path="/repartidor" element={<DriverPage />} />
        <Route path="/caja" element={<CashierPage />} />

        <Route path="/superadmin" element={<SuperadminPage />} />
        <Route path="/:slug" element={<MenuPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

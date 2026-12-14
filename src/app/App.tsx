import { Capacitor } from '@capacitor/core';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DownloadAppPage } from './pages/DownloadAppPage';
import { LoginPage } from './pages/LoginPage';
import { MenuPage } from './pages/MenuPage';
import { TrackingPage } from './pages/TrackingPage';
import { AdminCatalogPage } from './pages/admin/AdminCatalogPage';
import { AdminCustomersPage } from './pages/admin/AdminCustomersPage';
import { AdminHomePage } from './pages/admin/AdminHomePage';
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminNotificationsPage } from './pages/admin/AdminNotificationsPage';
import { AdminOrdersPage } from './pages/admin/AdminOrdersPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AdminStaffPage } from './pages/admin/AdminStaffPage';
import { CashierPage } from './pages/staff/CashierPage';
import { DriverPage } from './pages/staff/DriverPage';
import { KitchenPage } from './pages/staff/KitchenPage';
import { WaiterPage } from './pages/staff/WaiterPage';
import { SuperadminPage } from './pages/superadmin/SuperadminPage';

export function App() {
  const isNative = Capacitor.isNativePlatform();

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={isNative ? <Navigate to="/login" replace /> : <MenuPage />} />
        <Route path="/m/:slug" element={<MenuPage />} />
        <Route path="/pedido/:token" element={<TrackingPage />} />
        <Route path="/login" element={<LoginPage />} />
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
          <Route path="ajustes" element={<AdminSettingsPage />} />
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

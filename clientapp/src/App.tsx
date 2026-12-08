import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { AppShell } from './components/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { PublicLookupPage } from './pages/PublicLookupPage';
import { VehiclesPage } from './pages/VehiclesPage';
import { PdiChecklistPage } from './pages/PdiChecklistPage';
import { DeliveryOrdersPage } from './pages/DeliveryOrdersPage';
import { TransfersPage } from './pages/TransfersPage';
import { TransportsPage } from './pages/TransportsPage';
import { DeliveryMinutesPage } from './pages/DeliveryMinutesPage';
import { RetrievesPage } from './pages/RetrievesPage';
import { ClaimsPage } from './pages/ClaimsPage';
import { RecallsPage } from './pages/RecallsPage';
import { DocRequestsPage } from './pages/DocRequestsPage';
import { FleetTelemetryPage } from './pages/FleetTelemetryPage';
import { BiReportsPage } from './pages/BiReportsPage';
import { MasterDataPage } from './pages/MasterDataPage';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppShell>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/lookup" element={<PublicLookupPage />} />
            <Route path="/vehicles" element={<VehiclesPage />} />
            <Route path="/pdi" element={<PdiChecklistPage />} />
            <Route path="/delivery-orders" element={<DeliveryOrdersPage />} />
            <Route path="/transfers" element={<TransfersPage />} />
            <Route path="/transports" element={<TransportsPage />} />
            <Route path="/minutes" element={<DeliveryMinutesPage />} />
            <Route path="/retrieves" element={<RetrievesPage />} />
            <Route path="/claims" element={<ClaimsPage />} />
            <Route path="/recalls" element={<RecallsPage />} />
            <Route path="/docreqs" element={<DocRequestsPage />} />
            <Route path="/fleet" element={<FleetTelemetryPage />} />
            <Route path="/reports" element={<BiReportsPage />} />
            <Route path="/masters/models" element={<MasterDataPage kind="models" />} />
            <Route path="/masters/colors" element={<MasterDataPage kind="colors" />} />
            <Route path="/masters/storages" element={<MasterDataPage kind="storages" />} />
            <Route path="/masters/dealers" element={<MasterDataPage kind="dealers" />} />
            <Route path="/masters/warranty-policies" element={<MasterDataPage kind="warranty-policies" />} />
            <Route path="/masters/transporters" element={<MasterDataPage kind="transporters" />} />
            <Route path="/masters/pdi-templates" element={<MasterDataPage kind="pdi-templates" />} />
            <Route path="/masters/routes" element={<MasterDataPage kind="routes" />} />
            <Route path="/masters/frt-rates" element={<MasterDataPage kind="frt-rates" />} />
            <Route path="/masters/reg-centers" element={<MasterDataPage kind="reg-centers" />} />
            <Route path="/masters/fee-schedules" element={<MasterDataPage kind="fee-schedules" />} />
            <Route path="/masters/owners" element={<MasterDataPage kind="owners" />} />
            <Route path="/masters/fleets" element={<MasterDataPage kind="fleets" />} />
            <Route path="/masters/maintenance-plans" element={<MasterDataPage kind="maintenance-plans" />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </BrowserRouter>
    </AuthProvider>
  );
}
export default App;

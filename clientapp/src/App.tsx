import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { getAccessToken } from './api/client';
import { VinaCopilotDrawer, VinaPageExportProvider, VinaI18nProvider } from './vinacore-ui/index.js';
import { AppShell } from './components/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { PublicLookupPage } from './pages/PublicLookupPage';
import { publicVinOwned } from './pages/vehiclePublicLookupModel';
import { VehiclesPage } from './pages/VehiclesPage';
import { VehicleDossierPage } from './pages/VehicleDossierPage';
import { PdiChecklistPage } from './pages/PdiChecklistPage';
import { PdiDetailPage } from './pages/PdiDetailPage';
import DigitalPdi360Page from './pages/DigitalPdi360Page.jsx';
import { DeliveryOrdersPage } from './pages/DeliveryOrdersPage';
import { DeliveryOrderDetailPage } from './pages/DeliveryOrderDetailPage';
import { TransfersPage } from './pages/TransfersPage';
import { TransportsPage } from './pages/TransportsPage';
import { DeliveryMinutesPage } from './pages/DeliveryMinutesPage';
import { DeliveryMinuteDetailPage } from './pages/DeliveryMinuteDetailPage';
import { RetrievesPage } from './pages/RetrievesPage';
import { ClaimsPage } from './pages/ClaimsPage';
import { ClaimDetailPage } from './pages/ClaimDetailPage';
import { RecallsPage } from './pages/RecallsPage';
import { VehicleRecallDetailPage } from './pages/VehicleRecallDetailPage';
import { VehicleMovementDetailPage } from './pages/VehicleMovementDetailPage';
import { DocRequestsPage } from './pages/DocRequestsPage';
import { FleetTelemetryPage } from './pages/FleetTelemetryPage';
import { BiReportsPage } from './pages/BiReportsPage';
import { MasterDataPage } from './pages/MasterDataPage';

function GlobalCopilotMount() {
  const { session } = useAuth();
  const roleLabel = session?.roles?.length ? session.roles.join(', ') : 'Điều vận VIN · Kho xe · Sales';
  return (
    <VinaCopilotDrawer
      key={session?.email || 'guest'}
      botName="VinFleetCopilot"
      ssoLoginUrl="/api/auth/sso/login"
      providerLabel="Gemini 3.5 Flash"
      roleLabel={roleLabel}
      authToken={getAccessToken() || null}
      suggestedPrompts={[
        'Tra cứu vòng đời VIN KMHCT41DBRU000005',
        'Danh sách xe tồn kho quá 60 ngày',
        'Kiểm tra chiến dịch triệu hồi an toàn',
        'Giữ chỗ VIN KMHCT41DBRU000008 đại lý VN001 cho khách Nguyễn Văn An 0903123456'
      ]}
      welcomeMessage="Xin chào! Tôi là VinFleetCopilot — tra cứu vòng đời VIN/PDI, cảnh báo Stop-Sale, xe tồn >60 ngày và giữ chỗ VIN (luôn qua Thẻ Xác Nhận)."
    />
  );
}

function LegacyApp() {
  return (
    <VinaI18nProvider>
    <AuthProvider>
      <VinaPageExportProvider>

          <AppShell>
            <Routes>
              <Route path="/" element={<DashboardPage />} />

              <Route path="/vehicles" element={<VehiclesPage />} />
              <Route path="/vehicles/:vin" element={<VehicleDossierPage />} />
              <Route path="/pdi" element={<PdiChecklistPage />} />
              <Route path="/pdi-360" element={<DigitalPdi360Page />} />
              <Route path="/pdi/new" element={<PdiDetailPage />} />
              <Route path="/pdi/:id" element={<PdiDetailPage />} />
              <Route path="/delivery-orders" element={<DeliveryOrdersPage />} />
              <Route path="/delivery-orders/new" element={<DeliveryOrderDetailPage />} />
              <Route path="/delivery-orders/:doNo" element={<DeliveryOrderDetailPage />} />
              <Route path="/transfers" element={<TransfersPage />} />
              <Route path="/transfers/:id" element={<VehicleMovementDetailPage movementType="transfer" />} />
              <Route path="/transports" element={<TransportsPage />} />
              <Route path="/transports/:id" element={<VehicleMovementDetailPage movementType="transport" />} />
              <Route path="/minutes" element={<DeliveryMinutesPage />} />
              <Route path="/minutes/:id" element={<DeliveryMinuteDetailPage />} />
              <Route path="/delivery-minutes" element={<DeliveryMinutesPage />} />
              <Route path="/delivery-minutes/:id" element={<DeliveryMinuteDetailPage />} />
              <Route path="/retrieves" element={<RetrievesPage />} />
              <Route path="/retrieves/:id" element={<VehicleMovementDetailPage movementType="retrieve" />} />
              <Route path="/claims" element={<ClaimsPage />} />
              <Route path="/claims/new" element={<ClaimDetailPage />} />
              <Route path="/claims/:claimNo" element={<ClaimDetailPage />} />
              <Route path="/recalls" element={<RecallsPage />} />
              <Route path="/recalls/:id" element={<VehicleRecallDetailPage />} />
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
          <GlobalCopilotMount />

      </VinaPageExportProvider>
    </AuthProvider>
    </VinaI18nProvider>
  );
}
function AppOwner() {
  const loc = useLocation();
  if (publicVinOwned(loc.pathname) || publicVinOwned(window.location.pathname))
    return <PublicLookupPage key={loc.key + loc.pathname + loc.search + loc.hash} />;
  return <LegacyApp />;
}

export function App() {
  return <BrowserRouter><AppOwner /></BrowserRouter>;
}
export default App;

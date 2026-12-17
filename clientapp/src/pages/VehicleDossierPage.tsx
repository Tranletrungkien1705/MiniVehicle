import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BatteryCharging,
  ClipboardCheck,
  FileText,
  Gauge,
  GitCommitHorizontal,
  Lock,
  Printer,
  RefreshCw,
  ShieldAlert,
  Truck,
  Unlock,
  Wrench
} from 'lucide-react';
import { apiFetch, downloadExport } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { openVinaPdfPreview } from '../vinacore-ui/index.js';
import { LIFECYCLE_STAGES, LifecycleStepper, StatusBadge } from '../components/UiPrimitives';
import { VehicleMediaAttachmentsView, VehicleMediaInputs, VehicleThumbnail } from '../utils/mediaUtils';

type DossierTab = 'lifecycle' | 'pdi' | 'logistics' | 'warranty' | 'telemetry';

export function VehicleDossierPage() {
  const { vin: rawVin } = useParams();
  const vin = decodeURIComponent(rawVin || '').trim().toUpperCase();
  const navigate = useNavigate();
  const { notify } = useAuth();

  const [activeTab, setActiveTab] = useState<DossierTab>('lifecycle');
  const [loading, setLoading] = useState(true);
  const [dossier, setDossier] = useState<any>(null);
  const [dealers, setDealers] = useState<any[]>([]);
  const [storages, setStorages] = useState<any[]>([]);
  const [pdiRecords, setPdiRecords] = useState<any[]>([]);
  const [deliveryOrders, setDeliveryOrders] = useState<any[]>([]);
  const [transports, setTransports] = useState<any[]>([]);
  const [minutes, setMinutes] = useState<any[]>([]);
  const [claims, setClaims] = useState<any[]>([]);
  const [stopSaleInfo, setStopSaleInfo] = useState<any>(null);
  const [telemetry, setTelemetry] = useState<any[]>([]);
  const [compliance, setCompliance] = useState<any[]>([]);
  const [maintSchedules, setMaintSchedules] = useState<any[]>([]);

  const [showTransitionForm, setShowTransitionForm] = useState(false);
  const [stageForm, setStageForm] = useState({
    targetStage: 'YardIn',
    dealerCode: '',
    storageCode: '',
    customClearanceNo: '',
    cocNo: '',
    plateNo: '',
    odoKm: '0',
    note: ''
  });
  const [submittingStage, setSubmittingStage] = useState(false);

  const [lockReason, setLockReason] = useState('');
  const [showLockPanel, setShowLockPanel] = useState(false);

  const [regForm, setRegForm] = useState({
    plateNo: '',
    registrationTaxRef: '',
    inspectionExpiry: '',
    insuranceExpiry: '',
    note: ''
  });
  const [mediaForm, setMediaForm] = useState({ imageUrl: '', videoUrl: '', pdfUrl: '' });
  const [editingMedia, setEditingMedia] = useState(false);
  const [savingMedia, setSavingMedia] = useState(false);

  const loadAll = useCallback(async () => {
    if (!vin) return;
    setLoading(true);
    try {
      const [
        histRes,
        dealersRes,
        storagesRes,
        pdiRes,
        doRes,
        trRes,
        dmnRes,
        clmRes,
        stopRes,
        telRes,
        compRes,
        maintRes
      ] = await Promise.all([
        apiFetch(`/api/vehicles/${encodeURIComponent(vin)}/history`),
        apiFetch('/api/v1/masters/dealers?pageSize=50').catch(() => ({ items: [] })),
        apiFetch('/api/v1/masters/storages?pageSize=50').catch(() => ({ items: [] })),
        apiFetch(`/api/v1/pdi/records?vin=${encodeURIComponent(vin)}`).catch(() => ({ items: [] })),
        apiFetch('/api/delivery-orders').catch(() => ({ items: [] })),
        apiFetch(`/api/transport-requests?vin=${encodeURIComponent(vin)}`).catch(() => ({ items: [] })),
        apiFetch(`/api/delivery-minutes?vin=${encodeURIComponent(vin)}`).catch(() => ({ items: [] })),
        apiFetch(`/api/claims?vin=${encodeURIComponent(vin)}`).catch(() => ({ items: [] })),
        apiFetch('/api/v1/recalls/stop-sale-vins').catch(() => ({ items: [] })),
        apiFetch(`/api/v1/fleet/telemetry?vin=${encodeURIComponent(vin)}`).catch(() => ({ items: [] })),
        apiFetch(`/api/v1/compliance/dossiers?vin=${encodeURIComponent(vin)}`).catch(() => ({ items: [] })),
        apiFetch(`/api/v1/fleet/maintenance-schedules?vin=${encodeURIComponent(vin)}`).catch(() => ({ items: [] }))
      ]);

      setDossier(histRes);
      setDealers(dealersRes.items || []);
      setStorages(storagesRes.items || []);
      setPdiRecords(pdiRes.items || []);
      setDeliveryOrders((doRes.items || []).filter((o: any) => (o.vins || []).some((v: string) => v.toUpperCase() === vin)));
      setTransports(trRes.items || []);
      setMinutes(dmnRes.items || []);
      setClaims(clmRes.items || []);
      setStopSaleInfo((stopRes.items || []).find((x: any) => String(x.vin || '').toUpperCase() === vin) || null);
      setTelemetry(telRes.items || []);
      setCompliance(compRes.items || []);
      setMaintSchedules(maintRes.items || []);

      setStageForm({
        targetStage: histRes.lifecycleStage || 'YardIn',
        dealerCode: histRes.dealerCode || '',
        storageCode: histRes.storageCode || 'KHO-NB01',
        customClearanceNo: histRes.customClearanceNo || '',
        cocNo: histRes.cocNo || '',
        plateNo: histRes.plateNo || '',
        odoKm: String(histRes.currentOdoKm ?? 0),
        note: ''
      });
      setRegForm({
        plateNo: histRes.plateNo || '',
        registrationTaxRef: histRes.registrationTaxRef || '',
        inspectionExpiry: histRes.inspectionExpiry ? String(histRes.inspectionExpiry).slice(0, 10) : '',
        insuranceExpiry: histRes.insuranceExpiry ? String(histRes.insuranceExpiry).slice(0, 10) : '',
        note: ''
      });
      setMediaForm({
        imageUrl: histRes.imageUrl || '',
        videoUrl: histRes.videoUrl || '',
        pdfUrl: histRes.pdfUrl || ''
      });
    } catch (e: any) {
      notify(false, e?.message || `Không tìm thấy hồ sơ VIN ${vin}`);
    } finally {
      setLoading(false);
    }
  }, [vin, notify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleTransitionStage = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingStage(true);
    try {
      await apiFetch(`/api/v1/vehicles/${encodeURIComponent(vin)}/lifecycle`, {
        method: 'POST',
        body: {
          targetStage: stageForm.targetStage,
          dealerCode: stageForm.dealerCode || null,
          storageCode: stageForm.storageCode || null,
          customClearanceNo: stageForm.customClearanceNo || null,
          cocNo: stageForm.cocNo || null,
          plateNo: stageForm.plateNo || null,
          odoKm: stageForm.odoKm !== '' ? Number(stageForm.odoKm) : null,
          note: stageForm.note || null
        }
      });
      notify(true, `Đã chuyển giai đoạn vòng đời VIN ${vin} → ${stageForm.targetStage}`);
      setShowTransitionForm(false);
      await loadAll();
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setSubmittingStage(false);
    }
  };

  const handleStopSaleToggle = async (lock: boolean) => {
    try {
      await apiFetch(`/api/v1/vehicles/${encodeURIComponent(vin)}/stop-sale-lock`, {
        method: 'POST',
        body: { lock, reason: lockReason.trim() || (lock ? 'Khóa kiểm soát Stop-Sale' : 'Mở khóa xuất kho VIN') }
      });
      notify(true, lock ? `Đã khóa Stop-Sale VIN ${vin}` : `Đã mở khóa xuất kho VIN ${vin}`);
      setShowLockPanel(false);
      setLockReason('');
      await loadAll();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleCompleteRework = async (pdiId: number) => {
    try {
      await apiFetch(`/api/v1/pdi/records/${pdiId}/complete-rework`, {
        method: 'POST',
        body: { note: 'Hoàn tất khắc phục lỗi PDI và tái kiểm tra đạt 100%', inspectorName: 'KCS Xưởng PDI' }
      });
      notify(true, 'Đã chốt hoàn tất Rework PDI — xe sẵn sàng phân bổ.');
      await loadAll();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleUpdateRegInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/v1/vehicles/${encodeURIComponent(vin)}/registration-inspection`, {
        method: 'POST',
        body: {
          plateNo: regForm.plateNo || null,
          registrationTaxRef: regForm.registrationTaxRef || null,
          inspectionExpiry: regForm.inspectionExpiry || null,
          insuranceExpiry: regForm.insuranceExpiry || null,
          note: regForm.note || null
        }
      });
      notify(true, `Đã cập nhật thông tin đăng ký / đăng kiểm cho VIN ${vin}`);
      await loadAll();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleSaveMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMedia(true);
    try {
      await apiFetch(`/api/vehicles/${encodeURIComponent(vin)}/media`, {
        method: 'PUT',
        body: {
          imageUrl: mediaForm.imageUrl,
          videoUrl: mediaForm.videoUrl,
          pdfUrl: mediaForm.pdfUrl
        }
      });
      notify(true, `Đã lưu Ảnh / Video / Tài liệu PDF cho VIN ${vin}`);
      setEditingMedia(false);
      await loadAll();
    } catch (e: any) {
      notify(false, e?.message || 'Không lưu được thông tin Media xe.');
    } finally {
      setSavingMedia(false);
    }
  };

  const handlePrintDossier = async () => {
    try {
      const pdfUrl = `/api/v1/export/vehicles/${encodeURIComponent(vin)}/dossier.pdf`;
      const opened = openVinaPdfPreview(pdfUrl, `Lý lịch Hồ sơ Xe — ${vin}`, `ly-lich-${vin}.pdf`, {
        onDownload: () => void downloadExport(pdfUrl, `ly-lich-${vin}.pdf`)
      });
      if (!opened) {
        await downloadExport(pdfUrl, `ly-lich-${vin}.pdf`);
      }
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const historyList = useMemo(() => (dossier?.history || []).slice().reverse(), [dossier]);
  const openCampaigns = stopSaleInfo?.openCampaigns || [];
  const isManualLocked = Boolean(stopSaleInfo?.manualLock || dossier?.lifecycleStage === 'StopSaleLocked');
  const warrantyDaysLeft = useMemo(() => {
    if (!dossier?.warrantyEnd) return null;
    const diff = Math.ceil((new Date(dossier.warrantyEnd).getTime() - Date.now()) / 86400000);
    return diff;
  }, [dossier]);

  if (loading && !dossier) {
    return (
      <div className="mv-card" style={{ padding: 32, textAlign: 'center', color: '#64748b' }}>
        Đang tải Hồ sơ Xe VIN <strong className="mono">{vin}</strong>...
      </div>
    );
  }

  if (!dossier) {
    return (
      <div className="mv-card" style={{ padding: 28 }}>
        <button type="button" className="btn outline xs" onClick={() => navigate('/vehicles')} style={{ marginBottom: 12 }}>
          <ArrowLeft size={13} /> Quay lại danh sách xe
        </button>
        <h3 style={{ margin: '0 0 6px' }}>Không tìm thấy hồ sơ xe VIN {vin}</h3>
        <p style={{ color: '#64748b', margin: 0 }}>Kiểm tra lại mã số khung hoặc quay lại danh mục kho xe VIN.</p>
      </div>
    );
  }

  return (
    <div>
      {/* Breadcrumb & Back */}
      <div className="mv-detail-bar">
        <div className="mv-detail-crumb">
          <button type="button" className="btn outline xs" onClick={() => navigate('/vehicles')}>
            <ArrowLeft size={13} /> Quay lại
          </button>
          <Link to="/vehicles" style={{ color: 'var(--brand)', fontWeight: 600, textDecoration: 'none' }}>
            Hồ sơ Xe (VIN)
          </Link>
          <span>/</span>
          <strong className="mono" style={{ color: 'var(--text)' }}>{dossier.vin}</strong>
        </div>
        <button type="button" className="btn outline xs" onClick={() => void loadAll()}>
          <RefreshCw size={12} /> Làm mới
        </button>
      </div>

      {/* Hero Header + Action Bar + 11-Stage Stepper */}
      <div className="mv-detail-hero">
        <div className="mv-detail-hero-top">
          <div className="mv-detail-title-wrap">
            <VehicleThumbnail
              src={dossier.imageUrl}
              model={dossier.model}
              color={dossier.color}
              vin={dossier.vin}
              width={84}
              height={58}
            />
            <div style={{ minWidth: 0 }}>
              <h1 className="mv-detail-title">
                <span className="mono">{dossier.vin}</span>
                <StatusBadge value={dossier.lifecycleStage || dossier.status} />
                <StatusBadge value={dossier.pdiStatus} />
                {stopSaleInfo?.isLocked && <span className="badge err">Stop-Sale Locked</span>}
              </h1>
              <div className="mv-detail-sub">
                <strong>{dossier.model}</strong>
                <span>·</span>
                <span>{dossier.specCode || 'STD'}</span>
                <span>·</span>
                <span>{dossier.color || '—'} ({dossier.modelYear || '—'})</span>
                <span>·</span>
                <span>Nhiên liệu: <strong>{dossier.fuelType || 'ICE'}</strong></span>
                <span>·</span>
                <span>Kho: <strong className="mono">{dossier.storageCode || '—'}</strong></span>
                {dossier.plateNo && (
                  <>
                    <span>·</span>
                    <span className="mono" style={{ color: 'var(--teal)', fontWeight: 700 }}>Biển số: {dossier.plateNo}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="mv-detail-actions">
            <button
              type="button"
              className="btn"
              onClick={() => {
                setActiveTab('lifecycle');
                setShowTransitionForm((v) => !v);
              }}
            >
              <GitCommitHorizontal size={14} /> Chuyển giai đoạn
            </button>
            <button
              type="button"
              className="btn teal"
              onClick={() => navigate(`/pdi/new?vin=${encodeURIComponent(dossier.vin)}`)}
            >
              <ClipboardCheck size={14} /> Thực hiện PDI
            </button>
            {dossier.status === 'Delivered' && (
              <button
                type="button"
                className="btn outline"
                onClick={() => navigate(`/claims/new?vin=${encodeURIComponent(dossier.vin)}`)}
              >
                <Wrench size={14} /> Tạo Claim BH
              </button>
            )}
            <button type="button" className="btn outline" onClick={() => void handlePrintDossier()}>
              <Printer size={14} /> In Lý lịch VIN
            </button>
          </div>
        </div>

        {/* 11-stage VIN Lifecycle Stepper */}
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
            Chuỗi Máy trạng thái Vòng đời VIN (11 bước vận hành &amp; Đóng hồ sơ)
          </div>
          <LifecycleStepper stage={dossier.lifecycleStage} />
        </div>
      </div>

      {/* KPI Strip */}
      <div className="mv-kpis">
        <div className="mv-kpi">
          <div className="mv-kpi-label">ODO Hiện tại</div>
          <div className="mv-kpi-val">{Number(dossier.currentOdoKm || 0).toLocaleString('vi-VN')} km</div>
          <div className="mv-kpi-sub">Số máy: <span className="mono">{dossier.engineNo || '—'}</span></div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Đại lý / Chủ xe</div>
          <div className="mv-kpi-val" style={{ fontSize: 18, color: 'var(--text)' }}>{dossier.dealerCode || 'Kho OEM'}</div>
          <div className="mv-kpi-sub">{dossier.ownerName ? `${dossier.ownerName} (${dossier.ownerPhone || '—'})` : 'Chưa bàn giao khách cuối'}</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Bảo hành Chính hãng</div>
          <div className="mv-kpi-val" style={{ fontSize: 18, color: warrantyDaysLeft != null && warrantyDaysLeft > 0 ? 'var(--ok)' : 'var(--text-muted)' }}>
            {dossier.warrantyEnd ? new Date(dossier.warrantyEnd).toLocaleDateString('vi-VN') : 'Chưa kích hoạt'}
          </div>
          <div className="mv-kpi-sub">
            {warrantyDaysLeft != null ? (warrantyDaysLeft > 0 ? `Còn ${warrantyDaysLeft} ngày (${dossier.warrantyMonths}T)` : 'Đã hết hạn BH') : `Thời hạn ${dossier.warrantyMonths || 36} tháng sau giao`}
          </div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Giá sỉ / Niêm yết</div>
          <div className="mv-kpi-val" style={{ fontSize: 18, color: 'var(--teal)' }}>
            {Number(dossier.wholesalePrice || 0).toLocaleString('vi-VN')} đ
          </div>
          <div className="mv-kpi-sub">MSRP: {Number(dossier.msrpPrice || 0).toLocaleString('vi-VN')} đ</div>
        </div>
      </div>

      {/* 5 Structured Workspace Tabs */}
      <div className="mv-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={activeTab === 'lifecycle'} className={`mv-tab ${activeTab === 'lifecycle' ? 'active' : ''}`} onClick={() => setActiveTab('lifecycle')}>
          <GitCommitHorizontal size={14} /> 1. Vòng đời 11 bước &amp; Thông số
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'pdi'} className={`mv-tab ${activeTab === 'pdi' ? 'active' : ''}`} onClick={() => setActiveTab('pdi')}>
          <ClipboardCheck size={14} /> 2. PDI &amp; Rework ({pdiRecords.length})
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'logistics'} className={`mv-tab ${activeTab === 'logistics' ? 'active' : ''}`} onClick={() => setActiveTab('logistics')}>
          <Truck size={14} /> 3. Vận tải &amp; Lệnh xuất xe ({deliveryOrders.length + transports.length})
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'warranty'} className={`mv-tab ${activeTab === 'warranty' ? 'active' : ''}`} onClick={() => setActiveTab('warranty')}>
          <ShieldAlert size={14} /> 4. Bảo hành &amp; Triệu hồi ({claims.length + openCampaigns.length})
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'telemetry'} className={`mv-tab ${activeTab === 'telemetry' ? 'active' : ''}`} onClick={() => setActiveTab('telemetry')}>
          <Gauge size={14} /> 5. Telemetry / EV SOH &amp; Lịch sử TT79
        </button>
      </div>

      {/* TAB 1: Vòng đời 11 bước & Thông số */}
      {activeTab === 'lifecycle' && (
        <div>
          {showTransitionForm && (
            <form onSubmit={handleTransitionStage} className="mv-card" style={{ borderColor: 'var(--brand)', background: '#f8fafc' }}>
              <div className="mv-card-head">
                <h3 className="mv-card-title">Chuyển trạng thái Vòng đời VIN ({dossier.lifecycleStage} → Đích)</h3>
                <button type="button" className="btn outline xs" onClick={() => setShowTransitionForm(false)}>Thu gọn</button>
              </div>
              <div className="mv-form-grid">
                <div className="mv-field">
                  <label>Giai đoạn đích *</label>
                  <select className="mv-select" value={stageForm.targetStage} onChange={(e) => setStageForm({ ...stageForm, targetStage: e.target.value })}>
                    {LIFECYCLE_STAGES.map((st) => (
                      <option key={st.key} value={st.key}>{st.key} — {st.label}</option>
                    ))}
                  </select>
                </div>
                <div className="mv-field">
                  <label>Đại lý</label>
                  <select className="mv-select" value={stageForm.dealerCode} onChange={(e) => setStageForm({ ...stageForm, dealerCode: e.target.value })}>
                    <option value="">-- Kho OEM / Chưa gán --</option>
                    {dealers.map((d) => (
                      <option key={d.dealerCode} value={d.dealerCode}>{d.dealerCode} — {d.dealerName}</option>
                    ))}
                  </select>
                </div>
                <div className="mv-field">
                  <label>Kho bãi</label>
                  <select className="mv-select" value={stageForm.storageCode} onChange={(e) => setStageForm({ ...stageForm, storageCode: e.target.value })}>
                    {storages.length > 0 ? storages.map((s) => (
                      <option key={s.storageCode} value={s.storageCode}>{s.storageCode} — {s.storageName}</option>
                    )) : <option value={stageForm.storageCode || 'KHO-NB01'}>{stageForm.storageCode || 'KHO-NB01'}</option>}
                  </select>
                </div>
                <div className="mv-field">
                  <label>ODO hiện tại (km)</label>
                  <input className="mv-input" type="number" min={dossier.currentOdoKm || 0} value={stageForm.odoKm} onChange={(e) => setStageForm({ ...stageForm, odoKm: e.target.value })} />
                </div>
                <div className="mv-field">
                  <label>Số tờ khai Hải quan / COC</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <input className="mv-input mono" placeholder="Số TK HQ" value={stageForm.customClearanceNo} onChange={(e) => setStageForm({ ...stageForm, customClearanceNo: e.target.value })} />
                    <input className="mv-input mono" placeholder="Số COC" value={stageForm.cocNo} onChange={(e) => setStageForm({ ...stageForm, cocNo: e.target.value })} />
                  </div>
                </div>
                <div className="mv-field">
                  <label>Biển số đăng ký</label>
                  <input className="mv-input mono" value={stageForm.plateNo} onChange={(e) => setStageForm({ ...stageForm, plateNo: e.target.value })} placeholder="30K-888.99" />
                </div>
                <div className="mv-field" style={{ gridColumn: '1 / -1' }}>
                  <label>Ghi chú chuyển giai đoạn</label>
                  <input className="mv-input" value={stageForm.note} onChange={(e) => setStageForm({ ...stageForm, note: e.target.value })} placeholder="Ghi chú biên bản, chứng từ thông quan hoặc bàn giao..." />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                <button type="button" className="btn outline" onClick={() => setShowTransitionForm(false)}>Hủy</button>
                <button type="submit" className="btn" disabled={submittingStage}>{submittingStage ? 'Đang lưu...' : 'Xác nhận chuyển giai đoạn'}</button>
              </div>
            </form>
          )}

          <div className="mv-card">
            <div className="mv-card-head">
              <h3 className="mv-card-title">Thông số Kỹ thuật &amp; Chứng từ Xuất xưởng</h3>
              <button type="button" className="btn outline xs" onClick={() => setShowTransitionForm((v) => !v)}>
                <GitCommitHorizontal size={12} /> {showTransitionForm ? 'Ẩn form chuyển bước' : 'Chuyển giai đoạn'}
              </button>
            </div>
            <div className="mv-kv-grid">
              <div className="mv-kv-item"><div className="mv-kv-label">Số khung VIN</div><div className="mv-kv-val mono">{dossier.vin}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Số máy (EngineNo)</div><div className="mv-kv-val mono">{dossier.engineNo || '—'}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Dòng xe / Phiên bản</div><div className="mv-kv-val">{dossier.model} ({dossier.specCode || 'STD'})</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Màu sắc / Năm SX</div><div className="mv-kv-val">{dossier.color || '—'} · {dossier.modelYear || '—'}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Nhiên liệu / Pin EV</div><div className="mv-kv-val">{dossier.fuelType || 'ICE'}{dossier.batteryCapacityKwh ? ` · ${dossier.batteryCapacityKwh} kWh` : ''}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Ngày nhập kho / Cảng</div><div className="mv-kv-val">{dossier.portArrivalDate ? new Date(dossier.portArrivalDate).toLocaleDateString('vi-VN') : '—'}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Tờ khai HQ / COC</div><div className="mv-kv-val mono">{dossier.customClearanceNo || '—'} / {dossier.cocNo || '—'}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Ngày giao / Hạn ĐK</div><div className="mv-kv-val">{dossier.deliveredAt ? new Date(dossier.deliveredAt).toLocaleDateString('vi-VN') : 'Chưa giao'} · ĐK: {dossier.inspectionExpiry ? new Date(dossier.inspectionExpiry).toLocaleDateString('vi-VN') : '—'}</div></div>
            </div>
          </div>

          <div className="mv-card">
            <div className="mv-card-head">
              <h3 className="mv-card-title">Hình ảnh, Video kiểm tra &amp; Tài liệu PDF của Xe</h3>
              <button type="button" className="btn outline xs" onClick={() => setEditingMedia((v) => !v)}>
                {editingMedia ? 'Đóng chỉnh sửa Media' : 'Cập nhật Ảnh / Video / PDF'}
              </button>
            </div>
            <VehicleMediaAttachmentsView
              imageUrl={dossier.imageUrl}
              videoUrl={dossier.videoUrl}
              pdfUrl={dossier.pdfUrl}
              model={dossier.model}
              color={dossier.color}
              vin={dossier.vin}
            />
            {editingMedia && (
              <form onSubmit={handleSaveMedia} style={{ marginTop: 12 }}>
                <VehicleMediaInputs
                  imageUrl={mediaForm.imageUrl}
                  videoUrl={mediaForm.videoUrl}
                  pdfUrl={mediaForm.pdfUrl}
                  ownerId={dossier.vin}
                  model={dossier.model}
                  color={dossier.color}
                  onChangeImage={(val) => setMediaForm((prev) => ({ ...prev, imageUrl: val }))}
                  onChangeVideo={(val) => setMediaForm((prev) => ({ ...prev, videoUrl: val }))}
                  onChangePdf={(val) => setMediaForm((prev) => ({ ...prev, pdfUrl: val }))}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
                  <button type="button" className="btn outline xs" onClick={() => setEditingMedia(false)}>Hủy</button>
                  <button type="submit" className="btn xs" disabled={savingMedia}>
                    {savingMedia ? 'Đang lưu...' : 'Lưu Media hồ sơ xe'}
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="mv-card">
            <div className="mv-card-head">
              <h3 className="mv-card-title">Nhật ký Audit Timeline Vòng đời VIN ({historyList.length} sự kiện)</h3>
              <button type="button" className="btn outline xs" onClick={() => void downloadExport(`/api/v1/export/vehicles/${encodeURIComponent(dossier.vin)}/dossier.pdf`, `ly-lich-${dossier.vin}.pdf`)}>
                <FileText size={12} /> Tải PDF Lý lịch
              </button>
            </div>
            <div className="mv-table-wrap">
              <table className="mv-table" data-no-row-detail="true">
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Mốc sự kiện</th>
                    <th>Chứng từ nguồn</th>
                    <th style={{ textAlign: 'right' }}>ODO (km)</th>
                    <th>Chi tiết</th>
                  </tr>
                </thead>
                <tbody>
                  {historyList.length === 0 ? (
                    <tr><td colSpan={5} style={{ textAlign: 'center', color: '#64748b', padding: 18 }}>Chưa có sự kiện nào.</td></tr>
                  ) : historyList.map((h: any, idx: number) => (
                    <tr key={idx}>
                      <td className="mono">{new Date(h.at).toLocaleString('vi-VN')}</td>
                      <td><StatusBadge value={h.kind} /></td>
                      <td className="mono">{h.sourceDocNo || '—'}</td>
                      <td style={{ textAlign: 'right' }} className="tnum">{h.odoKm != null ? Number(h.odoKm).toLocaleString('vi-VN') : '—'}</td>
                      <td>{h.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PDI & Rework */}
      {activeTab === 'pdi' && (
        <div className="mv-card">
          <div className="mv-card-head">
            <div>
              <h3 className="mv-card-title">Lịch sử Kiểm tra Tiền giao xe (PDI) &amp; Khắc phục Rework</h3>
              <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 2 }}>
                Trạng thái PDI hiện tại: <StatusBadge value={dossier.pdiStatus} /> {dossier.pdiNote && `— ${dossier.pdiNote}`}
              </div>
            </div>
            <button type="button" className="btn" onClick={() => navigate(`/pdi/new?vin=${encodeURIComponent(dossier.vin)}`)}>
              <ClipboardCheck size={14} /> + Thực hiện PDI mới
            </button>
          </div>
          <div className="mv-table-wrap">
            <table className="mv-table" data-no-row-detail="true">
              <thead>
                <tr>
                  <th>Mã phiếu PDI</th>
                  <th>Thời gian</th>
                  <th>KTV Thực hiện</th>
                  <th style={{ textAlign: 'right' }}>ODO</th>
                  <th>Đạt / Lỗi</th>
                  <th>Kết quả</th>
                  <th>Rework</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {pdiRecords.length === 0 ? (
                  <tr><td colSpan={8} style={{ textAlign: 'center', color: '#64748b', padding: 20 }}>Chưa có phiếu kiểm tra PDI đa điểm nào cho VIN này.</td></tr>
                ) : pdiRecords.map((r: any) => (
                  <tr key={r.id} className="mv-row-clickable" onDoubleClick={() => navigate(`/pdi/${r.id}`)}>
                    <td>
                      <button type="button" className="mv-code-link mono" onClick={() => navigate(`/pdi/${r.id}`)}>
                        {r.recordNo}
                      </button>
                    </td>
                    <td className="mono">{new Date(r.inspectedAt).toLocaleString('vi-VN')}</td>
                    <td>{r.inspectorName}</td>
                    <td style={{ textAlign: 'right' }} className="tnum">{Number(r.odoKm || 0).toLocaleString('vi-VN')} km</td>
                    <td>{r.passedCount} Đạt / <strong style={{ color: r.failedCount > 0 ? 'var(--err)' : 'inherit' }}>{r.failedCount} Lỗi</strong></td>
                    <td><StatusBadge value={r.overallResult} /></td>
                    <td><StatusBadge value={r.reworkStatus} /></td>
                    <td>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button type="button" className="btn outline xs" onClick={() => navigate(`/pdi/${r.id}`)}>Xem chi tiết</button>
                        {r.reworkStatus === 'Open' && (
                          <button type="button" className="btn ok xs" onClick={() => void handleCompleteRework(r.id)}>Chốt Rework</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Vận tải & Lệnh xuất xe */}
      {activeTab === 'logistics' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head">
              <h3 className="mv-card-title">Lệnh giao xe (Delivery Orders) liên quan ({deliveryOrders.length})</h3>
              <button type="button" className="btn outline xs" onClick={() => navigate('/delivery-orders/new')}>+ Lập lệnh DO mới</button>
            </div>
            <div className="mv-table-wrap">
              <table className="mv-table" data-no-row-detail="true">
                <thead>
                  <tr>
                    <th>Số DO</th>
                    <th>Loại</th>
                    <th>Đại lý</th>
                    <th style={{ textAlign: 'right' }}>Giá trị DO</th>
                    <th>Trạng thái</th>
                    <th>Ngày tạo</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {deliveryOrders.length === 0 ? (
                    <tr><td colSpan={7} style={{ textAlign: 'center', color: '#64748b', padding: 18 }}>VIN này chưa gắn với lệnh giao xe DO nào.</td></tr>
                  ) : deliveryOrders.map((o: any) => (
                    <tr key={o.doNo} className="mv-row-clickable" onDoubleClick={() => navigate(`/delivery-orders/${encodeURIComponent(o.doNo)}`)}>
                      <td>
                        <button type="button" className="mv-code-link mono" onClick={() => navigate(`/delivery-orders/${encodeURIComponent(o.doNo)}`)}>
                          {o.doNo}
                        </button>
                      </td>
                      <td>{o.orderType || 'Wholesale'}</td>
                      <td>{o.dealerCode}</td>
                      <td style={{ textAlign: 'right' }} className="tnum">{Number(o.totalValueVnd || 0).toLocaleString('vi-VN')} đ</td>
                      <td><StatusBadge value={o.status} /></td>
                      <td className="mono">{o.createdAt ? new Date(o.createdAt).toLocaleDateString('vi-VN') : '—'}</td>
                      <td>
                        <button type="button" className="btn outline xs" onClick={() => navigate(`/delivery-orders/${encodeURIComponent(o.doNo)}`)}>Mở DO</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mv-grid-2" style={{ marginBottom: 0 }}>
            <div className="mv-card" style={{ marginBottom: 0 }}>
              <div className="mv-card-head"><h3 className="mv-card-title">Chuyến xe lồng Logistics ({transports.length})</h3></div>
              <div className="mv-table-wrap">
                <table className="mv-table" data-no-row-detail="true">
                  <thead><tr><th>Mã VC</th><th>Nhà xe / Biển số</th><th>Tuyến</th><th>Trạng thái</th></tr></thead>
                  <tbody>
                    {transports.length === 0 ? (
                      <tr><td colSpan={4} style={{ textAlign: 'center', color: '#64748b', padding: 16 }}>Chưa có chuyến xe lồng.</td></tr>
                    ) : transports.map((t: any) => (
                      <tr key={t.transportReqNo}>
                        <td className="mono"><strong>{t.transportReqNo}</strong></td>
                        <td>{t.transporterCode || '—'} · <span className="mono">{t.truckPlateNo || '—'}</span></td>
                        <td>{t.fromStorage || '—'} → {t.toStorage || t.dealerCode}</td>
                        <td><StatusBadge value={t.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mv-card" style={{ marginBottom: 0 }}>
              <div className="mv-card-head"><h3 className="mv-card-title">Biên bản Giao nhận xe ({minutes.length})</h3></div>
              <div className="mv-table-wrap">
                <table className="mv-table" data-no-row-detail="true">
                  <thead><tr><th>Mã BB</th><th>Đại lý</th><th>Ngoại thất / ODO</th><th>Trạng thái</th></tr></thead>
                  <tbody>
                    {minutes.length === 0 ? (
                      <tr><td colSpan={4} style={{ textAlign: 'center', color: '#64748b', padding: 16 }}>Chưa có biên bản bàn giao.</td></tr>
                    ) : minutes.map((m: any) => (
                      <tr key={m.dlvMnNo}>
                        <td className="mono"><strong>{m.dlvMnNo}</strong></td>
                        <td>{m.dealerCode}</td>
                        <td>{m.exteriorCondition || 'OK'} · {m.odoKm} km</td>
                        <td><StatusBadge value={m.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Bảo hành & Triệu hồi (Recall) */}
      {activeTab === 'warranty' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Stop-Sale & Recall Status Card */}
          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head">
              <div>
                <h3 className="mv-card-title">Chiến dịch Triệu hồi (Recall) &amp; Khóa Stop-Sale</h3>
                <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 2 }}>
                  Trạng thái xuất kho: <strong>{stopSaleInfo?.lockReason || 'Sẵn sàng xuất kho'}</strong>
                </div>
              </div>
              {dossier.status !== 'Delivered' && (
                <button
                  type="button"
                  className={`btn xs ${isManualLocked ? 'ok' : 'danger'}`}
                  onClick={() => setShowLockPanel((v) => !v)}
                >
                  {isManualLocked ? <><Unlock size={12} /> Mở khóa Stop-Sale</> : <><Lock size={12} /> Khóa Stop-Sale thủ công</>}
                </button>
              )}
            </div>

            {showLockPanel && (
              <div className={`mv-inline-panel ${isManualLocked ? 'ok' : 'danger'}`} style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    className="mv-input"
                    style={{ flex: '1 1 280px' }}
                    placeholder={isManualLocked ? 'Lý do mở khóa xuất kho...' : 'Lý do khóa kiểm soát Stop-Sale...'}
                    value={lockReason}
                    onChange={(e) => setLockReason(e.target.value)}
                  />
                  <button type="button" className={`btn ${isManualLocked ? 'ok' : 'danger'}`} onClick={() => void handleStopSaleToggle(!isManualLocked)}>
                    {isManualLocked ? 'Xác nhận Mở khóa' : 'Xác nhận Khóa VIN'}
                  </button>
                  <button type="button" className="btn outline" onClick={() => setShowLockPanel(false)}>Hủy</button>
                </div>
              </div>
            )}

            {openCampaigns.length === 0 ? (
              <div style={{ padding: 14, borderRadius: 8, background: 'var(--ok-bg)', color: 'var(--ok)', fontSize: 13, fontWeight: 600 }}>
                Không có chiến dịch triệu hồi (Recall) nào đang mở đối với số khung VIN này.
              </div>
            ) : (
              <div className="mv-table-wrap">
                <table className="mv-table" data-no-row-detail="true">
                  <thead><tr><th>Mã chiến dịch</th><th>Nội dung triệu hồi</th><th>Mức độ</th></tr></thead>
                  <tbody>
                    {openCampaigns.map((rc: any) => (
                      <tr key={rc.code}>
                        <td className="mono"><strong>{rc.code}</strong></td>
                        <td><AlertTriangle size={13} style={{ verticalAlign: 'middle', color: 'var(--err)', marginRight: 6 }} />{rc.title}</td>
                        <td><StatusBadge value={rc.severity} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Warranty Claims Table */}
          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head">
              <h3 className="mv-card-title">Hồ sơ Yêu cầu Bảo hành (Warranty Claims) ({claims.length})</h3>
              {dossier.status === 'Delivered' && (
                <button type="button" className="btn xs" onClick={() => navigate(`/claims/new?vin=${encodeURIComponent(dossier.vin)}`)}>
                  + Tạo Claim Bảo hành
                </button>
              )}
            </div>
            <div className="mv-table-wrap">
              <table className="mv-table" data-no-row-detail="true">
                <thead>
                  <tr>
                    <th>Số Claim</th>
                    <th>Đại lý</th>
                    <th>Mô tả lỗi</th>
                    <th style={{ textAlign: 'right' }}>ODO</th>
                    <th style={{ textAlign: 'right' }}>Tổng chi phí</th>
                    <th>RMA</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {claims.length === 0 ? (
                    <tr><td colSpan={8} style={{ textAlign: 'center', color: '#64748b', padding: 18 }}>Chưa có yêu cầu bảo hành nào cho VIN này.</td></tr>
                  ) : claims.map((c: any) => (
                    <tr key={c.claimNo} className="mv-row-clickable" onDoubleClick={() => navigate(`/claims/${encodeURIComponent(c.claimNo)}`)}>
                      <td>
                        <button type="button" className="mv-code-link mono" onClick={() => navigate(`/claims/${encodeURIComponent(c.claimNo)}`)}>
                          {c.claimNo}
                        </button>
                      </td>
                      <td>{c.dealerCode}</td>
                      <td>{c.issue}</td>
                      <td style={{ textAlign: 'right' }} className="tnum">{Number(c.odoKm || 0).toLocaleString('vi-VN')} km</td>
                      <td style={{ textAlign: 'right' }} className="tnum"><strong>{Number(c.total || 0).toLocaleString('vi-VN')} đ</strong></td>
                      <td>{c.requiresRma ? <StatusBadge value={c.rmaStatus} /> : '—'}</td>
                      <td><StatusBadge value={c.status} /></td>
                      <td>
                        <button type="button" className="btn outline xs" onClick={() => navigate(`/claims/${encodeURIComponent(c.claimNo)}`)}>Chi tiết</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: Telemetry / EV SOH & Lịch sử TT79 */}
      {activeTab === 'telemetry' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* EV SOH & Registration Card */}
          <div className="mv-grid-2" style={{ marginBottom: 0 }}>
            <div className="mv-card" style={{ marginBottom: 0 }}>
              <div className="mv-card-head">
                <h3 className="mv-card-title"><BatteryCharging size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />Tình trạng Pin EV / ODO &amp; Bảo dưỡng</h3>
              </div>
              <div className="mv-kv-grid">
                <div className="mv-kv-item"><div className="mv-kv-label">Loại động cơ</div><div className="mv-kv-val">{dossier.fuelType || 'ICE'}</div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Dung lượng Pin EV</div><div className="mv-kv-val">{dossier.batteryCapacityKwh ? `${dossier.batteryCapacityKwh} kWh` : 'Không áp dụng'}</div></div>
                <div className="mv-kv-item">
                  <div className="mv-kv-label">SOH Pin cao áp (%)</div>
                  <div className="mv-kv-val" style={{ color: 'var(--ok)' }}>{dossier.batterySohPct != null ? `${dossier.batterySohPct}%` : '—'}</div>
                </div>
                <div className="mv-kv-item"><div className="mv-kv-label">Lịch bảo dưỡng ({maintSchedules.length})</div><div className="mv-kv-val">{maintSchedules[0] ? `${maintSchedules[0].servicePackageName} (${maintSchedules[0].status})` : 'Chưa lên lịch'}</div></div>
              </div>
            </div>

            <form onSubmit={handleUpdateRegInspection} className="mv-card" style={{ marginBottom: 0 }}>
              <div className="mv-card-head"><h3 className="mv-card-title">Cập nhật Đăng ký Biển số &amp; Hạn Đăng kiểm</h3></div>
              <div className="mv-form-grid">
                <div className="mv-field"><label>Biển số định danh</label><input className="mv-input mono" value={regForm.plateNo} onChange={(e) => setRegForm({ ...regForm, plateNo: e.target.value })} placeholder="30K-688.88" /></div>
                <div className="mv-field"><label>Mã hồ sơ Thuế Trước bạ</label><input className="mv-input mono" value={regForm.registrationTaxRef} onChange={(e) => setRegForm({ ...regForm, registrationTaxRef: e.target.value })} placeholder="ETAX-2026-..." /></div>
                <div className="mv-field"><label>Hạn Đăng kiểm</label><input className="mv-input" type="date" value={regForm.inspectionExpiry} onChange={(e) => setRegForm({ ...regForm, inspectionExpiry: e.target.value })} /></div>
                <div className="mv-field"><label>Hạn Bảo hiểm TNDS</label><input className="mv-input" type="date" value={regForm.insuranceExpiry} onChange={(e) => setRegForm({ ...regForm, insuranceExpiry: e.target.value })} /></div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
                <button type="submit" className="btn xs">Lưu Đăng kiểm / Biển số</button>
              </div>
            </form>
          </div>

          {/* Telemetry Log Table */}
          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head"><h3 className="mv-card-title">Nhật ký Telemetry ODO / Nhiên liệu / SOH Pin ({telemetry.length})</h3></div>
            <div className="mv-table-wrap">
              <table className="mv-table" data-no-row-detail="true">
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Loại nhật ký</th>
                    <th>Tài xế / Tuyến</th>
                    <th style={{ textAlign: 'right' }}>ODO (km)</th>
                    <th style={{ textAlign: 'right' }}>SOH %</th>
                    <th style={{ textAlign: 'right' }}>Chi phí</th>
                    <th>Cảnh báo</th>
                    <th>Ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  {telemetry.length === 0 ? (
                    <tr><td colSpan={8} style={{ textAlign: 'center', color: '#64748b', padding: 16 }}>Chưa có dữ liệu Telemetry cho VIN này.</td></tr>
                  ) : telemetry.map((t: any) => (
                    <tr key={t.id}>
                      <td className="mono">{new Date(t.loggedAt).toLocaleDateString('vi-VN')}</td>
                      <td><StatusBadge value={t.logType} /></td>
                      <td>{t.driverName || '—'} · {t.routeName || '—'}</td>
                      <td style={{ textAlign: 'right' }} className="tnum">{Number(t.odoKm || 0).toLocaleString('vi-VN')}</td>
                      <td style={{ textAlign: 'right' }} className="tnum">{t.batterySohPct != null ? `${t.batterySohPct}%` : '—'}</td>
                      <td style={{ textAlign: 'right' }} className="tnum">{Number(t.costVnd || 0).toLocaleString('vi-VN')} đ</td>
                      <td><StatusBadge value={t.alertStatus} /></td>
                      <td>{t.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* TT79 Owner & Plate History */}
          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head"><h3 className="mv-card-title">Lịch sử Chủ sở hữu &amp; Biển số Định danh 5 năm (Thông tư 79/2024/TT-BCA)</h3></div>
            <div className="mv-table-wrap">
              <table className="mv-table" data-no-row-detail="true">
                <thead>
                  <tr>
                    <th>Chủ sở hữu</th>
                    <th>CCCD / MST</th>
                    <th>Biển số</th>
                    <th>Trạng thái Biển TT79</th>
                    <th>Ngày nhận</th>
                    <th>Ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  {compliance.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', color: '#64748b', padding: 16 }}>Chưa có lịch sử sang tên / thu hồi biển định danh TT79.</td></tr>
                  ) : compliance.map((oh: any) => (
                    <tr key={oh.id}>
                      <td><strong>{oh.ownerName}</strong><div style={{ fontSize: 11, color: '#64748b' }}>{oh.ownerType} · {oh.ownerPhone || '—'}</div></td>
                      <td className="mono">{oh.identityOrTaxNo || '—'}</td>
                      <td className="mono"><strong>{oh.plateNo || '—'}</strong></td>
                      <td><StatusBadge value={oh.plateStatus} /></td>
                      <td className="mono">{oh.acquiredAt ? new Date(oh.acquiredAt).toLocaleDateString('vi-VN') : '—'}</td>
                      <td>{oh.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

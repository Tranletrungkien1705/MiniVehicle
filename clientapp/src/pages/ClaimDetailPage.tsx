import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Coins,
  FileCheck2,
  PackageCheck,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Wrench,
  XCircle
} from 'lucide-react';
import { apiFetch, getAccessToken, getTenantApiKey } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { VinaImageUploader } from '../vinacore-ui/index.js';
import { StatusBadge } from '../components/UiPrimitives';

type ClaimTab = 'dossier' | 'evidence' | 'cost' | 'rma' | 'settlement';

const CLAIM_STEPS = ['Draft', 'Submitted', 'Inspected', 'Approved', 'Settled'];

export function ClaimDetailPage() {
  const { claimNo: rawClaimNo } = useParams();
  const [searchParams] = useSearchParams();
  const isNew = !rawClaimNo || rawClaimNo === 'new';
  const claimNo = decodeURIComponent(rawClaimNo || '').trim().toUpperCase();
  const navigate = useNavigate();
  const { notify } = useAuth();

  const [activeTab, setActiveTab] = useState<ClaimTab>('dossier');
  const [loading, setLoading] = useState(!isNew);
  const [claim, setClaim] = useState<any>(null);
  const [vehicle, setVehicle] = useState<any>(null);
  const [dealer, setDealer] = useState<any>(null);
  const [photos, setPhotos] = useState<any[]>([]);
  const [frtRates, setFrtRates] = useState<any[]>([]);
  const [policies, setPolicies] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [selectedXml, setSelectedXml] = useState<any>(null);

  // Create form state (/claims/new)
  const [deliveredVehicles, setDeliveredVehicles] = useState<any[]>([]);
  const [dealers, setDealers] = useState<any[]>([]);
  const [createForm, setCreateForm] = useState({
    vin: searchParams.get('vin') || '',
    dealerCode: 'VN001',
    odoKm: '5000',
    opCode: 'EL-TPMS-01',
    componentGroup: 'Basic',
    partsCost: '1500000',
    laborCost: '450000',
    issue: '',
    saveAsDraft: false
  });
  const [creating, setCreating] = useState(false);

  // Structured inline review / inspect / reject / RMA forms (ZERO window.prompt!)
  const [reviewAction, setReviewAction] = useState<'none' | 'inspect' | 'approve' | 'reject' | 'rma'>('none');
  const [inspectorName, setInspectorName] = useState('Giám định viên OEM');
  const [reviewNote, setReviewNote] = useState('');
  const [requireRmaOverride, setRequireRmaOverride] = useState<boolean>(false);
  const [busyAction, setBusyAction] = useState(false);

  const loadMasterData = useCallback(async () => {
    try {
      const [frtRes, polRes, dRes] = await Promise.all([
        apiFetch('/api/v1/masters/frt-rates?pageSize=50').catch(() => ({ items: [] })),
        apiFetch('/api/v1/masters/warranty-policies?pageSize=50').catch(() => ({ items: [] })),
        apiFetch('/api/v1/masters/dealers?pageSize=50').catch(() => ({ items: [] }))
      ]);
      setFrtRates(frtRes.items || []);
      setPolicies(polRes.items || []);
      setDealers(dRes.items || []);
    } catch (err) { console.warn('[VinaCore]', err instanceof Error ? err.message : err); }
  }, []);

  const loadCreateRefs = useCallback(async () => {
    try {
      const vRes = await apiFetch('/api/vehicles?status=Delivered');
      const list = vRes.items || [];
      setDeliveredVehicles(list);
      const qVin = (searchParams.get('vin') || '').trim().toUpperCase();
      const matched = list.find((v: any) => v.vin === qVin) || list[0];
      if (matched) {
        setCreateForm((prev) => ({
          ...prev,
          vin: prev.vin || matched.vin,
          dealerCode: matched.dealerCode || prev.dealerCode,
          odoKm: String(Math.max(Number(matched.currentOdoKm || 0), 100))
        }));
      }
    } catch (e: any) {
      notify(false, e.message);
    }
  }, [notify, searchParams]);

  const loadDetail = useCallback(async () => {
    if (isNew || !claimNo) return;
    setLoading(true);
    try {
      const [detailRes, photoRes, batchRes, invRes] = await Promise.all([
        apiFetch(`/api/v1/claims/${encodeURIComponent(claimNo)}`),
        apiFetch(`/api/v1/media?ownerType=warranty_claim&ownerId=${encodeURIComponent(claimNo)}`).catch(() => ({ items: [] })),
        apiFetch('/api/v1/claims/settlement-batches').catch(() => ({ items: [] })),
        apiFetch('/api/v1/invoices/tt78').catch(() => ({ items: [] }))
      ]);
      setClaim(detailRes.claim);
      setVehicle(detailRes.vehicle || null);
      setDealer(detailRes.dealer || null);
      setPhotos(photoRes.items || []);
      setRequireRmaOverride(Boolean(detailRes.claim?.requiresRma));
      const dCode = detailRes.claim?.dealerCode;
      setBatches((batchRes.items || []).filter((b: any) => !dCode || b.dealerCode === dCode));
      setInvoices((invRes.items || []).filter((i: any) => i.refType === 'WarrantySettlement' && (!dCode || i.dealerCode === dCode)));
    } catch (e: any) {
      notify(false, e.message || `Không tìm thấy hồ sơ bảo hành ${claimNo}`);
    } finally {
      setLoading(false);
    }
  }, [isNew, claimNo, notify]);

  useEffect(() => {
    void loadMasterData();
    if (isNew) void loadCreateRefs();
    else void loadDetail();
  }, [isNew, loadMasterData, loadCreateRefs, loadDetail]);

  const handleVehicleSelect = (selectedVin: string) => {
    const v = deliveredVehicles.find((x) => x.vin === selectedVin);
    setCreateForm((prev) => ({
      ...prev,
      vin: selectedVin,
      dealerCode: v?.dealerCode || prev.dealerCode,
      odoKm: v ? String(v.currentOdoKm || 0) : prev.odoKm
    }));
  };

  const handleOpCodeSelect = (opCode: string) => {
    const frt = frtRates.find((f) => f.opCode === opCode);
    const calcLabor = frt ? Math.round(Number(frt.standardHours || 1) * Number(frt.hourlyRateTier1Vnd || 450000)) : Number(createForm.laborCost || 0);
    setCreateForm((prev) => ({
      ...prev,
      opCode,
      componentGroup: frt?.componentGroup || prev.componentGroup,
      laborCost: String(calcLabor)
    }));
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const created = await apiFetch('/api/v1/claims', {
        method: 'POST',
        body: {
          vin: createForm.vin,
          dealerCode: createForm.dealerCode,
          issue: createForm.issue,
          partsCost: Number(createForm.partsCost || 0),
          laborCost: Number(createForm.laborCost || 0),
          odoKm: Number(createForm.odoKm || 0),
          opCode: createForm.opCode,
          componentGroup: createForm.componentGroup,
          saveAsDraft: createForm.saveAsDraft
        }
      });
      notify(true, `Đã lập hồ sơ Bảo hành ${created.claimNo}`);
      navigate(`/claims/${encodeURIComponent(created.claimNo)}`);
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setCreating(false);
    }
  };

  const runClaimAction = async (url: string, body?: any, successMsg?: string) => {
    setBusyAction(true);
    try {
      await apiFetch(url, { method: 'POST', body });
      notify(true, successMsg || `Đã cập nhật hồ sơ Claim ${claimNo}`);
      setReviewAction('none');
      setReviewNote('');
      await loadDetail();
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    try {
      await apiFetch(`/api/v1/media/${encodeURIComponent(photoId)}?ownerType=warranty_claim&ownerId=${encodeURIComponent(claimNo)}`, {
        method: 'DELETE'
      });
      notify(true, 'Đã xóa ảnh chứng từ.');
      await loadDetail();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleGenerateBatchXml = async (batchNo: string) => {
    try {
      const res = await apiFetch('/api/v1/invoices/tt78/generate', {
        method: 'POST',
        body: { refType: 'WarrantySettlement', refNo: batchNo }
      });
      setSelectedXml(res);
      notify(true, `Đã phát hành hóa đơn TT78 ${res.invoiceNo} cho bảng kê ${batchNo}`);
      await loadDetail();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleSendHilo = async (invoiceNo: string) => {
    try {
      const res = await apiFetch(`/api/v1/invoices/tt78/${encodeURIComponent(invoiceNo)}/submit-hilo`, { method: 'POST', body: {} });
      setSelectedXml(res);
      notify(true, `Đã đẩy CQT Hilo (${res.cqtCode})`);
      await loadDetail();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const createTotal = Number(createForm.partsCost || 0) + Number(createForm.laborCost || 0);
  const selectedCreateVehicle = useMemo(() => deliveredVehicles.find((v) => v.vin === createForm.vin), [deliveredVehicles, createForm.vin]);
  const matchedFrt = useMemo(() => frtRates.find((f) => f.opCode === claim?.opCode), [frtRates, claim?.opCode]);
  const matchedPolicy = useMemo(() => policies.find((p) => p.componentGroup === claim?.componentGroup) || policies[0], [policies, claim?.componentGroup]);

  // ===== CREATE MODE (/claims/new) =====
  if (isNew) {
    return (
      <div>
        <div className="mv-detail-bar">
          <div className="mv-detail-crumb">
            <button type="button" className="btn outline xs" onClick={() => navigate('/claims')}>
              <ArrowLeft size={13} /> Quay lại
            </button>
            <Link to="/claims" style={{ color: 'var(--brand)', fontWeight: 600, textDecoration: 'none' }}>Thẩm định Bảo hành</Link>
            <span>/</span>
            <strong>Lập Yêu cầu Bảo hành mới</strong>
          </div>
        </div>

        <div className="mv-detail-hero">
          <h1 className="mv-detail-title"><Wrench size={20} color="var(--brand)" /> Tạo Hồ sơ Yêu cầu Bảo hành (Warranty Claim)</h1>
          <div className="mv-detail-sub">
            Áp dụng cho xe đã bàn giao còn hiệu lực bảo hành · Tự động kiểm tra ODO tăng dần, tính giờ công FRT &amp; gắn cờ RMA nếu tổng &gt; 15 triệu đ.
          </div>
        </div>

        <form onSubmit={handleCreateSubmit} className="mv-card">
          <div className="mv-form-grid">
            <div className="mv-field">
              <label>Chọn xe đã bàn giao (VIN) *</label>
              <select className="mv-select mono" required value={createForm.vin} onChange={(e) => handleVehicleSelect(e.target.value)}>
                <option value="">-- Chọn số khung VIN --</option>
                {deliveredVehicles.map((v) => (
                  <option key={v.vin} value={v.vin}>
                    {v.vin} — {v.model} ({v.plateNo || 'Chưa biển'}) · ODO {Number(v.currentOdoKm || 0).toLocaleString('vi-VN')} km
                  </option>
                ))}
              </select>
            </div>
            <div className="mv-field">
              <label>Đại lý thực hiện *</label>
              <select className="mv-select" value={createForm.dealerCode} onChange={(e) => setCreateForm({ ...createForm, dealerCode: e.target.value })}>
                {dealers.length > 0
                  ? dealers.map((d) => <option key={d.dealerCode} value={d.dealerCode}>{d.dealerCode} — {d.dealerName}</option>)
                  : <option value="VN001">VN001</option>}
              </select>
            </div>
            <div className="mv-field">
              <label>ODO tại thời điểm tiếp nhận (km) *</label>
              <input className="mv-input" type="number" required min={selectedCreateVehicle?.currentOdoKm || 0} value={createForm.odoKm} onChange={(e) => setCreateForm({ ...createForm, odoKm: e.target.value })} />
              {selectedCreateVehicle && (
                <span style={{ fontSize: 11.5, color: '#64748b' }}>
                  ODO đã ghi nhận: <strong>{Number(selectedCreateVehicle.currentOdoKm || 0).toLocaleString('vi-VN')} km</strong> · BH đến: <strong>{selectedCreateVehicle.warrantyEnd ? new Date(selectedCreateVehicle.warrantyEnd).toLocaleDateString('vi-VN') : '—'}</strong>
                </span>
              )}
            </div>
            <div className="mv-field">
              <label>Mã thao tác chuẩn FRT (OpCode)</label>
              <select className="mv-select" value={createForm.opCode} onChange={(e) => handleOpCodeSelect(e.target.value)}>
                {frtRates.length > 0 ? frtRates.map((f) => (
                  <option key={f.opCode} value={f.opCode}>
                    {f.opCode} — {f.opName} ({f.standardHours}h × {Number(f.hourlyRateTier1Vnd).toLocaleString('vi-VN')}đ)
                  </option>
                )) : <option value={createForm.opCode || ''}>{createForm.opCode || '-- Chưa có định mức FRT --'}</option>}
              </select>
            </div>
            <div className="mv-field">
              <label>Nhóm cụm chi tiết</label>
              <select className="mv-select" value={createForm.componentGroup} onChange={(e) => setCreateForm({ ...createForm, componentGroup: e.target.value })}>
                <option value="Basic">Basic (Cơ bản)</option>
                <option value="Powertrain">Powertrain (Động cơ / Hộp số)</option>
                <option value="EvBattery">EvBattery (Pin cao áp EV)</option>
                <option value="Paint">Paint (Sơn / Thân vỏ)</option>
                <option value="Consumable">Consumable (Vật tư tiêu hao)</option>
              </select>
            </div>
            <div className="mv-field">
              <label>Chi phí Phụ tùng / Công FRT (VND)</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input className="mv-input" type="number" min={0} placeholder="Phụ tùng" value={createForm.partsCost} onChange={(e) => setCreateForm({ ...createForm, partsCost: e.target.value })} />
                <input className="mv-input" type="number" min={0} placeholder="Công FRT" value={createForm.laborCost} onChange={(e) => setCreateForm({ ...createForm, laborCost: e.target.value })} />
              </div>
            </div>
            <div className="mv-field" style={{ gridColumn: '1 / -1' }}>
              <label>Mô tả hiện tượng / Lỗi kỹ thuật &amp; Mã lỗi DTC *</label>
              <textarea
                className="mv-textarea"
                rows={3}
                required
                value={createForm.issue}
                onChange={(e) => setCreateForm({ ...createForm, issue: e.target.value })}
                placeholder="Mô tả chi tiết triệu chứng, điều kiện phát sinh, mã lỗi chẩn đoán GDS/DTC..."
              />
            </div>
          </div>

          <div className={`mv-inline-panel ${createTotal > 15_000_000 ? 'warn' : ''}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 12, color: '#64748b' }}>Tổng dự toán yêu cầu bảo hành</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--brand)' }} className="tnum">
                {createTotal.toLocaleString('vi-VN')} đ
              </div>
              <div style={{ fontSize: 12, color: '#475569' }}>
                Hạng phê duyệt: <strong>Tier {createTotal > 30_000_000 ? 2 : 1}</strong> · RMA thu hồi PT lỗi: <strong>{createTotal > 15_000_000 ? 'BẮT BUỘC (> 15tr)' : 'Không bắt buộc'}</strong>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <label style={{ fontSize: 13, fontWeight: 600 }}>
                <input type="checkbox" checked={createForm.saveAsDraft} onChange={(e) => setCreateForm({ ...createForm, saveAsDraft: e.target.checked })} /> Lưu dạng nháp (Draft)
              </label>
              <button type="button" className="btn outline" onClick={() => navigate('/claims')}>Hủy</button>
              <button type="submit" className="btn" disabled={creating}>{creating ? 'Đang lưu...' : 'Tạo hồ sơ & Chuyển sang đính kèm ảnh'}</button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  if (loading && !claim) {
    return (
      <div className="mv-card" style={{ padding: 32, textAlign: 'center', color: '#64748b' }}>
        Đang tải Hồ sơ Bảo hành <strong className="mono">{claimNo}</strong>...
      </div>
    );
  }

  if (!claim) {
    return (
      <div className="mv-card" style={{ padding: 28 }}>
        <button type="button" className="btn outline xs" onClick={() => navigate('/claims')} style={{ marginBottom: 12 }}>
          <ArrowLeft size={13} /> Quay lại danh sách Claim
        </button>
        <h3 style={{ margin: '0 0 6px' }}>Không tìm thấy Hồ sơ Bảo hành {claimNo}</h3>
      </div>
    );
  }

  const currentStepIdx = CLAIM_STEPS.indexOf(claim.status);

  return (
    <div>
      {/* Breadcrumb & Back */}
      <div className="mv-detail-bar">
        <div className="mv-detail-crumb">
          <button type="button" className="btn outline xs" onClick={() => navigate('/claims')}>
            <ArrowLeft size={13} /> Quay lại
          </button>
          <Link to="/claims" style={{ color: 'var(--brand)', fontWeight: 600, textDecoration: 'none' }}>Thẩm định Bảo hành</Link>
          <span>/</span>
          <strong className="mono" style={{ color: 'var(--text)' }}>{claim.claimNo}</strong>
        </div>
        <button type="button" className="btn outline xs" onClick={() => void loadDetail()}>
          <RefreshCw size={12} /> Làm mới
        </button>
      </div>

      {/* Hero Header + Stepper + Context Actions (ZERO window.prompt) */}
      <div className="mv-detail-hero">
        <div className="mv-detail-hero-top">
          <div style={{ minWidth: 0, flex: '1 1 340px' }}>
            <h1 className="mv-detail-title">
              <span className="mono">{claim.claimNo}</span>
              <StatusBadge value={claim.status} />
              {claim.requiresRma && <StatusBadge value={claim.rmaStatus} />}
              <span className="badge neutral">Tier {claim.approvalTier || 1}</span>
            </h1>
            <div className="mv-detail-sub">
              <span>VIN:</span>
              <Link to={`/vehicles/${encodeURIComponent(claim.vin)}`} className="mono" style={{ color: 'var(--brand)', fontWeight: 700, textDecoration: 'none' }}>
                {claim.vin}
              </Link>
              {vehicle && <><span>·</span><strong>{vehicle.model}</strong></>}
              <span>·</span>
              <span>Đại lý: <strong>{claim.dealerCode}</strong>{dealer ? ` (${dealer.dealerName})` : ''}</span>
              <span>·</span>
              <span>ODO: <strong className="tnum">{Number(claim.odoKm || 0).toLocaleString('vi-VN')} km</strong></span>
            </div>
          </div>

          <div className="mv-detail-actions">
            {claim.status === 'Draft' && (
              <button
                type="button"
                className="btn"
                disabled={busyAction}
                onClick={() => void runClaimAction(`/api/v1/claims/${encodeURIComponent(claim.claimNo)}/submit`, {}, `Đã gửi duyệt Claim ${claim.claimNo}`)}
              >
                <Send size={13} /> Gửi thẩm định
              </button>
            )}
            {claim.status === 'Submitted' && (
              <button
                type="button"
                className="btn teal"
                onClick={() => {
                  setActiveTab('evidence');
                  setReviewAction('inspect');
                  setReviewNote(claim.inspectionNote || 'Đã đối chiếu ảnh hiện trường, ODO và điều kiện bảo hành hợp lệ.');
                }}
              >
                <ClipboardCheck size={13} /> Giám định hồ sơ
              </button>
            )}
            {(claim.status === 'Submitted' || claim.status === 'Inspected') && (
              <>
                <button
                  type="button"
                  className="btn ok"
                  onClick={() => {
                    setActiveTab('evidence');
                    setReviewAction('approve');
                    setReviewNote('Đạt tiêu chuẩn bảo hành chính hãng, đồng ý phê duyệt chi phí.');
                  }}
                >
                  <CheckCircle2 size={13} /> Phê duyệt
                </button>
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => {
                    setActiveTab('evidence');
                    setReviewAction('reject');
                    setReviewNote('');
                  }}
                >
                  <XCircle size={13} /> Từ chối
                </button>
              </>
            )}
            {claim.status === 'Approved' && claim.requiresRma && claim.rmaStatus === 'PendingReturn' && (
              <button
                type="button"
                className="btn warn"
                onClick={() => {
                  setActiveTab('rma');
                  setReviewAction('rma');
                  setReviewNote('Kho OEM đã kiểm đếm và nhận phụ tùng lỗi thu hồi RMA.');
                }}
              >
                <PackageCheck size={13} /> Nhận PT RMA
              </button>
            )}
            {claim.status === 'Approved' && (!claim.requiresRma || claim.rmaStatus === 'ReceivedAtOem') && (
              <button
                type="button"
                className="btn ok"
                disabled={busyAction}
                onClick={() => void runClaimAction(`/api/claims/${encodeURIComponent(claim.claimNo)}/settle`, {}, `Đã chốt quyết toán Claim ${claim.claimNo}`)}
              >
                <Coins size={13} /> Chốt Quyết toán
              </button>
            )}
          </div>
        </div>

        {/* Status Stepper */}
        <div className="mv-stepper" style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid #f1f5f9' }}>
          {CLAIM_STEPS.map((st, idx) => {
            const cls = claim.status === 'Rejected'
              ? (idx <= 1 ? 'done' : '')
              : (idx === currentStepIdx ? 'current' : idx < currentStepIdx ? 'done' : '');
            return <span key={st} className={`mv-step ${cls}`}>{idx + 1}. {st}</span>;
          })}
          {claim.status === 'Rejected' && <span className="badge err" style={{ marginLeft: 4 }}>Rejected (Đã từ chối)</span>}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="mv-kpis">
        <div className="mv-kpi">
          <div className="mv-kpi-label">Tổng chi phí Claim</div>
          <div className="mv-kpi-val" style={{ color: 'var(--teal)' }}>{Number(claim.total || 0).toLocaleString('vi-VN')} đ</div>
          <div className="mv-kpi-sub">Phụ tùng {Number(claim.partsCost || 0).toLocaleString('vi-VN')} đ + Công {Number(claim.laborCost || 0).toLocaleString('vi-VN')} đ</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Cụm chi tiết / OpCode FRT</div>
          <div className="mv-kpi-val" style={{ fontSize: 18, color: 'var(--text)' }}>{claim.componentGroup || 'Basic'}</div>
          <div className="mv-kpi-sub mono">{claim.opCode || 'Chưa gắn OpCode'}</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Ảnh Giám định &amp; Chứng từ</div>
          <div className="mv-kpi-val" style={{ fontSize: 20 }}>{photos.length} ảnh</div>
          <div className="mv-kpi-sub">Hỗ trợ Click-to-Zoom độ nét cao</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Thu hồi PT lỗi (RMA)</div>
          <div className="mv-kpi-val" style={{ fontSize: 18, color: claim.requiresRma ? 'var(--warn)' : 'var(--ok)' }}>
            {claim.requiresRma ? claim.rmaStatus : 'Không yêu cầu'}
          </div>
          <div className="mv-kpi-sub">Ngưỡng tự động RMA: &gt; 15.000.000 đ</div>
        </div>
      </div>

      {/* 5 Structured Tabs */}
      <div className="mv-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={activeTab === 'dossier'} className={`mv-tab ${activeTab === 'dossier' ? 'active' : ''}`} onClick={() => setActiveTab('dossier')}>
          <Wrench size={14} /> 1. Hồ sơ Lỗi &amp; ODO
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'evidence'} className={`mv-tab ${activeTab === 'evidence' ? 'active' : ''}`} onClick={() => setActiveTab('evidence')}>
          <Camera size={14} /> 2. Ảnh giám định &amp; Chứng từ ({photos.length})
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'cost'} className={`mv-tab ${activeTab === 'cost' ? 'active' : ''}`} onClick={() => setActiveTab('cost')}>
          <Coins size={14} /> 3. Chi phí Phụ tùng &amp; Công FRT
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'rma'} className={`mv-tab ${activeTab === 'rma' ? 'active' : ''}`} onClick={() => setActiveTab('rma')}>
          <PackageCheck size={14} /> 4. RMA Thu hồi PT
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'settlement'} className={`mv-tab ${activeTab === 'settlement' ? 'active' : ''}`} onClick={() => setActiveTab('settlement')}>
          <FileCheck2 size={14} /> 5. Quyết toán &amp; HĐ TT78
        </button>
      </div>

      {/* TAB 1: Hồ sơ Lỗi & ODO */}
      {activeTab === 'dossier' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head"><h3 className="mv-card-title">Chi tiết Hiện tượng Lỗi &amp; Đối chiếu Điều kiện Bảo hành</h3></div>
            <div style={{ padding: 14, borderRadius: 10, background: '#f8fafc', border: '1px solid var(--border)', marginBottom: 14 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 4 }}>Mô tả lỗi kỹ thuật / DTC</div>
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>{claim.issue}</div>
            </div>

            <div className="mv-kv-grid">
              <div className="mv-kv-item"><div className="mv-kv-label">Số khung VIN</div><div className="mv-kv-val"><Link to={`/vehicles/${encodeURIComponent(claim.vin)}`} className="mono" style={{ color: 'var(--brand)' }}>{claim.vin}</Link></div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Dòng xe / Biển số</div><div className="mv-kv-val">{vehicle?.model || '—'} · <span className="mono">{vehicle?.plateNo || '—'}</span></div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Chủ sở hữu</div><div className="mv-kv-val">{vehicle?.ownerName || '—'} ({vehicle?.ownerPhone || '—'})</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Hiệu lực Bảo hành</div><div className="mv-kv-val">{vehicle?.warrantyStart ? new Date(vehicle.warrantyStart).toLocaleDateString('vi-VN') : '—'} → {vehicle?.warrantyEnd ? new Date(vehicle.warrantyEnd).toLocaleDateString('vi-VN') : '—'}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">ODO lúc sửa chữa</div><div className="mv-kv-val tnum">{Number(claim.odoKm || 0).toLocaleString('vi-VN')} km (Xe hiện tại: {Number(vehicle?.currentOdoKm || 0).toLocaleString('vi-VN')} km)</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Ngày lập hồ sơ</div><div className="mv-kv-val mono">{claim.createdAt ? new Date(claim.createdAt).toLocaleString('vi-VN') : '—'}</div></div>
            </div>
          </div>

          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head"><h3 className="mv-card-title">Lịch sử Thẩm định &amp; Phê duyệt OEM</h3></div>
            <div className="mv-kv-grid">
              <div className="mv-kv-item"><div className="mv-kv-label">Giám định viên</div><div className="mv-kv-val">{claim.inspectorName || 'Chưa giám định'}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Thời gian giám định</div><div className="mv-kv-val mono">{claim.inspectedAt ? new Date(claim.inspectedAt).toLocaleString('vi-VN') : '—'}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Ghi chú giám định</div><div className="mv-kv-val">{claim.inspectionNote || '—'}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Kết luận phê duyệt / Từ chối</div><div className="mv-kv-val">{claim.decisionNote || 'Đang chờ quyết định'}</div></div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Ảnh giám định & Chứng từ + Structured Inline Review/Reject Form (ZERO window.prompt) */}
      {activeTab === 'evidence' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head">
              <div>
                <h3 className="mv-card-title">Ảnh Hiện trường Lỗi, Đồng hồ ODO &amp; Chứng từ Bảo hành</h3>
                <div style={{ fontSize: 12.5, color: '#64748b' }}>Bấm trực tiếp vào bất kỳ ảnh nào để phóng to toàn màn hình (Click-to-Zoom Lightbox).</div>
              </div>
            </div>

            <VinaImageUploader
              label="Tải thêm ảnh giám định / phiếu sửa chữa / đồng hồ ODO"
              value=""
              onChange={() => {
                notify(true, 'Đã tải ảnh chứng từ giám định lên hệ thống.');
                void loadDetail();
              }}
              uploadEndpoint="/api/v1/media/upload"
              ownerType="warranty_claim"
              ownerId={claim.claimNo}
              removable={false}
              headers={{ Authorization: `Bearer ${getAccessToken()}`, 'X-Api-Key': getTenantApiKey() }}
            />

            {photos.length === 0 ? (
              <div style={{ marginTop: 14, padding: 18, borderRadius: 10, border: '1px dashed var(--border-strong)', textAlign: 'center', color: '#64748b' }}>
                Chưa có ảnh giám định đính kèm cho hồ sơ <strong className="mono">{claim.claimNo}</strong>. Hãy tải ảnh chụp vị trí lỗi, số VIN và đồng hồ ODO ở khung trên.
              </div>
            ) : (
              <div className="mv-photo-grid">
                {photos.map((p: any, idx: number) => (
                  <div key={p.id} className="mv-photo-card">
                    <img
                      src={p.url}
                      alt={`Ảnh giám định #${idx + 1} — ${claim.claimNo}`}
                      data-zoomable="1"
                      data-zoom-title={`Chứng từ bảo hành ${claim.claimNo} — Ảnh #${idx + 1}`}
                      data-zoom-subtitle={`VIN ${claim.vin} · Đại lý ${claim.dealerCode}`}
                    />
                    <div className="mv-photo-meta">
                      <span className="mono">Ảnh #{idx + 1}</span>
                      <button type="button" className="btn outline xs" onClick={() => void handleDeletePhoto(p.id)} title="Xóa ảnh">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Structured Inline Inspection / Approval / Rejection Form — ZERO window.prompt() */}
          {(claim.status === 'Submitted' || claim.status === 'Inspected') && (
            <div className="mv-card" style={{ marginBottom: 0 }}>
              <div className="mv-card-head">
                <h3 className="mv-card-title">Bảng Thẩm định, Phê duyệt &amp; Từ chối Trực tuyến</h3>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {claim.status === 'Submitted' && (
                    <button type="button" className={`btn xs ${reviewAction === 'inspect' ? 'teal' : 'outline'}`} onClick={() => setReviewAction('inspect')}>
                      <ClipboardCheck size={12} /> Giám định
                    </button>
                  )}
                  <button type="button" className={`btn xs ${reviewAction === 'approve' ? 'ok' : 'outline'}`} onClick={() => setReviewAction('approve')}>
                    <CheckCircle2 size={12} /> Phê duyệt
                  </button>
                  <button type="button" className={`btn xs ${reviewAction === 'reject' ? 'danger' : 'outline'}`} onClick={() => setReviewAction('reject')}>
                    <XCircle size={12} /> Từ chối
                  </button>
                </div>
              </div>

              {reviewAction === 'none' ? (
                <div style={{ color: '#64748b', fontSize: 13 }}>
                  Chọn một hành động thẩm định ở góc phải (<strong>Giám định</strong>, <strong>Phê duyệt</strong>, hoặc <strong>Từ chối</strong>) để mở biểu mẫu ghi nhận kết quả có cấu trúc.
                </div>
              ) : (
                <form
                  className={`mv-inline-panel ${reviewAction === 'reject' ? 'danger' : reviewAction === 'approve' ? 'ok' : ''}`}
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (reviewAction === 'inspect') {
                      void runClaimAction(
                        `/api/v1/claims/${encodeURIComponent(claim.claimNo)}/inspect`,
                        { inspectorName: inspectorName.trim() || 'Giám định viên OEM', note: reviewNote.trim() || 'Đã đối chiếu ảnh & ODO hợp lệ', requireRma: requireRmaOverride },
                        `Đã hoàn tất giám định Claim ${claim.claimNo}`
                      );
                    } else if (reviewAction === 'approve') {
                      void runClaimAction(
                        `/api/claims/${encodeURIComponent(claim.claimNo)}/approve`,
                        { note: reviewNote.trim() || 'Đạt tiêu chuẩn bảo hành chính hãng' },
                        `Đã phê duyệt Claim ${claim.claimNo}`
                      );
                    } else if (reviewAction === 'reject') {
                      if (!reviewNote.trim()) return notify(false, 'Vui lòng nhập lý do từ chối bảo hành cụ thể.');
                      void runClaimAction(
                        `/api/claims/${encodeURIComponent(claim.claimNo)}/reject`,
                        { note: reviewNote.trim() },
                        `Đã từ chối Claim ${claim.claimNo}`
                      );
                    }
                  }}
                >
                  <div className="mv-form-grid">
                    {reviewAction === 'inspect' && (
                      <>
                        <div className="mv-field">
                          <label>Tên Giám định viên OEM *</label>
                          <input className="mv-input" required value={inspectorName} onChange={(e) => setInspectorName(e.target.value)} />
                        </div>
                        <div className="mv-field" style={{ justifyContent: 'flex-end' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                            <input type="checkbox" checked={requireRmaOverride} onChange={(e) => setRequireRmaOverride(e.target.checked)} />
                            Yêu cầu đại lý gửi trả phụ tùng lỗi về kho OEM (RMA)
                          </label>
                        </div>
                      </>
                    )}
                    <div className="mv-field" style={{ gridColumn: '1 / -1' }}>
                      <label>
                        {reviewAction === 'inspect' ? 'Biên bản nhận xét giám định hiện trường *' : reviewAction === 'approve' ? 'Ghi chú phê duyệt bảo hành' : 'Lý do từ chối bảo hành (bắt buộc) *'}
                      </label>
                      <textarea
                        className="mv-textarea"
                        rows={3}
                        required={reviewAction === 'reject' || reviewAction === 'inspect'}
                        value={reviewNote}
                        onChange={(e) => setReviewNote(e.target.value)}
                        placeholder={
                          reviewAction === 'reject'
                            ? 'Nêu rõ lý do từ chối (VD: Hao mòn tự nhiên, vượt hạn bảo hành cụm chi tiết, thiếu ảnh ODO...)'
                            : 'Nhập nhận xét kỹ thuật, đối chiếu chứng từ...'
                        }
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                    <button type="button" className="btn outline" onClick={() => setReviewAction('none')}>Hủy</button>
                    <button
                      type="submit"
                      disabled={busyAction}
                      className={`btn ${reviewAction === 'reject' ? 'danger' : reviewAction === 'approve' ? 'ok' : 'teal'}`}
                    >
                      {busyAction ? 'Đang xử lý...' : reviewAction === 'inspect' ? 'Xác nhận Giám định' : reviewAction === 'approve' ? 'Xác nhận Phê duyệt' : 'Xác nhận Từ chối'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Chi phí Phụ tùng & Công FRT */}
      {activeTab === 'cost' && (
        <div className="mv-card">
          <div className="mv-card-head"><h3 className="mv-card-title">Bóc tách Chi phí Phụ tùng &amp; Giờ công Chuẩn FRT</h3></div>
          <div className="mv-table-wrap" style={{ marginBottom: 14 }}>
            <table className="mv-table" data-no-row-detail="true">
              <thead>
                <tr>
                  <th>Hạng mục chi phí</th>
                  <th>Mã / Tham chiếu</th>
                  <th style={{ textAlign: 'right' }}>Giá trị (VND)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>Chi phí Phụ tùng thay thế</strong></td>
                  <td>Nhóm cụm: <span className="badge info">{claim.componentGroup || 'Basic'}</span></td>
                  <td style={{ textAlign: 'right' }} className="tnum">{Number(claim.partsCost || 0).toLocaleString('vi-VN')} đ</td>
                </tr>
                <tr>
                  <td><strong>Chi phí Nhân công chuẩn FRT</strong></td>
                  <td className="mono">{claim.opCode || '—'}{matchedFrt ? ` · ${matchedFrt.opName} (${matchedFrt.standardHours}h)` : ''}</td>
                  <td style={{ textAlign: 'right' }} className="tnum">{Number(claim.laborCost || 0).toLocaleString('vi-VN')} đ</td>
                </tr>
                <tr style={{ background: '#f8fafc' }}>
                  <td colSpan={2}><strong>TỔNG CỘNG ĐỀ NGHỊ BẢO HÀNH</strong></td>
                  <td style={{ textAlign: 'right', fontSize: 15, color: 'var(--brand)' }} className="tnum"><strong>{Number(claim.total || 0).toLocaleString('vi-VN')} đ</strong></td>
                </tr>
              </tbody>
            </table>
          </div>

          {matchedPolicy && (
            <div className="mv-inline-panel">
              <div style={{ fontWeight: 700, marginBottom: 6 }}>
                <ShieldCheck size={14} style={{ verticalAlign: 'middle', marginRight: 6, color: 'var(--brand)' }} />
                Chính sách Bảo hành áp dụng: {matchedPolicy.policyCode} — {matchedPolicy.policyName}
              </div>
              <div className="mv-kv-grid">
                <div className="mv-kv-item"><div className="mv-kv-label">Thời hạn / Km</div><div className="mv-kv-val">{matchedPolicy.durationMonths} tháng / {Number(matchedPolicy.mileageLimitKm).toLocaleString('vi-VN')} km</div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Ngưỡng duyệt tự động</div><div className="mv-kv-val tnum">{Number(matchedPolicy.autoApproveLimitVnd).toLocaleString('vi-VN')} đ</div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Ngưỡng bắt buộc RMA</div><div className="mv-kv-val tnum">{Number(matchedPolicy.requireRmaAboveVnd).toLocaleString('vi-VN')} đ</div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Đơn giá giờ công</div><div className="mv-kv-val tnum">{Number(matchedPolicy.hourlyRateVnd).toLocaleString('vi-VN')} đ/giờ</div></div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: RMA Thu hồi PT */}
      {activeTab === 'rma' && (
        <div className="mv-card">
          <div className="mv-card-head">
            <h3 className="mv-card-title">Quản lý Thu hồi Phụ tùng Lỗi về Kho OEM (RMA)</h3>
            <StatusBadge value={claim.requiresRma ? claim.rmaStatus : 'None'} />
          </div>
          {!claim.requiresRma ? (
            <div style={{ padding: 16, borderRadius: 10, background: 'var(--ok-bg)', color: 'var(--ok)', fontWeight: 600 }}>
              Hồ sơ này có tổng giá trị {Number(claim.total || 0).toLocaleString('vi-VN')} đ (≤ 15.000.000 đ) và không có yêu cầu thu hồi phụ tùng lỗi RMA.
            </div>
          ) : (
            <div>
              <div className="mv-kv-grid" style={{ marginBottom: 14 }}>
                <div className="mv-kv-item"><div className="mv-kv-label">Trạng thái RMA</div><div className="mv-kv-val"><StatusBadge value={claim.rmaStatus} /></div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Đại lý gửi trả</div><div className="mv-kv-val">{claim.dealerCode}</div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Giá trị phụ tùng</div><div className="mv-kv-val tnum">{Number(claim.partsCost || 0).toLocaleString('vi-VN')} đ</div></div>
              </div>

              {claim.rmaStatus === 'PendingReturn' ? (
                <form
                  className="mv-inline-panel warn"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runClaimAction(
                      `/api/v1/claims/${encodeURIComponent(claim.claimNo)}/rma-receive`,
                      { note: reviewNote.trim() || 'Kho phụ tùng OEM đã kiểm nhận đủ vật tư lỗi RMA' },
                      `Đã xác nhận nhận phụ tùng RMA cho ${claim.claimNo}`
                    );
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: 8 }}>Xác nhận Kho OEM đã nhận phụ tùng lỗi trả về (RMA Receive)</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input
                      className="mv-input"
                      style={{ flex: '1 1 300px' }}
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="Số vận đơn, tình trạng niêm phong tem phụ tùng lỗi..."
                    />
                    <button type="submit" className="btn warn" disabled={busyAction}>
                      <PackageCheck size={14} /> Xác nhận đã nhận PT RMA
                    </button>
                  </div>
                </form>
              ) : (
                <div style={{ padding: 14, borderRadius: 10, background: 'var(--ok-bg)', color: 'var(--ok)', fontWeight: 600 }}>
                  Kho OEM đã tiếp nhận phụ tùng lỗi RMA. Hồ sơ đã đủ điều kiện quyết toán.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: Quyết toán & HĐ TT78 */}
      {activeTab === 'settlement' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head">
              <h3 className="mv-card-title">Trạng thái Quyết toán Bảo hành &amp; Bảng kê Đại lý ({claim.dealerCode})</h3>
              {claim.status === 'Approved' && (!claim.requiresRma || claim.rmaStatus === 'ReceivedAtOem') && (
                <button
                  type="button"
                  className="btn ok xs"
                  disabled={busyAction}
                  onClick={() => void runClaimAction(`/api/claims/${encodeURIComponent(claim.claimNo)}/settle`, {}, `Đã chốt quyết toán Claim ${claim.claimNo}`)}
                >
                  Chốt Quyết toán Claim này
                </button>
              )}
            </div>
            <div className="mv-kv-grid" style={{ marginBottom: 14 }}>
              <div className="mv-kv-item"><div className="mv-kv-label">Trạng thái Claim</div><div className="mv-kv-val"><StatusBadge value={claim.status} /></div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Mã Bảng kê quyết toán</div><div className="mv-kv-val mono">{claim.settlementBatchNo || 'Chưa gom bảng kê'}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Ngày quyết toán</div><div className="mv-kv-val mono">{claim.settledAt ? new Date(claim.settledAt).toLocaleString('vi-VN') : '—'}</div></div>
            </div>

            <div className="mv-table-wrap">
              <table className="mv-table" data-no-row-detail="true">
                <thead>
                  <tr>
                    <th>Mã Bảng kê</th>
                    <th>Kỳ</th>
                    <th style={{ textAlign: 'right' }}>Số Claim</th>
                    <th style={{ textAlign: 'right' }}>Tổng duyệt</th>
                    <th>Trạng thái</th>
                    <th>Hóa đơn TT78</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', color: '#64748b', padding: 16 }}>Chưa có bảng kê quyết toán cho đại lý {claim.dealerCode}.</td></tr>
                  ) : batches.map((b: any) => (
                    <tr key={b.batchNo}>
                      <td className="mono"><strong>{b.batchNo}</strong></td>
                      <td>{b.periodMonth}</td>
                      <td style={{ textAlign: 'right' }}>{b.claimCount}</td>
                      <td style={{ textAlign: 'right' }} className="tnum"><strong>{Number(b.totalApprovedVnd || 0).toLocaleString('vi-VN')} đ</strong></td>
                      <td><StatusBadge value={b.status} /></td>
                      <td>
                        <button type="button" className="btn outline xs" onClick={() => void handleGenerateBatchXml(b.batchNo)}>
                          <Code2 size={12} /> Tạo / Xem XML TT78
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {(selectedXml || invoices.length > 0) && (
            <div className="mv-card" style={{ marginBottom: 0 }}>
              <div className="mv-card-head">
                <h3 className="mv-card-title">Hóa đơn Điện tử Quyết toán TT78 2.1.0 &amp; Cổng Hilo CQT</h3>
              </div>
              {selectedXml && (
                <div className="mv-inline-panel" style={{ marginTop: 0, marginBottom: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                    <div>
                      <strong className="mono">{selectedXml.invoiceNo}</strong> · {selectedXml.buyerName} (MST: <span className="mono">{selectedXml.buyerTaxCode}</span>)
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <StatusBadge value={selectedXml.hiloStatus} />
                      {selectedXml.hiloStatus !== 'AcceptedCqt' && (
                        <button type="button" className="btn teal xs" onClick={() => void handleSendHilo(selectedXml.invoiceNo)}>
                          <Send size={12} /> Đẩy CQT Hilo
                        </button>
                      )}
                    </div>
                  </div>
                  <pre style={{ background: '#0f172a', color: '#e2e8f0', padding: 12, borderRadius: 8, overflowX: 'auto', fontSize: 11.5, margin: 0 }}>{selectedXml.xmlPayload}</pre>
                </div>
              )}
              {invoices.length > 0 && (
                <div className="mv-table-wrap">
                  <table className="mv-table" data-no-row-detail="true">
                    <thead><tr><th>Số HĐĐT</th><th>Chứng từ</th><th style={{ textAlign: 'right' }}>Tổng thanh toán</th><th>Hilo / CQT</th><th>Thao tác</th></tr></thead>
                    <tbody>
                      {invoices.map((inv: any) => (
                        <tr key={inv.invoiceNo}>
                          <td className="mono"><strong>{inv.invoiceNo}</strong></td>
                          <td className="mono">{inv.refNo}</td>
                          <td style={{ textAlign: 'right' }} className="tnum">{Number(inv.totalAmountVnd || 0).toLocaleString('vi-VN')} đ</td>
                          <td><StatusBadge value={inv.hiloStatus} /> {inv.cqtCode && <span className="mono" style={{ fontSize: 11 }}>{inv.cqtCode}</span>}</td>
                          <td>
                            <button type="button" className="btn outline xs" onClick={() => setSelectedXml(inv)}><Code2 size={12} /> Xem XML</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

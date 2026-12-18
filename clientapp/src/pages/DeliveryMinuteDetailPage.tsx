import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Car,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  FileText,
  Printer,
  RefreshCw,
  ShieldAlert,
  Truck,
  XCircle
} from 'lucide-react';
import { apiFetch, downloadExport, slugifyVietnamese } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { useVinaPageExportContext } from '../vinacore-ui/index.js';
import { StatusBadge } from '../components/UiPrimitives';

type MinuteTab = 'overview' | 'checklist' | 'damage' | 'print';
type InlineAction = 'none' | 'confirm' | 'reject' | 'partial';

const MINUTE_STEPS = [
  { key: 'Draft', label: 'Khởi tạo biên bản' },
  { key: 'Inspected', label: 'Đã kiểm 6 hạng mục' },
  { key: 'Confirmed', label: 'Đã ký bàn giao' }
];

const fmtDateTime = (v?: string | null) => (v ? new Date(v).toLocaleString('vi-VN') : '—');

export function DeliveryMinuteDetailPage() {
  const { id: rawId } = useParams();
  const dlvMnNo = decodeURIComponent(rawId || '').trim();
  const navigate = useNavigate();
  const { notify } = useAuth();
  const { setExportConfig } = useVinaPageExportContext();

  const [activeTab, setActiveTab] = useState<MinuteTab>('overview');
  const [loading, setLoading] = useState(true);
  const [minute, setMinute] = useState<any>(null);
  const [dealers, setDealers] = useState<any[]>([]);
  const [damageClaims, setDamageClaims] = useState<any[]>([]);
  const [historyEvents, setHistoryEvents] = useState<any[]>([]);

  const [inlineAction, setInlineAction] = useState<InlineAction>('none');
  const [busyAction, setBusyAction] = useState(false);

  const [inspectForm, setInspectForm] = useState({
    odoKm: 12,
    keyCount: 2,
    exteriorCondition: 'Đạt chuẩn, không trầy xước',
    interiorCondition: 'Sạch sẽ, đủ niêm phong',
    hasSpareWheel: true,
    hasToolKit: true,
    hasGuarantyBooklet: true,
    hasUserManual: true,
    hasOriginalCertificate: true,
    receivedBy: 'KTV Đại lý',
    remark: ''
  });

  const [confirmForm, setConfirmForm] = useState({
    confirmedBy: 'Giám đốc Đại lý',
    remark: 'Xác nhận đủ phụ kiện, chìa khóa & hồ sơ bàn giao'
  });

  const [rejectReason, setRejectReason] = useState('');

  const [partialForm, setPartialForm] = useState({
    resolutionMode: 'MinorDamageClaim',
    damageType: 'MinorScratch',
    description: 'Xước nhẹ cản trước bên phụ khi hạ tải',
    repairEstimateVnd: '2200000',
    carrierLiabilityVnd: '2200000',
    resolvedBy: 'Giám định Giao nhận',
    returnStorageCode: 'KHO-NB01'
  });

  const loadDetail = useCallback(async () => {
    if (!dlvMnNo) return;
    setLoading(true);
    try {
      const [mRes, dRes, dmgRes] = await Promise.all([
        apiFetch(`/api/delivery-minutes/${encodeURIComponent(dlvMnNo)}`),
        apiFetch('/api/v1/masters/dealers?pageSize=50').catch(() => ({ items: [] })),
        apiFetch('/api/v1/damage-claims').catch(() => ({ items: [] }))
      ]);
      setMinute(mRes);
      setDealers(dRes.items || []);
      setDamageClaims(
        (dmgRes.items || []).filter(
          (c: any) => String(c.dlvMnNo || '').toUpperCase() === String(mRes.dlvMnNo || dlvMnNo).toUpperCase()
        )
      );
      setInspectForm({
        odoKm: Number(mRes.odoKm ?? 0),
        keyCount: Number(mRes.keyCount ?? 2),
        exteriorCondition: mRes.exteriorCondition || 'Đạt chuẩn, không trầy xước',
        interiorCondition: mRes.interiorCondition || 'Sạch sẽ, đủ niêm phong',
        hasSpareWheel: Boolean(mRes.hasSpareWheel ?? true),
        hasToolKit: Boolean(mRes.hasToolKit ?? true),
        hasGuarantyBooklet: Boolean(mRes.hasGuarantyBooklet ?? true),
        hasUserManual: Boolean(mRes.hasUserManual ?? true),
        hasOriginalCertificate: Boolean(mRes.hasOriginalCertificate ?? true),
        receivedBy: mRes.receivedBy || 'KTV Đại lý',
        remark: mRes.remark || ''
      });
      if (mRes.vin) {
        const histRes = await apiFetch(`/api/vehicles/${encodeURIComponent(mRes.vin)}/history`).catch(() => ({ history: [] }));
        setHistoryEvents((histRes.history || histRes.events || histRes.items || []).slice(0, 15));
      } else {
        setHistoryEvents([]);
      }
    } catch (e: any) {
      setMinute(null);
      notify(false, e.message || `Không tìm thấy biên bản giao nhận ${dlvMnNo}`);
    } finally {
      setLoading(false);
    }
  }, [dlvMnNo, notify]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const dealerInfo = useMemo(
    () => dealers.find((d) => d.dealerCode === minute?.dealerCode) || null,
    [dealers, minute?.dealerCode]
  );

  const checklistItems = useMemo(() => {
    if (!minute) return [];
    return [
      { key: 'hasSpareWheel', label: 'Lốp dự phòng (Spare Wheel)', passed: Boolean(minute.hasSpareWheel) },
      { key: 'hasToolKit', label: 'Bộ đồ nghề kích lốp tiêu chuẩn', passed: Boolean(minute.hasToolKit) },
      { key: 'hasGuarantyBooklet', label: 'Sổ bảo hành chính hãng', passed: Boolean(minute.hasGuarantyBooklet) },
      { key: 'hasUserManual', label: 'Sách hướng dẫn sử dụng xe', passed: Boolean(minute.hasUserManual) },
      { key: 'hasOriginalCertificate', label: 'Giấy CNCL Xuất xưởng / Phiếu KTCX (COC)', passed: Boolean(minute.hasOriginalCertificate) }
    ];
  }, [minute]);

  const checklistPassCount = useMemo(
    () => checklistItems.filter((item) => item.passed).length,
    [checklistItems]
  );

  const buildExportPayload = useCallback(() => {
    if (!minute) return null;
    const v = minute.vehicle || {};
    const title = `Biên bản Giao nhận Xe ${minute.dlvMnNo}`;
    const columns = ['Hạng mục', 'Thông tin chi tiết'];
    const rows: string[][] = [
      ['Số biên bản', minute.dlvMnNo || '—'],
      ['Trạng thái', minute.status || '—'],
      ['Số khung (VIN)', minute.vin || '—'],
      ['Dòng xe / Màu / Năm SX', `${v.model || '—'} · ${v.color || '—'} · ${v.modelYear || '—'}`],
      ['Số máy (Engine No)', v.engineNo || '—'],
      ['Chủ xe / Biển số', `${v.ownerName || '—'} · ${v.plateNo || 'Chưa cấp biển'}`],
      ['Đại lý tiếp nhận', `${minute.dealerCode || '—'}${dealerInfo ? ` — ${dealerInfo.dealerName}` : ''}`],
      ['Lệnh giao xe (DO)', minute.doNo || '—'],
      ['Nhà xe / Biển xe lồng', `${minute.transporterCode || '—'} · ${minute.truckPlateNo || '—'}`],
      ['Tài xế vận chuyển', `${minute.driverName || '—'} (${minute.driverPhone || '—'})`],
      ['Tuyến kho bàn giao', `${minute.fromStorage || '—'} -> ${minute.toStorage || '—'}`],
      ['ODO thực tế khi hạ tải', `${Number(minute.odoKm || 0).toLocaleString('vi-VN')} km`],
      ['Số lượng chìa khóa', `${minute.keyCount ?? 2} chìa`],
      ['Tình trạng ngoại thất', minute.exteriorCondition || '—'],
      ['Tình trạng nội thất', minute.interiorCondition || '—'],
      ['Lốp dự phòng', minute.hasSpareWheel ? 'Đủ / Đạt' : 'Thiếu'],
      ['Bộ đồ nghề kích lốp', minute.hasToolKit ? 'Đủ / Đạt' : 'Thiếu'],
      ['Sổ bảo hành', minute.hasGuarantyBooklet ? 'Đủ / Đạt' : 'Thiếu'],
      ['Sách HDSD', minute.hasUserManual ? 'Đủ / Đạt' : 'Thiếu'],
      ['Giấy CNCL / COC gốc', minute.hasOriginalCertificate ? 'Đủ / Đạt' : 'Thiếu'],
      ['Người giao (Kho/Nhà xe)', minute.deliveredBy || '—'],
      ['Người nhận (Đại lý)', minute.receivedBy || '—'],
      ['Ngày bàn giao / Ký nhận', `${fmtDateTime(minute.handoverDate)} · ${fmtDateTime(minute.confirmedAt)}`],
      ['Ghi chú hiện trường', minute.remark || '—']
    ];
    return { title, columns, rows };
  }, [minute, dealerInfo]);

  const handleExportFile = useCallback(
    async (kind: 'pdf' | 'xlsx') => {
      const payload = buildExportPayload();
      if (!payload) return;
      const slug = slugifyVietnamese(payload.title, `bien-ban-${dlvMnNo}`);
      await downloadExport(`/api/v1/export/table.${kind}`, `${slug}.${kind}`, {
        method: 'POST',
        body: payload
      });
    },
    [buildExportPayload, dlvMnNo]
  );

  useEffect(() => {
    if (!minute) {
      setExportConfig(null);
      return;
    }
    setExportConfig({
      title: `Biên bản Giao nhận ${minute.dlvMnNo}`,
      onExportExcel: () => handleExportFile('xlsx'),
      onExportPdf: () => handleExportFile('pdf')
    });
    return () => setExportConfig(null);
  }, [minute, handleExportFile, setExportConfig]);

  const handleSaveInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      await apiFetch(`/api/delivery-minutes/${encodeURIComponent(dlvMnNo)}/inspect`, {
        method: 'POST',
        body: inspectForm
      });
      notify(true, `Đã lưu kết quả kiểm nhận 6 hạng mục cho biên bản ${dlvMnNo}`);
      await loadDetail();
    } catch (err: any) {
      notify(false, err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      await apiFetch(`/api/delivery-minutes/${encodeURIComponent(dlvMnNo)}/confirm`, {
        method: 'POST',
        body: confirmForm
      });
      notify(true, `Đã ký xác nhận bàn giao biên bản ${dlvMnNo}`);
      setInlineAction('none');
      await loadDetail();
    } catch (err: any) {
      notify(false, err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectReason.trim()) return notify(false, 'Vui lòng nhập lý do từ chối biên bản.');
    setBusyAction(true);
    try {
      await apiFetch(`/api/delivery-minutes/${encodeURIComponent(dlvMnNo)}/reject`, {
        method: 'POST',
        body: { reason: rejectReason.trim() }
      });
      notify(true, `Đã từ chối biên bản ${dlvMnNo}`);
      setInlineAction('none');
      setRejectReason('');
      await loadDetail();
    } catch (err: any) {
      notify(false, err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handlePartialResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const res = await apiFetch(`/api/delivery-minutes/${encodeURIComponent(dlvMnNo)}/partial-resolve`, {
        method: 'POST',
        body: {
          ...partialForm,
          repairEstimateVnd: Number(partialForm.repairEstimateVnd || 0),
          carrierLiabilityVnd: Number(partialForm.carrierLiabilityVnd || 0)
        }
      });
      notify(true, `Đã lập khiếu nại vận tải ${res.damageClaimNo || ''} từ biên bản ${dlvMnNo}`);
      setInlineAction('none');
      setActiveTab('damage');
      await loadDetail();
    } catch (err: any) {
      notify(false, err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleDamageClaimAction = async (claimNo: string, action: 'approve' | 'settle') => {
    setBusyAction(true);
    try {
      await apiFetch(`/api/v1/damage-claims/${encodeURIComponent(claimNo)}/${action}`, {
        method: 'POST',
        body: { note: 'Trưởng bộ phận Vận tải xác nhận trên chi tiết biên bản' }
      });
      notify(true, `Đã cập nhật khiếu nại ${claimNo} (${action})`);
      await loadDetail();
    } catch (err: any) {
      notify(false, err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const triggerA4Print = () => {
    setActiveTab('print');
    window.setTimeout(() => window.print(), 180);
  };

  if (loading && !minute) {
    return (
      <div className="mv-card" style={{ padding: 32, textAlign: 'center', color: '#64748b' }}>
        Đang tải Biên bản Giao nhận <strong className="mono">{dlvMnNo}</strong>...
      </div>
    );
  }

  if (!minute) {
    return (
      <div className="mv-card" style={{ padding: 28 }}>
        <button type="button" className="btn outline xs" onClick={() => navigate('/minutes')} style={{ marginBottom: 12 }}>
          <ArrowLeft size={13} /> Quay lại danh sách Biên bản
        </button>
        <h3 style={{ margin: 0 }}>Không tìm thấy Biên bản Giao nhận {dlvMnNo}</h3>
      </div>
    );
  }

  const canAct = minute.status === 'Draft' || minute.status === 'Inspected';
  const currentStepIdx = MINUTE_STEPS.findIndex((s) => s.key === minute.status);
  const veh = minute.vehicle || {};

  return (
    <div>
      {/* Top Breadcrumb Bar */}
      <div className="mv-detail-bar">
        <div className="mv-detail-crumb">
          <button type="button" className="btn outline xs" onClick={() => navigate('/minutes')}>
            <ArrowLeft size={13} /> Quay lại
          </button>
          <Link to="/minutes" style={{ color: 'var(--brand)', fontWeight: 600, textDecoration: 'none' }}>
            Biên bản Giao nhận Xe
          </Link>
          <span>/</span>
          <strong className="mono" style={{ color: 'var(--text)' }}>{minute.dlvMnNo}</strong>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="btn outline xs" onClick={() => void handleExportFile('pdf')}>
            <FileDown size={12} /> Tải PDF A4
          </button>
          <button type="button" className="btn teal xs" onClick={triggerA4Print}>
            <Printer size={12} /> In Biên bản A4
          </button>
          <button type="button" className="btn outline xs" onClick={() => void loadDetail()}>
            <RefreshCw size={12} /> Làm mới
          </button>
        </div>
      </div>

      {/* Hero Header */}
      <div className="mv-detail-hero mv-no-print">
        <div className="mv-detail-hero-top">
          <div style={{ minWidth: 0, flex: '1 1 320px' }}>
            <h1 className="mv-detail-title">
              <span className="mono">{minute.dlvMnNo}</span>
              <StatusBadge value={minute.status} />
              {minute.doNo && (
                <Link
                  to={`/delivery-orders/${encodeURIComponent(minute.doNo)}`}
                  className="badge info mono"
                  style={{ textDecoration: 'none' }}
                >
                  DO: {minute.doNo}
                </Link>
              )}
            </h1>
            <div className="mv-detail-sub">
              <span>VIN:</span>
              <Link to={`/vehicles/${encodeURIComponent(minute.vin)}`} className="mono" style={{ color: 'var(--brand)', fontWeight: 700, textDecoration: 'none' }}>
                {minute.vin}
              </Link>
              {veh.model && (
                <>
                  <span>·</span>
                  <strong>{veh.model}</strong>
                </>
              )}
              <span>·</span>
              <span>
                Đại lý: <strong>{minute.dealerCode}</strong>
                {dealerInfo ? ` — ${dealerInfo.dealerName}` : ''}
              </span>
              <span>·</span>
              <span>
                Xe lồng: <strong className="mono">{minute.truckPlateNo || '—'}</strong> ({minute.transporterCode || '—'})
              </span>
            </div>
          </div>

          <div className="mv-detail-actions">
            {canAct && (
              <>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setActiveTab('checklist');
                    setInlineAction('none');
                  }}
                >
                  <ClipboardCheck size={14} /> Kiểm 6 hạng mục
                </button>
                <button
                  type="button"
                  className="btn ok"
                  onClick={() => {
                    setActiveTab('overview');
                    setInlineAction('confirm');
                  }}
                >
                  <CheckCircle2 size={14} /> Ký xác nhận
                </button>
                <button
                  type="button"
                  className="btn warn"
                  onClick={() => {
                    setActiveTab('damage');
                    setInlineAction('partial');
                  }}
                >
                  <ShieldAlert size={14} /> Khiếu nại / Trả xe
                </button>
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => {
                    setActiveTab('overview');
                    setInlineAction('reject');
                  }}
                >
                  <XCircle size={14} /> Từ chối
                </button>
              </>
            )}
          </div>
        </div>

        <div className="mv-stepper" style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid #f1f5f9' }}>
          {MINUTE_STEPS.map((st, idx) => {
            const cls =
              minute.status === 'Rejected'
                ? idx === 0
                  ? 'done'
                  : ''
                : idx === currentStepIdx
                  ? 'current'
                  : idx < currentStepIdx
                    ? 'done'
                    : '';
            return (
              <span key={st.key} className={`mv-step ${cls}`}>
                {idx + 1}. {st.label}
              </span>
            );
          })}
          {minute.status === 'Rejected' && <span className="badge err">Rejected (Đã từ chối nhận xe)</span>}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="mv-kpis mv-no-print">
        <div className="mv-kpi">
          <div className="mv-kpi-label">ODO thực tế hạ tải</div>
          <div className="mv-kpi-val tnum">{Number(minute.odoKm || 0).toLocaleString('vi-VN')} km</div>
          <div className="mv-kpi-sub">Số chìa khóa: <strong>{minute.keyCount ?? 2} chìa</strong></div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Phụ kiện &amp; Hồ sơ đạt</div>
          <div className="mv-kpi-val" style={{ color: checklistPassCount === checklistItems.length ? 'var(--ok)' : 'var(--warn)' }}>
            {checklistPassCount} / {checklistItems.length}
          </div>
          <div className="mv-kpi-sub">Lốp sơ cua, kích lốp, BH, HDSD, COC</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Đơn vị Vận tải</div>
          <div className="mv-kpi-val" style={{ fontSize: 18, color: 'var(--text)' }}>{minute.transporterCode || '—'}</div>
          <div className="mv-kpi-sub mono">{minute.truckPlateNo || 'Chưa gán biển'} · {minute.driverName || '—'}</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Khiếu nại Vận tải</div>
          <div className="mv-kpi-val" style={{ color: damageClaims.length > 0 ? 'var(--warn)' : 'var(--ok)' }}>
            {damageClaims.length} hồ sơ
          </div>
          <div className="mv-kpi-sub">Biên bản hư hỏng / bồi thường nhà xe</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mv-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={activeTab === 'overview'} className={`mv-tab ${activeTab === 'overview' ? 'active' : ''}`} onClick={() => setActiveTab('overview')}>
          <Car size={14} /> 1. Thông tin Xe, Đại lý &amp; Giao nhận
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'checklist'} className={`mv-tab ${activeTab === 'checklist' ? 'active' : ''}`} onClick={() => setActiveTab('checklist')}>
          <ClipboardCheck size={14} /> 2. Checklist Phụ kiện &amp; 6 Hạng mục ({checklistPassCount}/{checklistItems.length})
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'damage'} className={`mv-tab ${activeTab === 'damage' ? 'active' : ''}`} onClick={() => setActiveTab('damage')}>
          <ShieldAlert size={14} /> 3. Khiếu nại Vận tải &amp; Nhật ký ({damageClaims.length})
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'print'} className={`mv-tab ${activeTab === 'print' ? 'active' : ''}`} onClick={() => setActiveTab('print')}>
          <FileText size={14} /> 4. Bản in Biên bản A4
        </button>
      </div>

      {/* TAB 1: Overview */}
      {activeTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {inlineAction === 'confirm' && canAct && (
            <form onSubmit={handleConfirm} className="mv-inline-panel ok" style={{ marginTop: 0 }}>
              <div style={{ fontWeight: 700, marginBottom: 8 }}>
                <CheckCircle2 size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                Ký xác nhận Bàn giao Xe 2 bên ({minute.dlvMnNo})
              </div>
              <div className="mv-form-grid">
                <div className="mv-field">
                  <label>Đại diện Đại lý ký nhận *</label>
                  <input className="mv-input" required value={confirmForm.confirmedBy} onChange={(e) => setConfirmForm({ ...confirmForm, confirmedBy: e.target.value })} />
                </div>
                <div className="mv-field">
                  <label>Ghi chú xác nhận</label>
                  <input className="mv-input" value={confirmForm.remark} onChange={(e) => setConfirmForm({ ...confirmForm, remark: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
                <button type="button" className="btn outline" onClick={() => setInlineAction('none')}>Hủy</button>
                <button type="submit" className="btn ok" disabled={busyAction}>{busyAction ? 'Đang ký...' : 'Xác nhận Ký bàn giao'}</button>
              </div>
            </form>
          )}

          {inlineAction === 'reject' && canAct && (
            <form onSubmit={handleReject} className="mv-inline-panel danger" style={{ marginTop: 0 }}>
              <div style={{ fontWeight: 700, marginBottom: 8 }}>
                <AlertTriangle size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                Từ chối Biên bản Giao nhận ({minute.dlvMnNo})
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  className="mv-input"
                  style={{ flex: '1 1 320px' }}
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Nhập lý do từ chối nhận xe (VD: Trầy xước cản trước khi hạ tải, thiếu chìa khóa)..."
                />
                <button type="submit" className="btn danger" disabled={busyAction}>{busyAction ? 'Đang xử lý...' : 'Xác nhận Từ chối'}</button>
                <button type="button" className="btn outline" onClick={() => setInlineAction('none')}>Đóng</button>
              </div>
            </form>
          )}

          <div className="mv-grid-2" style={{ marginBottom: 0 }}>
            <div className="mv-card" style={{ marginBottom: 0 }}>
              <div className="mv-card-head">
                <h3 className="mv-card-title"><Car size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />Thông số Xe Bàn giao</h3>
                <Link to={`/vehicles/${encodeURIComponent(minute.vin)}`} className="btn outline xs" style={{ textDecoration: 'none' }}>
                  Mở Hồ sơ VIN
                </Link>
              </div>
              <div className="mv-kv-grid">
                <div className="mv-kv-item"><div className="mv-kv-label">Số khung (VIN)</div><div className="mv-kv-val mono">{minute.vin}</div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Dòng xe (Model)</div><div className="mv-kv-val">{veh.model || '—'}</div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Màu sắc / Năm SX</div><div className="mv-kv-val">{veh.color || '—'} · {veh.modelYear || '—'}</div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Số máy (Engine No)</div><div className="mv-kv-val mono">{veh.engineNo || '—'}</div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Chủ xe / Khách hàng</div><div className="mv-kv-val">{veh.ownerName || 'Xe giao đại lý'}</div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Biển số / Trạng thái</div><div className="mv-kv-val">{veh.plateNo || 'Chưa cấp biển'} · <StatusBadge value={veh.status} /></div></div>
              </div>
            </div>

            <div className="mv-card" style={{ marginBottom: 0 }}>
              <div className="mv-card-head">
                <h3 className="mv-card-title"><Truck size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />Đại lý, Vận tải &amp; Đại diện Ký nhận</h3>
              </div>
              <div className="mv-kv-grid">
                <div className="mv-kv-item">
                  <div className="mv-kv-label">Đại lý tiếp nhận</div>
                  <div className="mv-kv-val">{minute.dealerCode}{dealerInfo ? ` — ${dealerInfo.dealerName}` : ''}</div>
                </div>
                <div className="mv-kv-item">
                  <div className="mv-kv-label">Liên hệ Đại lý</div>
                  <div className="mv-kv-val">{dealerInfo ? `${dealerInfo.contactPerson || '—'} · ${dealerInfo.phone || '—'}` : '—'}</div>
                </div>
                <div className="mv-kv-item">
                  <div className="mv-kv-label">Nhà xe / Biển số xe lồng</div>
                  <div className="mv-kv-val">{minute.transporterCode || '—'} · <span className="mono">{minute.truckPlateNo || '—'}</span></div>
                </div>
                <div className="mv-kv-item">
                  <div className="mv-kv-label">Tài xế vận chuyển</div>
                  <div className="mv-kv-val">{minute.driverName || '—'} {minute.driverPhone ? `(${minute.driverPhone})` : ''}</div>
                </div>
                <div className="mv-kv-item">
                  <div className="mv-kv-label">Tuyến kho bàn giao</div>
                  <div className="mv-kv-val mono">{minute.fromStorage || '—'} → {minute.toStorage || '—'}</div>
                </div>
                <div className="mv-kv-item">
                  <div className="mv-kv-label">Lệnh giao xe (DO)</div>
                  <div className="mv-kv-val">
                    {minute.doNo ? (
                      <Link to={`/delivery-orders/${encodeURIComponent(minute.doNo)}`} className="mono" style={{ color: 'var(--brand)', textDecoration: 'none' }}>
                        {minute.doNo}
                      </Link>
                    ) : '—'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head"><h3 className="mv-card-title">Mốc thời gian &amp; Ghi chú hiện trường</h3></div>
            <div className="mv-kv-grid">
              <div className="mv-kv-item"><div className="mv-kv-label">Người giao (Kho/Nhà xe)</div><div className="mv-kv-val">{minute.deliveredBy || '—'}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Người nhận (Đại lý)</div><div className="mv-kv-val">{minute.receivedBy || 'Chưa ký nhận'}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Ngày lập biên bản</div><div className="mv-kv-val mono">{fmtDateTime(minute.createdAt)}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Ngày ký xác nhận</div><div className="mv-kv-val mono">{fmtDateTime(minute.confirmedAt || minute.handoverDate)}</div></div>
              <div className="mv-kv-item" style={{ gridColumn: '1 / -1' }}><div className="mv-kv-label">Ghi chú biên bản</div><div className="mv-kv-val">{minute.remark || 'Không có ghi chú phát sinh.'}</div></div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Inspection Checklist */}
      {activeTab === 'checklist' && (
        <div className="mv-card" style={{ marginBottom: 0 }}>
          <div className="mv-card-head">
            <div>
              <h3 className="mv-card-title">Kiểm nhận 6 Hạng mục Phụ kiện, Ngoại thất &amp; Hồ sơ xe</h3>
              <div style={{ fontSize: 12.2, color: '#64748b' }}>
                {canAct ? 'Cập nhật trực tiếp tình trạng thực tế khi hạ tải và lưu biên bản kiểm nhận.' : 'Biên bản đã chốt — hiển thị ở chế độ chỉ đọc.'}
              </div>
            </div>
            <StatusBadge value={minute.status} />
          </div>

          <form onSubmit={handleSaveInspect}>
            <div className="mv-form-grid" style={{ marginBottom: 14 }}>
              <div className="mv-field">
                <label>ODO thực tế khi hạ tải (km)</label>
                <input
                  className="mv-input"
                  type="number"
                  min={0}
                  disabled={!canAct}
                  value={inspectForm.odoKm}
                  onChange={(e) => setInspectForm({ ...inspectForm, odoKm: Number(e.target.value) })}
                />
              </div>
              <div className="mv-field">
                <label>Số lượng chìa khóa bàn giao</label>
                <input
                  className="mv-input"
                  type="number"
                  min={0}
                  max={6}
                  disabled={!canAct}
                  value={inspectForm.keyCount}
                  onChange={(e) => setInspectForm({ ...inspectForm, keyCount: Number(e.target.value) })}
                />
              </div>
              <div className="mv-field">
                <label>Tình trạng ngoại thất &amp; thân vỏ</label>
                <input
                  className="mv-input"
                  disabled={!canAct}
                  value={inspectForm.exteriorCondition}
                  onChange={(e) => setInspectForm({ ...inspectForm, exteriorCondition: e.target.value })}
                />
              </div>
              <div className="mv-field">
                <label>Tình trạng nội thất &amp; niêm phong</label>
                <input
                  className="mv-input"
                  disabled={!canAct}
                  value={inspectForm.interiorCondition}
                  onChange={(e) => setInspectForm({ ...inspectForm, interiorCondition: e.target.value })}
                />
              </div>
              <div className="mv-field">
                <label>KTV / Đại diện Đại lý kiểm nhận</label>
                <input
                  className="mv-input"
                  disabled={!canAct}
                  value={inspectForm.receivedBy}
                  onChange={(e) => setInspectForm({ ...inspectForm, receivedBy: e.target.value })}
                />
              </div>
              <div className="mv-field">
                <label>Ghi chú kiểm nhận hiện trường</label>
                <input
                  className="mv-input"
                  disabled={!canAct}
                  value={inspectForm.remark}
                  onChange={(e) => setInspectForm({ ...inspectForm, remark: e.target.value })}
                  placeholder="Ghi nhận vết xước / phụ kiện thiếu (nếu có)..."
                />
              </div>
            </div>

            <div className="mv-table-wrap">
              <table className="mv-table" data-no-row-detail="true">
                <thead>
                  <tr>
                    <th style={{ width: 52 }}>STT</th>
                    <th>Hạng mục phụ kiện &amp; giấy tờ theo xe</th>
                    <th style={{ width: 160 }}>Trạng thái kiểm nhận</th>
                    <th style={{ width: 150, textAlign: 'center' }}>Đạt / Đủ</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { key: 'hasSpareWheel' as const, label: 'Lốp dự phòng (Spare Wheel)' },
                    { key: 'hasToolKit' as const, label: 'Bộ đồ nghề kích lốp tiêu chuẩn' },
                    { key: 'hasGuarantyBooklet' as const, label: 'Sổ bảo hành chính hãng' },
                    { key: 'hasUserManual' as const, label: 'Sách hướng dẫn sử dụng xe' },
                    { key: 'hasOriginalCertificate' as const, label: 'Giấy CNCL Xuất xưởng / Phiếu KTCX (COC)' }
                  ].map((item, idx) => {
                    const checked = inspectForm[item.key];
                    return (
                      <tr key={item.key}>
                        <td className="mono">{idx + 1}</td>
                        <td><strong>{item.label}</strong></td>
                        <td>
                          <span className={`badge ${checked ? 'ok' : 'err'}`}>
                            {checked ? 'Đủ / Đạt chuẩn' : 'Thiếu / Không đạt'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            disabled={!canAct}
                            checked={checked}
                            onChange={(e) => setInspectForm({ ...inspectForm, [item.key]: e.target.checked })}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {canAct && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
                <button type="submit" className="btn" disabled={busyAction}>
                  <ClipboardCheck size={14} /> {busyAction ? 'Đang lưu...' : 'Lưu kết quả kiểm nhận 6 mục'}
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* TAB 3: Transit Damage Claims & Timeline */}
      {activeTab === 'damage' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {canAct && (
            <form onSubmit={handlePartialResolve} className="mv-card" style={{ marginBottom: 0, borderColor: inlineAction === 'partial' ? 'var(--warn)' : 'var(--border)' }}>
              <div className="mv-card-head">
                <h3 className="mv-card-title">Nghiệm thu có Khiếu nại Hư hỏng Vận tải / Trả xe về Kho OEM</h3>
              </div>
              <div className="mv-form-grid">
                <div className="mv-field">
                  <label>Phương án xử lý *</label>
                  <select className="mv-select" value={partialForm.resolutionMode} onChange={(e) => setPartialForm({ ...partialForm, resolutionMode: e.target.value })}>
                    <option value="MinorDamageClaim">Nhận xe + Lập khiếu nại bồi thường nhà xe</option>
                    <option value="MajorReturnOem">Hư hỏng nặng → Tự động lập Lệnh Thu hồi về Kho OEM</option>
                  </select>
                </div>
                <div className="mv-field">
                  <label>Phân loại hư hỏng</label>
                  <select className="mv-select" value={partialForm.damageType} onChange={(e) => setPartialForm({ ...partialForm, damageType: e.target.value })}>
                    <option value="MinorScratch">Trầy xước sơn nhẹ</option>
                    <option value="GlassDent">Móp thân vỏ / Nứt kính</option>
                    <option value="MissingAccessory">Thiếu phụ kiện / Chìa khóa</option>
                    <option value="MajorReturn">Hư hỏng kết cấu nặng</option>
                  </select>
                </div>
                <div className="mv-field">
                  <label>Dự toán khắc phục (VND)</label>
                  <input className="mv-input" type="number" value={partialForm.repairEstimateVnd} onChange={(e) => setPartialForm({ ...partialForm, repairEstimateVnd: e.target.value })} />
                </div>
                <div className="mv-field">
                  <label>Nhà xe bồi thường (VND)</label>
                  <input className="mv-input" type="number" value={partialForm.carrierLiabilityVnd} onChange={(e) => setPartialForm({ ...partialForm, carrierLiabilityVnd: e.target.value })} />
                </div>
                <div className="mv-field" style={{ gridColumn: '1 / -1' }}>
                  <label>Mô tả biên bản hiện trường *</label>
                  <input className="mv-input" required value={partialForm.description} onChange={(e) => setPartialForm({ ...partialForm, description: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                <button type="submit" className="btn warn" disabled={busyAction}>
                  {busyAction ? 'Đang xử lý...' : 'Lập Hồ sơ Khiếu nại Vận tải'}
                </button>
              </div>
            </form>
          )}

          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head">
              <h3 className="mv-card-title">Hồ sơ Khiếu nại Hư hỏng Vận tải liên quan ({damageClaims.length})</h3>
            </div>
            <div className="mv-table-wrap">
              <table className="mv-table" data-no-row-detail="true">
                <thead>
                  <tr>
                    <th>Mã Khiếu nại</th>
                    <th>Nhà xe</th>
                    <th>Loại lỗi</th>
                    <th>Mô tả hư hỏng</th>
                    <th style={{ textAlign: 'right' }}>Nhà xe đền bù</th>
                    <th>Trạng thái</th>
                    <th>Xử lý</th>
                  </tr>
                </thead>
                <tbody>
                  {damageClaims.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', color: '#64748b', padding: 18 }}>
                        Không có hồ sơ khiếu nại vận tải nào phát sinh cho biên bản này.
                      </td>
                    </tr>
                  ) : (
                    damageClaims.map((c: any) => (
                      <tr key={c.claimNo}>
                        <td className="mono"><strong>{c.claimNo}</strong></td>
                        <td>{c.transporterCode || '—'}</td>
                        <td><StatusBadge value={c.damageType} /></td>
                        <td>{c.description}</td>
                        <td style={{ textAlign: 'right' }} className="tnum"><strong>{Number(c.carrierLiabilityVnd || 0).toLocaleString('vi-VN')} đ</strong></td>
                        <td><StatusBadge value={c.status} /></td>
                        <td>
                          <div style={{ display: 'flex', gap: 5 }}>
                            {c.status === 'Pending' && (
                              <button type="button" className="btn xs" disabled={busyAction} onClick={() => void handleDamageClaimAction(c.claimNo, 'approve')}>
                                Duyệt
                              </button>
                            )}
                            {(c.status === 'Pending' || c.status === 'Approved') && (
                              <button type="button" className="btn ok xs" disabled={busyAction} onClick={() => void handleDamageClaimAction(c.claimNo, 'settle')}>
                                Chốt đền bù
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head"><h3 className="mv-card-title">Nhật ký Sự kiện Vòng đời VIN ({historyEvents.length})</h3></div>
            {historyEvents.length === 0 ? (
              <div style={{ color: '#64748b', fontSize: 13 }}>Chưa có sự kiện lịch sử bổ sung.</div>
            ) : (
              <div className="mv-timeline">
                {historyEvents.map((ev: any, idx: number) => (
                  <div key={ev.id || idx} className="mv-timeline-item done">
                    <span className="mv-timeline-dot" />
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <strong>{ev.kind || ev.eventType || 'Sự kiện'}</strong>
                      <span className="mono" style={{ fontSize: 11.5, color: '#64748b' }}>{fmtDateTime(ev.createdAt || ev.at)}</span>
                    </div>
                    {ev.note && <div style={{ fontSize: 12.5, color: '#475569', marginTop: 2 }}>{ev.note}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Formal A4 Print / PDF Sheet */}
      {activeTab === 'print' && (
        <div className="mv-print-sheet">
          <div className="mv-print-header">
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: '#475569' }}>
                HỆ THỐNG QUẢN TRỊ KHO XE &amp; PHÂN PHỐI VIN · MINIVEHICLE
              </div>
              <h2 style={{ margin: '4px 0 2px', fontSize: 20 }}>BIÊN BẢN GIAO NHẬN XE Ô TÔ 2 BÊN</h2>
              <div style={{ fontSize: 12.5, color: '#475569' }}>
                Số biên bản: <strong className="mono">{minute.dlvMnNo}</strong> · Trạng thái: <strong>{minute.status}</strong> · Ngày lập: {fmtDateTime(minute.createdAt)}
              </div>
            </div>
            <div className="mv-no-print" style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn outline sm" onClick={() => void handleExportFile('pdf')}>
                <FileDown size={14} /> Xuất PDF Binary
              </button>
              <button type="button" className="btn sm" onClick={() => window.print()}>
                <Printer size={14} /> In Bản A4
              </button>
            </div>
          </div>

          <div className="mv-kv-grid" style={{ marginBottom: 14 }}>
            <div className="mv-kv-item"><div className="mv-kv-label">Số khung (VIN)</div><div className="mv-kv-val mono">{minute.vin}</div></div>
            <div className="mv-kv-item"><div className="mv-kv-label">Dòng xe / Màu / Năm SX</div><div className="mv-kv-val">{veh.model || '—'} · {veh.color || '—'} · {veh.modelYear || '—'}</div></div>
            <div className="mv-kv-item"><div className="mv-kv-label">Số máy (Engine No)</div><div className="mv-kv-val mono">{veh.engineNo || '—'}</div></div>
            <div className="mv-kv-item"><div className="mv-kv-label">Đại lý nhận xe</div><div className="mv-kv-val">{minute.dealerCode}{dealerInfo ? ` — ${dealerInfo.dealerName}` : ''}</div></div>
            <div className="mv-kv-item"><div className="mv-kv-label">Nhà xe / Biển xe lồng</div><div className="mv-kv-val">{minute.transporterCode || '—'} · {minute.truckPlateNo || '—'}</div></div>
            <div className="mv-kv-item"><div className="mv-kv-label">ODO / Số chìa khóa</div><div className="mv-kv-val tnum">{Number(minute.odoKm || 0).toLocaleString('vi-VN')} km · {minute.keyCount ?? 2} chìa</div></div>
          </div>

          <div className="mv-table-wrap" style={{ marginBottom: 14 }}>
            <table className="mv-table" data-no-row-detail="true">
              <thead>
                <tr>
                  <th style={{ width: 50 }}>STT</th>
                  <th>Hạng mục kiểm nhận bàn giao</th>
                  <th>Kết quả kiểm tra thực tế</th>
                </tr>
              </thead>
              <tbody>
                <tr><td className="mono">1</td><td>Tình trạng ngoại thất</td><td>{minute.exteriorCondition || 'Đạt chuẩn'}</td></tr>
                <tr><td className="mono">2</td><td>Tình trạng nội thất</td><td>{minute.interiorCondition || 'Đạt chuẩn'}</td></tr>
                {checklistItems.map((it, idx) => (
                  <tr key={it.key}>
                    <td className="mono">{idx + 3}</td>
                    <td>{it.label}</td>
                    <td><strong>{it.passed ? 'Đủ / Đạt chuẩn' : 'Thiếu / Không đạt'}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ fontSize: 13, marginBottom: 12 }}>
            <strong>Ghi chú hiện trường:</strong> {minute.remark || 'Hai bên thống nhất bàn giao xe đúng số khung, số máy, đủ phụ kiện và hồ sơ theo quy định.'}
          </div>

          <div className="mv-print-sigs">
            <div>
              <strong>BÊN GIAO (KHO OEM)</strong>
              <div style={{ fontSize: 11.5, color: '#64748b' }}>(Ký, ghi rõ họ tên)</div>
              <div style={{ height: 56 }} />
              <strong>{minute.deliveredBy || '........................'}</strong>
            </div>
            <div>
              <strong>ĐẠI DIỆN VẬN TẢI</strong>
              <div style={{ fontSize: 11.5, color: '#64748b' }}>(Tài xế xe lồng ký xác nhận)</div>
              <div style={{ height: 56 }} />
              <strong>{minute.driverName || minute.transporterCode || '........................'}</strong>
            </div>
            <div>
              <strong>BÊN NHẬN (ĐẠI LÝ)</strong>
              <div style={{ fontSize: 11.5, color: '#64748b' }}>(Ký, đóng dấu xác nhận)</div>
              <div style={{ height: 56 }} />
              <strong>{minute.receivedBy || '........................'}</strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

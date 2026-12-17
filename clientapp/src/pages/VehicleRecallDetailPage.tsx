import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  Car,
  CheckCircle2,
  FileWarning,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  Unlock,
  Wrench
} from 'lucide-react';
import { apiFetch, downloadExport, slugifyVietnamese } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { useVinaPageExportContext } from '../vinacore-ui/index.js';
import { StatusBadge } from '../components/UiPrimitives';
import { VehicleMediaAttachmentsView, VehicleThumbnail, splitMediaList } from '../utils/mediaUtils';

type RecallTab = 'vins' | 'dossier';

const fmtDate = (v?: string | null) => (v ? new Date(v).toLocaleDateString('vi-VN') : '—');

export function VehicleRecallDetailPage() {
  const { id: rawId } = useParams();
  const code = decodeURIComponent(rawId || '').trim();
  const navigate = useNavigate();
  const { notify } = useAuth();
  const { setExportConfig } = useVinaPageExportContext();

  const [activeTab, setActiveTab] = useState<RecallTab>('vins');
  const [loading, setLoading] = useState(true);
  const [campaign, setCampaign] = useState<any>(null);
  const [meta, setMeta] = useState<any>(null);
  const [dealers, setDealers] = useState<any[]>([]);
  const [vehicleMap, setVehicleMap] = useState<Record<string, any>>({});
  const [stopSaleMap, setStopSaleMap] = useState<Record<string, any>>({});

  const [vinSearch, setVinSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Open' | 'Notified' | 'Done'>('ALL');

  const [notifyPanelOpen, setNotifyPanelOpen] = useState(false);
  const [notifyDealer, setNotifyDealer] = useState('VN001');

  const [remediateVin, setRemediateVin] = useState<string | null>(null);
  const [doneForm, setDoneForm] = useState({
    doneBy: 'VN001',
    repairOrderNo: 'RO-2026-01',
    odoKm: '',
    technicianName: 'KTV Đại lý',
    note: ''
  });

  const [lockTarget, setLockTarget] = useState<{ vin: string; lock: boolean } | null>(null);
  const [lockReason, setLockReason] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!code) return;
    setLoading(true);
    try {
      const [detailRes, listRes, dRes, vRes, ssRes] = await Promise.all([
        apiFetch(`/api/recalls/${encodeURIComponent(code)}`),
        apiFetch('/api/recalls').catch(() => ({ items: [] })),
        apiFetch('/api/v1/masters/dealers?pageSize=50').catch(() => ({ items: [] })),
        apiFetch('/api/vehicles').catch(() => ({ items: [] })),
        apiFetch('/api/v1/recalls/stop-sale-vins').catch(() => ({ items: [] }))
      ]);

      setCampaign(detailRes);
      const foundMeta = (listRes.items || []).find(
        (c: any) => String(c.code || '').toUpperCase() === String(detailRes.code || code).toUpperCase()
      );
      setMeta(foundMeta || null);

      const dealerList = dRes.items || [];
      setDealers(dealerList);
      if (dealerList.length > 0) {
        setNotifyDealer((prev) => (dealerList.some((d: any) => d.dealerCode === prev) ? prev : dealerList[0].dealerCode));
      }

      const vMap: Record<string, any> = {};
      for (const v of vRes.items || []) vMap[String(v.vin || '').toUpperCase()] = v;
      setVehicleMap(vMap);

      const sMap: Record<string, any> = {};
      for (const s of ssRes.items || []) sMap[String(s.vin || '').toUpperCase()] = s;
      setStopSaleMap(sMap);
    } catch (e: any) {
      setCampaign(null);
      notify(false, e.message || `Không tìm thấy chiến dịch triệu hồi ${code}`);
    } finally {
      setLoading(false);
    }
  }, [code, notify]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const affectedVehicles = useMemo(() => {
    const list = campaign?.vehicles || [];
    return list.map((item: any) => {
      const key = String(item.vin || '').toUpperCase();
      return {
        ...item,
        vehicleInfo: vehicleMap[key] || null,
        stopSale: stopSaleMap[key] || null
      };
    });
  }, [campaign, vehicleMap, stopSaleMap]);

  const filteredVehicles = useMemo(() => {
    const kw = vinSearch.trim().toLowerCase();
    return affectedVehicles.filter((row: any) => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (!kw) return true;
      const v = row.vehicleInfo || {};
      return `${row.vin} ${v.model || ''} ${v.color || ''} ${v.ownerName || ''} ${v.plateNo || ''} ${row.doneBy || ''} ${row.repairOrderNo || ''} ${row.assignedDealerCode || ''}`
        .toLowerCase()
        .includes(kw);
    });
  }, [affectedVehicles, vinSearch, statusFilter]);

  const lockedCount = useMemo(
    () => affectedVehicles.filter((r: any) => Boolean(r.stopSale?.isLocked)).length,
    [affectedVehicles]
  );

  const handleExportFile = useCallback(
    async (kind: 'xlsx' | 'pdf') => {
      if (!campaign) return;
      const title = `Chiến dịch Triệu hồi ${campaign.code} — ${campaign.title}`;
      const slug = slugifyVietnamese(`recall-${campaign.code}`, `recall-${code}`);
      const columns = ['Số khung VIN', 'Dòng xe', 'Đại lý / Chủ xe', 'Trạng thái', 'Ngày TB', 'ĐL thực hiện / RO', 'ODO', 'KTV'];
      const rows = affectedVehicles.map((r: any) => [
        r.vin || '',
        r.vehicleInfo?.model || meta?.model || '—',
        r.vehicleInfo?.ownerName || r.assignedDealerCode || r.vehicleInfo?.dealerCode || '—',
        r.status || '',
        fmtDate(r.notifiedAt),
        r.doneBy ? `${r.doneBy} (${r.repairOrderNo || 'RO'})` : '—',
        r.odoKm ? `${Number(r.odoKm).toLocaleString('vi-VN')} km` : '—',
        r.technicianName || '—'
      ]);
      await downloadExport(`/api/v1/export/table.${kind}`, `${slug}.${kind}`, {
        method: 'POST',
        body: { title, columns, rows }
      });
    },
    [campaign, affectedVehicles, meta, code]
  );

  useEffect(() => {
    if (!campaign) {
      setExportConfig(null);
      return;
    }
    setExportConfig({
      title: `Chiến dịch Triệu hồi ${campaign.code}`,
      onExportExcel: () => handleExportFile('xlsx'),
      onExportPdf: () => handleExportFile('pdf')
    });
    return () => setExportConfig(null);
  }, [campaign, handleExportFile, setExportConfig]);

  const handleNotifyAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const res: any = await apiFetch(`/api/v1/recalls/${encodeURIComponent(code)}/notify`, {
        method: 'POST',
        body: { dealerCode: notifyDealer }
      });
      notify(true, `Đã gửi thông báo triệu hồi cho ${res.notified ?? 0} xe thuộc chiến dịch ${code}`);
      setNotifyPanelOpen(false);
      await loadDetail();
    } catch (err: any) {
      notify(false, err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleMarkDone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remediateVin) return;
    setBusyAction(true);
    try {
      await apiFetch(`/api/v1/recalls/${encodeURIComponent(code)}/done`, {
        method: 'POST',
        body: {
          vin: remediateVin,
          doneBy: doneForm.doneBy,
          repairOrderNo: doneForm.repairOrderNo || null,
          odoKm: doneForm.odoKm ? Number(doneForm.odoKm) : null,
          technicianName: doneForm.technicianName || null,
          note: doneForm.note || null
        }
      });
      notify(true, `Đã chốt hoàn tất khắc phục Recall ${code} cho VIN ${remediateVin}`);
      setRemediateVin(null);
      await loadDetail();
    } catch (err: any) {
      notify(false, err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleLock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lockTarget) return;
    setBusyAction(true);
    try {
      await apiFetch(`/api/v1/vehicles/${encodeURIComponent(lockTarget.vin)}/stop-sale-lock`, {
        method: 'POST',
        body: {
          lock: lockTarget.lock,
          reason: lockReason.trim() || (lockTarget.lock ? `Khóa Stop-Sale theo ${code}` : 'Mở khóa kiểm soát xuất kho')
        }
      });
      notify(true, lockTarget.lock ? `Đã khóa Stop-Sale VIN ${lockTarget.vin}` : `Đã mở khóa VIN ${lockTarget.vin}`);
      setLockTarget(null);
      setLockReason('');
      await loadDetail();
    } catch (err: any) {
      notify(false, err.message);
    } finally {
      setBusyAction(false);
    }
  };

  if (loading && !campaign) {
    return (
      <div className="mv-card" style={{ padding: 32, textAlign: 'center', color: '#64748b' }}>
        Đang tải Chiến dịch Triệu hồi <strong className="mono">{code}</strong>...
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="mv-card" style={{ padding: 28 }}>
        <button type="button" className="btn outline xs" onClick={() => navigate('/recalls')} style={{ marginBottom: 12 }}>
          <ArrowLeft size={13} /> Quay lại danh sách Triệu hồi
        </button>
        <h3 style={{ margin: 0 }}>Không tìm thấy Chiến dịch Triệu hồi {code}</h3>
      </div>
    );
  }

  const affectedTotal = Number(campaign.affected || affectedVehicles.length || 0);
  const doneTotal = Number(campaign.done || 0);
  const notifiedTotal = Number(campaign.notified || 0);
  const progressPct = affectedTotal > 0 ? Math.round((doneTotal * 100) / affectedTotal) : 100;

  return (
    <div>
      {/* Breadcrumb Bar */}
      <div className="mv-detail-bar">
        <div className="mv-detail-crumb">
          <button type="button" className="btn outline xs" onClick={() => navigate('/recalls')}>
            <ArrowLeft size={13} /> Quay lại
          </button>
          <Link to="/recalls" style={{ color: 'var(--brand)', fontWeight: 600, textDecoration: 'none' }}>
            Triệu hồi &amp; Stop-Sale
          </Link>
          <span>/</span>
          <strong className="mono" style={{ color: 'var(--text)' }}>{campaign.code}</strong>
        </div>
        <button type="button" className="btn outline xs" onClick={() => void loadDetail()}>
          <RefreshCw size={12} /> Làm mới
        </button>
      </div>

      {/* Hero Header */}
      <div className="mv-detail-hero">
        <div className="mv-detail-hero-top">
          <div style={{ minWidth: 0, flex: '1 1 340px' }}>
            <h1 className="mv-detail-title">
              <span className="mono">{campaign.code}</span>
              <StatusBadge value={campaign.severity || 'ServiceAction'} />
              <StatusBadge value={campaign.status} />
            </h1>
            <div style={{ fontSize: 14.5, fontWeight: 700, marginTop: 4 }}>{campaign.title}</div>
            <div className="mv-detail-sub">
              <span>Công văn Cục ĐK: <strong className="mono">{campaign.vrNoticeNo || meta?.vrNoticeNo || '—'}</strong></span>
              <span>·</span>
              <span>Dòng xe áp dụng: <strong>{meta?.model || 'Theo danh sách VIN'}</strong></span>
              <span>·</span>
              <span>Giờ công chuẩn: <strong>{meta?.standardLaborHours ?? 1}h</strong></span>
              {meta?.dueDate && (
                <>
                  <span>·</span>
                  <span>Hạn hoàn thành SLA: <strong className="mono">{fmtDate(meta.dueDate)}</strong></span>
                </>
              )}
            </div>
          </div>

          <div className="mv-detail-actions">
            {campaign.status === 'Open' && (
              <button type="button" className="btn warn" onClick={() => setNotifyPanelOpen((v) => !v)}>
                <Bell size={14} /> Thông báo tất cả VIN Open
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid #f1f5f9' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 4 }}>
            <span>
              Tiến độ khắc phục chiến dịch: <strong>{doneTotal} / {affectedTotal} xe</strong> ({progressPct}%)
            </span>
            <span style={{ color: '#64748b' }}>
              Đã thông báo: <strong>{notifiedTotal}</strong> · Còn lại: <strong>{Math.max(0, affectedTotal - doneTotal)}</strong>
            </span>
          </div>
          <div className="mv-credit-bar" style={{ margin: 0 }}>
            <div
              className="mv-credit-bar-fill"
              style={{
                width: `${progressPct}%`,
                background: progressPct === 100 ? 'var(--ok)' : campaign.severity === 'SafetyStopSale' ? 'var(--err)' : 'var(--brand)'
              }}
            />
          </div>
        </div>

        {notifyPanelOpen && (
          <form onSubmit={handleNotifyAll} className="mv-inline-panel warn">
            <div style={{ fontWeight: 700, marginBottom: 8 }}>
              <Bell size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Phát thông báo Triệu hồi hàng loạt cho các VIN ở trạng thái Open
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <select className="mv-select" style={{ flex: '1 1 260px' }} value={notifyDealer} onChange={(e) => setNotifyDealer(e.target.value)}>
                {dealers.length > 0
                  ? dealers.map((d) => <option key={d.dealerCode} value={d.dealerCode}>{d.dealerCode} — {d.dealerName}</option>)
                  : <option value="VN001">VN001</option>}
              </select>
              <button type="submit" className="btn warn" disabled={busyAction}>{busyAction ? 'Đang gửi...' : 'Xác nhận Gửi thông báo'}</button>
              <button type="button" className="btn outline" onClick={() => setNotifyPanelOpen(false)}>Hủy</button>
            </div>
          </form>
        )}
      </div>

      {/* KPI Strip */}
      <div className="mv-kpis">
        <div className="mv-kpi">
          <div className="mv-kpi-label">Tổng VIN ảnh hưởng</div>
          <div className="mv-kpi-val tnum">{affectedTotal} xe</div>
          <div className="mv-kpi-sub">Phạm vi chiến dịch {campaign.code}</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Đã gửi thông báo</div>
          <div className="mv-kpi-val tnum" style={{ color: 'var(--info)' }}>{notifiedTotal} xe</div>
          <div className="mv-kpi-sub">Chờ tiếp nhận xưởng dịch vụ</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Đã hoàn tất khắc phục</div>
          <div className="mv-kpi-val tnum" style={{ color: 'var(--ok)' }}>{doneTotal} ({progressPct}%)</div>
          <div className="mv-kpi-sub">Đóng chiến dịch tự động khi đạt 100%</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Đang khóa Stop-Sale</div>
          <div className="mv-kpi-val tnum" style={{ color: lockedCount > 0 ? 'var(--err)' : 'var(--ok)' }}>{lockedCount} xe</div>
          <div className="mv-kpi-sub">Tự động chặn lập DO khi chưa khắc phục</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mv-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={activeTab === 'vins'} className={`mv-tab ${activeTab === 'vins' ? 'active' : ''}`} onClick={() => setActiveTab('vins')}>
          <Car size={14} /> 1. Danh sách VIN ảnh hưởng &amp; Khắc phục ({affectedVehicles.length})
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'dossier'} className={`mv-tab ${activeTab === 'dossier' ? 'active' : ''}`} onClick={() => setActiveTab('dossier')}>
          <FileWarning size={14} /> 2. Hồ sơ Kỹ thuật &amp; Biện pháp Khắc phục
        </button>
      </div>

      {/* TAB 1: Affected VINs & Remediation */}
      {activeTab === 'vins' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {remediateVin && (
            <form onSubmit={handleMarkDone} className="mv-inline-panel ok" style={{ marginTop: 0 }}>
              <div style={{ fontWeight: 700, marginBottom: 8 }}>
                <Wrench size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                Chốt Hoàn thành Khắc phục Recall {campaign.code} — VIN <span className="mono">{remediateVin}</span>
              </div>
              <div className="mv-form-grid">
                <div className="mv-field">
                  <label>Đại lý thực hiện *</label>
                  <select className="mv-select" value={doneForm.doneBy} onChange={(e) => setDoneForm({ ...doneForm, doneBy: e.target.value })}>
                    {dealers.length > 0
                      ? dealers.map((d) => <option key={d.dealerCode} value={d.dealerCode}>{d.dealerCode} — {d.dealerName}</option>)
                      : <option value="VN001">VN001</option>}
                  </select>
                </div>
                <div className="mv-field">
                  <label>Số Lệnh sửa chữa (RO)</label>
                  <input className="mv-input mono" value={doneForm.repairOrderNo} onChange={(e) => setDoneForm({ ...doneForm, repairOrderNo: e.target.value })} placeholder="RO-2026-01" />
                </div>
                <div className="mv-field">
                  <label>ODO thực tế (km)</label>
                  <input className="mv-input" type="number" min={0} value={doneForm.odoKm} onChange={(e) => setDoneForm({ ...doneForm, odoKm: e.target.value })} />
                </div>
                <div className="mv-field">
                  <label>Kỹ thuật viên thực hiện</label>
                  <input className="mv-input" value={doneForm.technicianName} onChange={(e) => setDoneForm({ ...doneForm, technicianName: e.target.value })} />
                </div>
                <div className="mv-field" style={{ gridColumn: '1 / -1' }}>
                  <label>Ghi chú nghiệm thu khắc phục</label>
                  <input className="mv-input" value={doneForm.note} onChange={(e) => setDoneForm({ ...doneForm, note: e.target.value })} placeholder="Đã thay thế phụ tùng / cập nhật ECU đạt chuẩn OEM..." />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
                <button type="button" className="btn outline" onClick={() => setRemediateVin(null)}>Hủy</button>
                <button type="submit" className="btn ok" disabled={busyAction}>{busyAction ? 'Đang cập nhật...' : 'Xác nhận Hoàn tất Khắc phục'}</button>
              </div>
            </form>
          )}

          {lockTarget && (
            <form onSubmit={handleToggleLock} className={`mv-inline-panel ${lockTarget.lock ? 'danger' : 'ok'}`} style={{ marginTop: 0 }}>
              <div style={{ fontWeight: 700, marginBottom: 8 }}>
                {lockTarget.lock ? <Lock size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} /> : <Unlock size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />}
                {lockTarget.lock ? `Khóa Stop-Sale thủ công cho VIN ${lockTarget.vin}` : `Mở khóa Stop-Sale thủ công cho VIN ${lockTarget.vin}`}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  className="mv-input"
                  style={{ flex: '1 1 320px' }}
                  required
                  value={lockReason}
                  onChange={(e) => setLockReason(e.target.value)}
                  placeholder="Nhập lý do khóa / mở khóa kiểm soát xuất kho..."
                />
                <button type="submit" className={`btn ${lockTarget.lock ? 'danger' : 'ok'}`} disabled={busyAction}>
                  {busyAction ? 'Đang lưu...' : lockTarget.lock ? 'Xác nhận Khóa VIN' : 'Xác nhận Mở khóa'}
                </button>
                <button type="button" className="btn outline" onClick={() => setLockTarget(null)}>Đóng</button>
              </div>
            </form>
          )}

          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-toolbar">
              <div className="mv-filters">
                <div style={{ position: 'relative' }}>
                  <Search size={14} style={{ position: 'absolute', left: 9, top: 10, color: '#64748b' }} />
                  <input
                    className="mv-input"
                    style={{ paddingLeft: 28, minWidth: 230 }}
                    placeholder="Tìm VIN, dòng xe, chủ xe, RO..."
                    value={vinSearch}
                    onChange={(e) => setVinSearch(e.target.value)}
                  />
                </div>
                <select className="mv-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)}>
                  <option value="ALL">Tất cả trạng thái ({affectedVehicles.length})</option>
                  <option value="Open">Chưa thông báo (Open)</option>
                  <option value="Notified">Đã thông báo (Notified)</option>
                  <option value="Done">Đã khắc phục (Done)</option>
                </select>
              </div>
            </div>

            <div className="mv-table-wrap">
              <table className="mv-table" data-no-row-detail="true">
                <thead>
                  <tr>
                    <th>Ảnh xe</th>
                    <th>Số khung VIN</th>
                    <th>Dòng xe / Màu</th>
                    <th>Chủ xe / Đại lý</th>
                    <th>Trạng thái Recall</th>
                    <th>Thông báo / Hoàn tất</th>
                    <th>ĐL thực hiện / RO / KTV</th>
                    <th>Stop-Sale</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredVehicles.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                        Không có xe VIN nào phù hợp bộ lọc.
                      </td>
                    </tr>
                  ) : (
                    filteredVehicles.map((r: any) => {
                      const v = r.vehicleInfo || {};
                      const ss = r.stopSale;
                      const isDelivered = v.status === 'Delivered';
                      return (
                        <tr key={r.vin}>
                          <td>
                            <VehicleThumbnail
                              src={v.imageUrl}
                              model={v.model || meta?.model}
                              color={v.color}
                              vin={r.vin}
                              width={52}
                              height={36}
                              onClick={() => navigate(`/vehicles/${encodeURIComponent(r.vin)}`)}
                            />
                          </td>
                          <td>
                            <button type="button" className="mv-code-link mono" onClick={() => navigate(`/vehicles/${encodeURIComponent(r.vin)}`)}>
                              {r.vin}
                            </button>
                          </td>
                          <td>
                            <strong>{v.model || meta?.model || '—'}</strong>
                            <div style={{ fontSize: 11.5, color: '#64748b' }}>{v.color || '—'} · {v.plateNo || v.storageCode || '—'}</div>
                          </td>
                          <td>
                            <div>{v.ownerName || r.assignedDealerCode || v.dealerCode || 'Kho OEM'}</div>
                            <div style={{ fontSize: 11.5, color: '#64748b' }}>{v.status || '—'}</div>
                          </td>
                          <td><StatusBadge value={r.status} /></td>
                          <td>
                            <div style={{ fontSize: 12 }}>TB: {fmtDate(r.notifiedAt)}</div>
                            <div style={{ fontSize: 11.5, color: '#64748b' }}>Xong: {fmtDate(r.doneAt)}</div>
                          </td>
                          <td>
                            {r.doneBy ? (
                              <div>
                                <strong>{r.doneBy}</strong> · <span className="mono">{r.repairOrderNo || 'RO'}</span>
                                <div style={{ fontSize: 11.5, color: '#64748b' }}>
                                  {r.technicianName || 'KTV'}{r.odoKm ? ` · ${Number(r.odoKm).toLocaleString('vi-VN')} km` : ''}
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: '#64748b' }}>{r.assignedDealerCode || 'Chưa phân xưởng'}</span>
                            )}
                          </td>
                          <td>
                            {ss ? (
                              <span className={`badge ${ss.isLocked ? 'err' : 'ok'}`}>{ss.isLocked ? 'Đang khóa' : 'Sẵn sàng'}</span>
                            ) : (
                              <span className="badge neutral">—</span>
                            )}
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                              {r.status !== 'Done' && (
                                <button
                                  type="button"
                                  className="btn ok xs"
                                  onClick={() => {
                                    setLockTarget(null);
                                    setDoneForm({
                                      doneBy: r.assignedDealerCode || v.dealerCode || dealers[0]?.dealerCode || 'VN001',
                                      repairOrderNo: 'RO-2026-01',
                                      odoKm: v.currentOdoKm ? String(v.currentOdoKm) : '',
                                      technicianName: 'KTV Đại lý',
                                      note: ''
                                    });
                                    setRemediateVin(r.vin);
                                  }}
                                >
                                  <CheckCircle2 size={12} /> Chốt Hoàn thành
                                </button>
                              )}
                              {!isDelivered && ss && (
                                <button
                                  type="button"
                                  className={`btn xs ${ss.manualLock ? 'outline' : 'danger'}`}
                                  onClick={() => {
                                    setRemediateVin(null);
                                    setLockReason(ss.manualLock ? 'Đã kiểm soát đạt chuẩn xuất kho' : `Khóa Stop-Sale theo ${campaign.code}`);
                                    setLockTarget({ vin: r.vin, lock: !ss.manualLock });
                                  }}
                                >
                                  {ss.manualLock ? <><Unlock size={12} /> Mở khóa</> : <><Lock size={12} /> Khóa</>}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Technical Campaign Dossier */}
      {activeTab === 'dossier' && (
        <div className="mv-card" style={{ marginBottom: 0 }}>
          <div className="mv-card-head">
            <h3 className="mv-card-title">
              <ShieldAlert size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Hồ sơ Kỹ thuật &amp; Công văn Cục Đăng kiểm Việt Nam
            </h3>
          </div>
          <div className="mv-kv-grid" style={{ marginBottom: 14 }}>
            <div className="mv-kv-item"><div className="mv-kv-label">Mã Chiến dịch</div><div className="mv-kv-val mono">{campaign.code}</div></div>
            <div className="mv-kv-item"><div className="mv-kv-label">Mức độ nghiêm trọng</div><div className="mv-kv-val"><StatusBadge value={campaign.severity} /></div></div>
            <div className="mv-kv-item"><div className="mv-kv-label">Công văn Cục ĐKVN</div><div className="mv-kv-val mono">{campaign.vrNoticeNo || meta?.vrNoticeNo || '—'}</div></div>
            <div className="mv-kv-item"><div className="mv-kv-label">Dòng xe phạm vi</div><div className="mv-kv-val">{meta?.model || 'Chỉ định theo danh sách VIN'}</div></div>
            <div className="mv-kv-item"><div className="mv-kv-label">Định mức giờ công FRT</div><div className="mv-kv-val tnum">{meta?.standardLaborHours ?? 1.0} giờ</div></div>
            <div className="mv-kv-item"><div className="mv-kv-label">Ngày phát hành / Hạn SLA</div><div className="mv-kv-val mono">{fmtDate(meta?.createdAt)} → {fmtDate(meta?.dueDate)}</div></div>
          </div>

          <div className="mv-grid-2" style={{ marginBottom: 0 }}>
            <div className="mv-inline-panel danger" style={{ marginTop: 0 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', marginBottom: 6 }}>Nguyên nhân kỹ thuật (Root Cause)</div>
              <div style={{ fontSize: 13.5 }}>{meta?.reason || 'Đang theo dõi mô tả kỹ thuật từ nhà sản xuất (OEM Bulletin).'}</div>
            </div>
            <div className="mv-inline-panel ok" style={{ marginTop: 0 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', marginBottom: 6 }}>Biện pháp khắc phục chuẩn (Remedy)</div>
              <div style={{ fontSize: 13.5 }}>{meta?.remedy || 'Kiểm tra, thay thế chi tiết / cập nhật phần mềm điều khiển miễn phí tại Đại lý ủy quyền.'}</div>
            </div>
          </div>

          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
            <VehicleMediaAttachmentsView
              imageUrl={affectedVehicles.flatMap((x: any) => splitMediaList(x.vehicleInfo?.imageUrl)).join('\n')}
              videoUrl={affectedVehicles.flatMap((x: any) => splitMediaList(x.vehicleInfo?.videoUrl)).join('\n')}
              pdfUrl={affectedVehicles.flatMap((x: any) => splitMediaList(x.vehicleInfo?.pdfUrl)).join('\n')}
              model={meta?.model || campaign.code}
              vin={campaign.code}
            />
          </div>
        </div>
      )}
    </div>
  );
}

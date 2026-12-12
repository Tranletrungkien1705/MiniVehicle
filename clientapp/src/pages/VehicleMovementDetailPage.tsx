import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRightLeft,
  Car,
  CheckCircle2,
  Clock,
  Coins,
  MapPin,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  Truck,
  XCircle
} from 'lucide-react';
import { apiFetch, downloadExport, slugifyVietnamese } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { useVinaPageExportContext } from '../vinacore-ui/index.js';
import { StatusBadge } from '../components/UiPrimitives';

export type MovementType = 'transfer' | 'retrieve' | 'transport';
type MovementTab = 'overview' | 'manifest' | 'timeline';

interface MovementConfig {
  label: string;
  listPath: string;
  listLabel: string;
  steps: Array<{ key: string; label: string }>;
}

const MOVEMENT_CONFIG: Record<MovementType, MovementConfig> = {
  transfer: {
    label: 'Phiếu Điều chuyển Xe',
    listPath: '/transfers',
    listLabel: 'Điều chuyển Kho / Đại lý',
    steps: [
      { key: 'Requested', label: 'Đề nghị điều chuyển' },
      { key: 'InTransit', label: 'Đang vận chuyển' },
      { key: 'Received', label: 'Đại lý đã nhập kho' }
    ]
  },
  retrieve: {
    label: 'Lệnh Thu hồi Xe về Kho OEM',
    listPath: '/retrieves',
    listLabel: 'Thu hồi Xe về kho',
    steps: [
      { key: 'Requested', label: 'Lập lệnh thu hồi' },
      { key: 'Approved', label: 'Đã phê duyệt' },
      { key: 'InTransit', label: 'Đang xuất trả' },
      { key: 'Received', label: 'Đã nhập kho OEM' }
    ]
  },
  transport: {
    label: 'Kế hoạch Vận chuyển Xe lồng',
    listPath: '/transports',
    listLabel: 'Điều xe Lồng & Vận tải',
    steps: [
      { key: 'Pending', label: 'Chờ duyệt' },
      { key: 'Approved', label: 'Đã duyệt chuyến' },
      { key: 'InTransit', label: 'Đang chạy trên tuyến' },
      { key: 'Completed', label: 'Đã hạ tải hoàn tất' }
    ]
  }
};

const fmtDateTime = (v?: string | null) => (v ? new Date(v).toLocaleString('vi-VN') : '—');

export function VehicleMovementDetailPage({ movementType }: { movementType: MovementType }) {
  const { id: rawId } = useParams();
  const docId = decodeURIComponent(rawId || '').trim();
  const navigate = useNavigate();
  const { notify } = useAuth();
  const { setExportConfig } = useVinaPageExportContext();

  const cfg = MOVEMENT_CONFIG[movementType];

  const [activeTab, setActiveTab] = useState<MovementTab>('overview');
  const [loading, setLoading] = useState(true);
  const [record, setRecord] = useState<any>(null);
  const [dealers, setDealers] = useState<any[]>([]);
  const [storages, setStorages] = useState<any[]>([]);
  const [transporters, setTransporters] = useState<any[]>([]);
  const [vinEvents, setVinEvents] = useState<any[]>([]);

  const [pendingAction, setPendingAction] = useState<{ action: string; label: string; tone: string } | null>(null);
  const [actionNote, setActionNote] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!docId) return;
    setLoading(true);
    try {
      const [dRes, sRes, tpRes] = await Promise.all([
        apiFetch('/api/v1/masters/dealers?pageSize=50').catch(() => ({ items: [] })),
        apiFetch('/api/v1/masters/storages?pageSize=50').catch(() => ({ items: [] })),
        movementType === 'transport'
          ? apiFetch('/api/v1/masters/transporters?pageSize=50').catch(() => ({ items: [] }))
          : Promise.resolve({ items: [] })
      ]);
      setDealers(dRes.items || []);
      setStorages(sRes.items || []);
      setTransporters(tpRes.items || []);

      if (movementType === 'transfer') {
        const [tRes, vRes] = await Promise.all([
          apiFetch('/api/transfers'),
          apiFetch('/api/vehicles').catch(() => ({ items: [] }))
        ]);
        const found = (tRes.items || []).find(
          (x: any) => String(x.code || '').toUpperCase() === docId.toUpperCase()
        );
        if (!found) {
          setRecord(null);
          notify(false, `Không tìm thấy phiếu điều chuyển ${docId}`);
          return;
        }
        const veh = (vRes.items || []).find(
          (v: any) => String(v.vin || '').toUpperCase() === String(found.vin || '').toUpperCase()
        );
        setRecord({
          ...found,
          docNo: found.code,
          vins: [
            {
              vin: found.vin,
              storageCode: veh?.storageCode || found.fromDealer || '—',
              status: found.status,
              remark: found.note || '',
              vehicle: veh
                ? { model: veh.model, color: veh.color, engineNo: veh.engineNo, status: veh.status, dealerCode: veh.dealerCode }
                : null
            }
          ]
        });
        if (found.vin) {
          const hist = await apiFetch(`/api/vehicles/${encodeURIComponent(found.vin)}/history`).catch(() => ({ events: [] }));
          setVinEvents((hist.events || hist.items || []).slice(0, 12));
        } else {
          setVinEvents([]);
        }
      } else if (movementType === 'retrieve') {
        const rRes = await apiFetch(`/api/retrieves/${encodeURIComponent(docId)}`);
        setRecord({
          ...rRes,
          docNo: rRes.retrieveNo,
          vins: rRes.vins || []
        });
        const firstVin = rRes.vins?.[0]?.vin;
        if (firstVin) {
          const hist = await apiFetch(`/api/vehicles/${encodeURIComponent(firstVin)}/history`).catch(() => ({ events: [] }));
          setVinEvents((hist.events || hist.items || []).slice(0, 12));
        } else {
          setVinEvents([]);
        }
      } else {
        const [trRes, listRes] = await Promise.all([
          apiFetch(`/api/transport-requests/${encodeURIComponent(docId)}`),
          apiFetch('/api/transport-requests').catch(() => ({ items: [] }))
        ]);
        const listMatch = (listRes.items || []).find(
          (x: any) => String(x.transportReqNo || '').toUpperCase() === String(trRes.transportReqNo || docId).toUpperCase()
        );
        setRecord({
          ...(listMatch || {}),
          ...trRes,
          docNo: trRes.transportReqNo,
          vins: trRes.vins || []
        });
        const firstVin = trRes.vins?.[0]?.vin;
        if (firstVin) {
          const hist = await apiFetch(`/api/vehicles/${encodeURIComponent(firstVin)}/history`).catch(() => ({ events: [] }));
          setVinEvents((hist.events || hist.items || []).slice(0, 12));
        } else {
          setVinEvents([]);
        }
      }
    } catch (e: any) {
      setRecord(null);
      notify(false, e.message || `Không tìm thấy chứng từ ${docId}`);
    } finally {
      setLoading(false);
    }
  }, [docId, movementType, notify]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const dealerByCode = useMemo(() => {
    const map: Record<string, any> = {};
    for (const d of dealers) map[String(d.dealerCode || '').toUpperCase()] = d;
    return map;
  }, [dealers]);

  const storageByCode = useMemo(() => {
    const map: Record<string, any> = {};
    for (const s of storages) map[String(s.storageCode || '').toUpperCase()] = s;
    return map;
  }, [storages]);

  const transporterInfo = useMemo(() => {
    if (!record?.transporterCode) return null;
    return transporters.find((t) => t.transporterCode === record.transporterCode) || null;
  }, [transporters, record?.transporterCode]);

  const routeEndpoints = useMemo(() => {
    if (!record) return { sourceCode: '—', sourceName: '—', destCode: '—', destName: '—' };
    if (movementType === 'transfer') {
      const src = record.fromDealer || 'Kho OEM';
      const dst = record.toDealer || '—';
      const srcD = dealerByCode[String(src).toUpperCase()];
      const dstD = dealerByCode[String(dst).toUpperCase()];
      return {
        sourceCode: src,
        sourceName: srcD ? `${srcD.dealerName} (${srcD.region || ''})` : 'Kho xuất phát / Đại lý nguồn',
        destCode: dst,
        destName: dstD ? `${dstD.dealerName} (${dstD.region || ''})` : 'Đại lý tiếp nhận'
      };
    }
    if (movementType === 'retrieve') {
      const src = record.dealerCode || '—';
      const dst = record.toStorage || 'Kho OEM';
      const srcD = dealerByCode[String(src).toUpperCase()];
      const dstS = storageByCode[String(dst).toUpperCase()];
      return {
        sourceCode: src,
        sourceName: srcD ? `${srcD.dealerName} (${srcD.region || ''})` : 'Đại lý trả xe',
        destCode: dst,
        destName: dstS ? `${dstS.storageName} (${dstS.address || dstS.region || ''})` : 'Kho OEM tiếp nhận'
      };
    }
    const src = record.fromStorage || 'Kho xuất phát';
    const dst = record.toStorage || record.dealerCode || 'Bãi hạ tải';
    const srcS = storageByCode[String(src).toUpperCase()];
    const dstS = storageByCode[String(dst).toUpperCase()];
    const dstD = dealerByCode[String(record.dealerCode || '').toUpperCase()];
    return {
      sourceCode: src,
      sourceName: srcS ? `${srcS.storageName} (${srcS.region || ''})` : 'Kho xuất hàng OEM',
      destCode: dst,
      destName: dstS ? dstS.storageName : dstD ? `${dstD.dealerName} (${dstD.dealerCode})` : 'Bãi hạ tải Đại lý'
    };
  }, [record, movementType, dealerByCode, storageByCode]);

  const timelineItems = useMemo(() => {
    if (!record) return [];
    const items: Array<{ label: string; time?: string | null; state: 'done' | 'current' | 'pending' | 'err'; detail?: string }> = [
      {
        label: `Khởi tạo ${cfg.label}`,
        time: record.createdAt,
        state: 'done',
        detail: `Chứng từ ${record.docNo} · ${routeEndpoints.sourceCode} → ${routeEndpoints.destCode}`
      }
    ];
    if (record.approvedAt || ['Approved', 'InTransit', 'Completed', 'Received'].includes(record.status)) {
      items.push({
        label: movementType === 'transfer' ? 'Phê duyệt & Xuất kho điều chuyển' : 'Phê duyệt lệnh điều vận',
        time: record.approvedAt,
        state: record.approvedAt ? 'done' : 'pending'
      });
    }
    if (movementType === 'transport') {
      items.push({
        label: 'Xuất bến xe lồng (InTransit)',
        time: record.dispatchedAt,
        state: record.dispatchedAt ? 'done' : record.status === 'Approved' ? 'current' : 'pending',
        detail: record.truckPlateNo ? `Xe lồng ${record.truckPlateNo} · Tài xế ${record.driverName || '—'}` : undefined
      });
      items.push({
        label: 'Hạ tải & Hoàn tất bàn giao (Completed)',
        time: record.completedAt,
        state: record.completedAt ? 'done' : record.status === 'InTransit' ? 'current' : 'pending'
      });
      if (record.freightSettlementStatus === 'Settled') {
        items.push({
          label: 'Đối soát & Chốt cước vận tải',
          time: record.freightSettledAt,
          state: 'done',
          detail: `Tổng cước: ${Number((record.freightFeeVnd || 0) + (record.tollFeeVnd || 0)).toLocaleString('vi-VN')} đ`
        });
      }
    } else {
      items.push({
        label: movementType === 'retrieve' ? 'Nhập kho OEM hoàn tất (Received)' : 'Đại lý xác nhận nhập kho (Received)',
        time: record.receivedAt,
        state: record.receivedAt ? 'done' : record.status === 'InTransit' ? 'current' : 'pending'
      });
    }
    if (record.status === 'Rejected' || record.status === 'Cancelled') {
      items.push({
        label: record.status === 'Rejected' ? 'Đã từ chối chứng từ' : 'Đã hủy chứng từ',
        time: record.approvedAt || record.createdAt,
        state: 'err',
        detail: record.remark || record.reason || 'Chứng từ đã dừng xử lý.'
      });
    }
    return items;
  }, [record, cfg.label, movementType, routeEndpoints]);

  const manifestRows = useMemo(() => record?.vins || [], [record]);

  const handleExportFile = useCallback(
    async (kind: 'xlsx' | 'pdf') => {
      if (!record) return;
      const title = `${cfg.label} ${record.docNo}`;
      const slug = slugifyVietnamese(`${movementType}-${record.docNo}`, `${movementType}-${docId}`);
      const columns = ['Số khung VIN', 'Dòng xe', 'Màu sắc', 'Số máy', 'Kho / DO', 'Trạng thái xe', 'Ghi chú'];
      const rows = manifestRows.map((line: any) => [
        line.vin || '',
        line.vehicle?.model || '—',
        line.vehicle?.color || '—',
        line.vehicle?.engineNo || '—',
        line.deliveryOrderNo || line.storageCode || '—',
        line.vehicle?.status || line.status || '—',
        line.remark || '—'
      ]);
      await downloadExport(`/api/v1/export/table.${kind}`, `${slug}.${kind}`, {
        method: 'POST',
        body: { title, columns, rows }
      });
    },
    [record, cfg.label, movementType, docId, manifestRows]
  );

  useEffect(() => {
    if (!record) {
      setExportConfig(null);
      return;
    }
    setExportConfig({
      title: `${cfg.label} ${record.docNo}`,
      onExportExcel: () => handleExportFile('xlsx'),
      onExportPdf: () => handleExportFile('pdf')
    });
    return () => setExportConfig(null);
  }, [record, cfg.label, handleExportFile, setExportConfig]);

  const executeTransition = async (action: string, note?: string) => {
    setBusyAction(true);
    try {
      if (movementType === 'transfer') {
        await apiFetch(`/api/transfers/${encodeURIComponent(docId)}/${action}`, { method: 'POST' });
      } else if (movementType === 'retrieve') {
        await apiFetch(`/api/retrieves/${encodeURIComponent(docId)}/${action}`, {
          method: 'POST',
          body: { note: note || `Thực hiện ${action}` }
        });
      } else {
        await apiFetch(`/api/transport-requests/${encodeURIComponent(docId)}/${action}`, {
          method: 'POST',
          body: { note: note || `Thực hiện ${action}` }
        });
      }
      notify(true, `Đã cập nhật ${cfg.label} ${docId} (${action})`);
      setPendingAction(null);
      setActionNote('');
      await loadDetail();
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleSettleFreight = async () => {
    setBusyAction(true);
    try {
      const res = await apiFetch(`/api/transport-requests/${encodeURIComponent(docId)}/freight-settle`, {
        method: 'POST',
        body: {}
      });
      notify(true, `Đã chốt đối soát cước ${docId}: ${Number(res.totalPayableVnd || 0).toLocaleString('vi-VN')} đ`);
      await loadDetail();
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setBusyAction(false);
    }
  };

  if (loading && !record) {
    return (
      <div className="mv-card" style={{ padding: 32, textAlign: 'center', color: '#64748b' }}>
        Đang tải {cfg.label} <strong className="mono">{docId}</strong>...
      </div>
    );
  }

  if (!record) {
    return (
      <div className="mv-card" style={{ padding: 28 }}>
        <button type="button" className="btn outline xs" onClick={() => navigate(cfg.listPath)} style={{ marginBottom: 12 }}>
          <ArrowLeft size={13} /> Quay lại {cfg.listLabel}
        </button>
        <h3 style={{ margin: 0 }}>Không tìm thấy {cfg.label} {docId}</h3>
      </div>
    );
  }

  const currentStepIdx = cfg.steps.findIndex((s) => s.key === record.status);
  const isTerminalError = record.status === 'Rejected' || record.status === 'Cancelled';
  const totalFreight = Number(record.freightFeeVnd || 0) + Number(record.tollFeeVnd || 0);

  return (
    <div>
      {/* Breadcrumb */}
      <div className="mv-detail-bar">
        <div className="mv-detail-crumb">
          <button type="button" className="btn outline xs" onClick={() => navigate(cfg.listPath)}>
            <ArrowLeft size={13} /> Quay lại
          </button>
          <Link to={cfg.listPath} style={{ color: 'var(--brand)', fontWeight: 600, textDecoration: 'none' }}>
            {cfg.listLabel}
          </Link>
          <span>/</span>
          <strong className="mono" style={{ color: 'var(--text)' }}>{record.docNo}</strong>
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
              {movementType === 'transfer' ? <ArrowRightLeft size={18} color="var(--brand)" /> : movementType === 'retrieve' ? <RotateCcw size={18} color="var(--brand)" /> : <Truck size={18} color="var(--brand)" />}
              <span className="mono">{record.docNo}</span>
              <StatusBadge value={record.status} />
              {movementType === 'transport' && (
                <StatusBadge value={record.freightSettlementStatus || 'Unsettled'} />
              )}
            </h1>
            <div className="mv-detail-sub">
              <span>Tuyến điều vận:</span>
              <strong className="mono">{routeEndpoints.sourceCode}</strong>
              <span>→</span>
              <strong className="mono">{routeEndpoints.destCode}</strong>
              <span>·</span>
              <span>Số lượng xe: <strong>{manifestRows.length} xe VIN</strong></span>
              {movementType === 'transport' && record.truckPlateNo && (
                <>
                  <span>·</span>
                  <span>Xe lồng: <strong className="mono">{record.truckPlateNo}</strong> ({record.driverName || '—'})</span>
                </>
              )}
            </div>
          </div>

          <div className="mv-detail-actions">
            {/* Transfer Actions */}
            {movementType === 'transfer' && record.status === 'Requested' && (
              <>
                <button type="button" className="btn" disabled={busyAction} onClick={() => void executeTransition('approve')}>
                  <CheckCircle2 size={14} /> Duyệt &amp; Xuất kho
                </button>
                <button type="button" className="btn danger" disabled={busyAction} onClick={() => void executeTransition('reject')}>
                  <XCircle size={14} /> Từ chối
                </button>
              </>
            )}
            {movementType === 'transfer' && record.status === 'InTransit' && (
              <button type="button" className="btn ok" disabled={busyAction} onClick={() => void executeTransition('receive')}>
                <PackageCheck size={14} /> Xác nhận Nhập kho ĐL
              </button>
            )}

            {/* Retrieve Actions */}
            {movementType === 'retrieve' && record.status === 'Requested' && (
              <>
                <button type="button" className="btn" disabled={busyAction} onClick={() => void executeTransition('approve', 'Phê duyệt lệnh thu hồi')}>
                  <CheckCircle2 size={14} /> Duyệt lệnh thu hồi
                </button>
                <button type="button" className="btn danger" onClick={() => setPendingAction({ action: 'reject', label: 'Từ chối lệnh thu hồi', tone: 'danger' })}>
                  <XCircle size={14} /> Từ chối
                </button>
              </>
            )}
            {movementType === 'retrieve' && record.status === 'Approved' && (
              <>
                <button type="button" className="btn warn" disabled={busyAction} onClick={() => void executeTransition('dispatch', 'Đại lý xuất trả xe về kho OEM')}>
                  <Truck size={14} /> Xuất trả xe
                </button>
                <button type="button" className="btn outline" onClick={() => setPendingAction({ action: 'cancel', label: 'Hủy lệnh thu hồi', tone: 'danger' })}>
                  Hủy lệnh
                </button>
              </>
            )}
            {movementType === 'retrieve' && record.status === 'InTransit' && (
              <button type="button" className="btn ok" disabled={busyAction} onClick={() => void executeTransition('receive', 'Kho OEM xác nhận nhập trả thành công')}>
                <PackageCheck size={14} /> Nhập kho OEM
              </button>
            )}

            {/* Transport Actions */}
            {movementType === 'transport' && record.status === 'Pending' && (
              <>
                <button type="button" className="btn" disabled={busyAction} onClick={() => void executeTransition('approve', 'Duyệt kế hoạch xe lồng')}>
                  <CheckCircle2 size={14} /> Duyệt kế hoạch
                </button>
                <button type="button" className="btn danger" onClick={() => setPendingAction({ action: 'reject', label: 'Từ chối kế hoạch vận chuyển', tone: 'danger' })}>
                  <XCircle size={14} /> Từ chối
                </button>
              </>
            )}
            {movementType === 'transport' && record.status === 'Approved' && (
              <>
                <button type="button" className="btn warn" disabled={busyAction} onClick={() => void executeTransition('dispatch', 'Xe lồng xuất bến')}>
                  <Truck size={14} /> Xuất bến
                </button>
                <button type="button" className="btn outline" onClick={() => setPendingAction({ action: 'cancel', label: 'Hủy chuyến vận chuyển', tone: 'danger' })}>
                  Hủy chuyến
                </button>
              </>
            )}
            {movementType === 'transport' && record.status === 'InTransit' && (
              <button type="button" className="btn ok" disabled={busyAction} onClick={() => void executeTransition('complete', 'Hoàn tất hạ tải tại bãi đại lý')}>
                <PackageCheck size={14} /> Xác nhận Hạ tải
              </button>
            )}
            {movementType === 'transport' && (record.status === 'Completed' || record.status === 'InTransit') && record.freightSettlementStatus !== 'Settled' && (
              <button type="button" className="btn teal" disabled={busyAction} onClick={() => void handleSettleFreight()}>
                <Coins size={14} /> Chốt đối soát cước
              </button>
            )}
          </div>
        </div>

        {/* Status Stepper */}
        <div className="mv-stepper" style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid #f1f5f9' }}>
          {cfg.steps.map((st, idx) => {
            const cls = isTerminalError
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
          {isTerminalError && <span className="badge err">{record.status}</span>}
        </div>

        {pendingAction && (
          <form
            className={`mv-inline-panel ${pendingAction.tone}`}
            onSubmit={(e) => {
              e.preventDefault();
              void executeTransition(pendingAction.action, actionNote.trim() || pendingAction.label);
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: 8 }}>{pendingAction.label} — {record.docNo}</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                className="mv-input"
                style={{ flex: '1 1 320px' }}
                required
                value={actionNote}
                onChange={(e) => setActionNote(e.target.value)}
                placeholder="Nhập ghi chú / lý do xử lý chứng từ..."
              />
              <button type="submit" className="btn danger" disabled={busyAction}>{busyAction ? 'Đang xử lý...' : 'Xác nhận'}</button>
              <button type="button" className="btn outline" onClick={() => setPendingAction(null)}>Đóng</button>
            </div>
          </form>
        )}
      </div>

      {/* KPI Strip */}
      <div className="mv-kpis">
        <div className="mv-kpi">
          <div className="mv-kpi-label">Điểm xuất phát (Source)</div>
          <div className="mv-kpi-val mono" style={{ fontSize: 18, color: 'var(--text)' }}>{routeEndpoints.sourceCode}</div>
          <div className="mv-kpi-sub">{routeEndpoints.sourceName}</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Điểm tiếp nhận (Destination)</div>
          <div className="mv-kpi-val mono" style={{ fontSize: 18, color: 'var(--brand)' }}>{routeEndpoints.destCode}</div>
          <div className="mv-kpi-sub">{routeEndpoints.destName}</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Bảng kê Xe VIN</div>
          <div className="mv-kpi-val tnum">{manifestRows.length} xe</div>
          <div className="mv-kpi-sub">Trạng thái chứng từ: {record.status}</div>
        </div>
        {movementType === 'transport' ? (
          <div className="mv-kpi">
            <div className="mv-kpi-label">Tổng Cước &amp; Cầu đường</div>
            <div className="mv-kpi-val tnum" style={{ fontSize: 20, color: 'var(--teal)' }}>
              {totalFreight.toLocaleString('vi-VN')} đ
            </div>
            <div className="mv-kpi-sub">
              Cước {Number(record.freightFeeVnd || 0).toLocaleString('vi-VN')} đ + Phí {Number(record.tollFeeVnd || 0).toLocaleString('vi-VN')} đ
            </div>
          </div>
        ) : (
          <div className="mv-kpi">
            <div className="mv-kpi-label">Thời gian tạo / Hoàn tất</div>
            <div className="mv-kpi-val mono" style={{ fontSize: 15, color: 'var(--text)' }}>{fmtDateTime(record.createdAt)}</div>
            <div className="mv-kpi-sub">Hoàn tất: {fmtDateTime(record.receivedAt || record.completedAt)}</div>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="mv-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={activeTab === 'overview'} className={`mv-tab ${activeTab === 'overview' ? 'active' : ''}`} onClick={() => setActiveTab('overview')}>
          <MapPin size={14} /> 1. Tuyến Kho, Đại lý &amp; Phương tiện
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'manifest'} className={`mv-tab ${activeTab === 'manifest' ? 'active' : ''}`} onClick={() => setActiveTab('manifest')}>
          <Car size={14} /> 2. Bảng kê Xe VIN ({manifestRows.length})
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'timeline'} className={`mv-tab ${activeTab === 'timeline' ? 'active' : ''}`} onClick={() => setActiveTab('timeline')}>
          <Clock size={14} /> 3. Tiến trình &amp; Nhật ký ({timelineItems.length})
        </button>
      </div>

      {/* TAB 1: Route & Carrier Info */}
      {activeTab === 'overview' && (
        <div className="mv-grid-2" style={{ marginBottom: 0 }}>
          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head"><h3 className="mv-card-title">Hồ sơ Điều vận &amp; Kho/Đại lý</h3></div>
            <div className="mv-kv-grid">
              <div className="mv-kv-item"><div className="mv-kv-label">Số chứng từ</div><div className="mv-kv-val mono">{record.docNo}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Phân loại</div><div className="mv-kv-val">{cfg.label}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Kho / Đại lý xuất</div><div className="mv-kv-val">{routeEndpoints.sourceCode} — {routeEndpoints.sourceName}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Kho / Đại lý nhận</div><div className="mv-kv-val">{routeEndpoints.destCode} — {routeEndpoints.destName}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Ngày lập chứng từ</div><div className="mv-kv-val mono">{fmtDateTime(record.createdAt)}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Ngày duyệt</div><div className="mv-kv-val mono">{fmtDateTime(record.approvedAt)}</div></div>
              <div className="mv-kv-item" style={{ gridColumn: '1 / -1' }}>
                <div className="mv-kv-label">{movementType === 'retrieve' ? 'Lý do thu hồi về kho OEM' : 'Ghi chú điều vận'}</div>
                <div className="mv-kv-val">{record.reason || record.remark || record.note || 'Không có ghi chú bổ sung.'}</div>
              </div>
            </div>
          </div>

          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head">
              <h3 className="mv-card-title">
                <Truck size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                {movementType === 'transport' ? 'Nhà xe, Xe lồng, Tài xế & Cước vận tải' : 'Thông tin Đại lý & Trạng thái Bàn giao'}
              </h3>
            </div>
            {movementType === 'transport' ? (
              <div className="mv-kv-grid">
                <div className="mv-kv-item">
                  <div className="mv-kv-label">Đơn vị vận tải (Nhà xe)</div>
                  <div className="mv-kv-val">{record.transporterCode || '—'}{transporterInfo ? ` — ${transporterInfo.companyName}` : ''}</div>
                </div>
                <div className="mv-kv-item"><div className="mv-kv-label">Hợp đồng vận tải</div><div className="mv-kv-val mono">{record.transportContractNo || '—'}</div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Biển số xe lồng</div><div className="mv-kv-val mono">{record.truckPlateNo || '—'}</div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Tài xế / SĐT</div><div className="mv-kv-val">{record.driverName || '—'} {record.driverPhone ? `(${record.driverPhone})` : ''}</div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Dự kiến xuất bến / Đến nơi</div><div className="mv-kv-val mono">{fmtDateTime(record.estimatedDeparture)} → {fmtDateTime(record.estimatedArrival)}</div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Mã tuyến / Đối soát cước</div><div className="mv-kv-val">{record.routeCode || 'Mặc định'} · <StatusBadge value={record.freightSettlementStatus || 'Unsettled'} /></div></div>
              </div>
            ) : (
              <div className="mv-kv-grid">
                <div className="mv-kv-item"><div className="mv-kv-label">Đại lý liên quan</div><div className="mv-kv-val">{record.dealerCode || record.toDealer || '—'}</div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Số lượng xe trong phiếu</div><div className="mv-kv-val tnum">{manifestRows.length} xe VIN</div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Thời điểm hoàn tất</div><div className="mv-kv-val mono">{fmtDateTime(record.receivedAt)}</div></div>
                <div className="mv-kv-item"><div className="mv-kv-label">Trạng thái hiện tại</div><div className="mv-kv-val"><StatusBadge value={record.status} /></div></div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: VIN Manifest */}
      {activeTab === 'manifest' && (
        <div className="mv-card" style={{ marginBottom: 0 }}>
          <div className="mv-card-head">
            <h3 className="mv-card-title">Bảng kê Danh sách Xe VIN ({manifestRows.length} xe)</h3>
          </div>
          <div className="mv-table-wrap">
            <table className="mv-table" data-no-row-detail="true">
              <thead>
                <tr>
                  <th>Số khung VIN</th>
                  <th>Dòng xe</th>
                  <th>Màu sắc</th>
                  <th>Số máy (Engine No)</th>
                  <th>{movementType === 'transport' ? 'Lệnh giao DO / Kho' : 'Kho bãi'}</th>
                  <th>Trạng thái xe</th>
                  <th>Ghi chú</th>
                  <th>Hồ sơ</th>
                </tr>
              </thead>
              <tbody>
                {manifestRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                      Chưa có danh sách VIN trên chứng từ này.
                    </td>
                  </tr>
                ) : (
                  manifestRows.map((line: any) => (
                    <tr key={line.vin}>
                      <td>
                        <button type="button" className="mv-code-link mono" onClick={() => navigate(`/vehicles/${encodeURIComponent(line.vin)}`)}>
                          {line.vin}
                        </button>
                      </td>
                      <td><strong>{line.vehicle?.model || '—'}</strong></td>
                      <td>{line.vehicle?.color || '—'}</td>
                      <td className="mono">{line.vehicle?.engineNo || '—'}</td>
                      <td>
                        {line.deliveryOrderNo ? (
                          <Link to={`/delivery-orders/${encodeURIComponent(line.deliveryOrderNo)}`} className="mono" style={{ color: 'var(--brand)', textDecoration: 'none', fontWeight: 700 }}>
                            {line.deliveryOrderNo}
                          </Link>
                        ) : (
                          <span className="mono">{line.storageCode || '—'}</span>
                        )}
                      </td>
                      <td><StatusBadge value={line.vehicle?.status || line.status} /></td>
                      <td>{line.remark || '—'}</td>
                      <td>
                        <button type="button" className="btn outline xs" onClick={() => navigate(`/vehicles/${encodeURIComponent(line.vin)}`)}>
                          Hồ sơ VIN
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Timeline */}
      {activeTab === 'timeline' && (
        <div className="mv-grid-2" style={{ marginBottom: 0 }}>
          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head"><h3 className="mv-card-title">Tiến trình Trạng thái Chứng từ</h3></div>
            <div className="mv-timeline">
              {timelineItems.map((item, idx) => (
                <div key={idx} className={`mv-timeline-item ${item.state}`}>
                  <span className="mv-timeline-dot" />
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <strong>{item.label}</strong>
                    <span className="mono" style={{ fontSize: 11.5, color: '#64748b' }}>{fmtDateTime(item.time)}</span>
                  </div>
                  {item.detail && <div style={{ fontSize: 12.5, color: '#475569', marginTop: 3 }}>{item.detail}</div>}
                </div>
              ))}
            </div>
          </div>

          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head"><h3 className="mv-card-title">Nhật ký Sự kiện VIN liên quan ({vinEvents.length})</h3></div>
            {vinEvents.length === 0 ? (
              <div style={{ color: '#64748b', fontSize: 13 }}>Chưa có sự kiện lịch sử bổ sung.</div>
            ) : (
              <div className="mv-timeline">
                {vinEvents.map((ev: any, idx: number) => (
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
    </div>
  );
}

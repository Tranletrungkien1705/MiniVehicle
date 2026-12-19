import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Car,
  CheckCircle2,
  Code2,
  CreditCard,
  FileText,
  PackageCheck,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  XCircle
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/UiPrimitives';

type DoTab = 'info' | 'vins' | 'invoice';

export function DeliveryOrderDetailPage() {
  const { doNo: rawDoNo } = useParams();
  const isNew = !rawDoNo || rawDoNo === 'new';
  const doNo = decodeURIComponent(rawDoNo || '').trim();
  const navigate = useNavigate();
  const { notify } = useAuth();

  const [activeTab, setActiveTab] = useState<DoTab>('info');
  const [loading, setLoading] = useState(true);

  // Shared master/reference data
  const [dealers, setDealers] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);

  // Create mode state (/delivery-orders/new)
  const [availableVehicles, setAvailableVehicles] = useState<any[]>([]);
  const [stopSaleMap, setStopSaleMap] = useState<Record<string, any>>({});
  const [selectedVins, setSelectedVins] = useState<string[]>([]);
  const [vinSearch, setVinSearch] = useState('');
  const [storageFilter, setStorageFilter] = useState('');
  const [dealerCode, setDealerCode] = useState('VN001');
  const [orderType, setOrderType] = useState<'Wholesale' | 'Retail'>('Wholesale');
  const [creditOverride, setCreditOverride] = useState(false);
  const [creditOverrideReason, setCreditOverrideReason] = useState('');
  const [creating, setCreating] = useState(false);

  // Detail mode state (/delivery-orders/:doNo)
  const [order, setOrder] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [selectedXml, setSelectedXml] = useState<any>(null);
  const [inlineAction, setInlineAction] = useState<'none' | 'override' | 'cancel' | 'deliver'>('none');
  const [actionNote, setActionNote] = useState('');
  const [deliverForm, setDeliverForm] = useState({ ownerName: '', ownerPhone: '', plateNo: '' });
  const [busyAction, setBusyAction] = useState(false);

  const loadCreateData = useCallback(async () => {
    setLoading(true);
    try {
      const [vRes, dRes, stopRes, resvRes] = await Promise.all([
        apiFetch('/api/vehicles'),
        apiFetch('/api/v1/masters/dealers?pageSize=50').catch(() => ({ items: [] })),
        apiFetch('/api/v1/recalls/stop-sale-vins').catch(() => ({ items: [] })),
        apiFetch('/api/v1/reservations').catch(() => ({ items: [] }))
      ]);
      const allV = (vRes.items || []).filter((v: any) => v.status === 'InStock' || v.status === 'Allocated');
      setAvailableVehicles(allV);
      const dList = dRes.items || [];
      setDealers(dList);
      if (dList.length > 0) {
        setDealerCode((prev) => (dList.some((d: any) => d.dealerCode === prev) ? prev : dList[0].dealerCode));
      }
      const sMap: Record<string, any> = {};
      for (const s of stopRes.items || []) sMap[String(s.vin || '').toUpperCase()] = s;
      setStopSaleMap(sMap);
      setReservations((resvRes.items || []).filter((r: any) => r.status === 'Active'));
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  const loadDetailData = useCallback(async () => {
    if (isNew || !doNo) return;
    setLoading(true);
    try {
      const [oRes, dRes, resvRes, invRes] = await Promise.all([
        apiFetch(`/api/delivery-orders/${encodeURIComponent(doNo)}`),
        apiFetch('/api/v1/masters/dealers?pageSize=50').catch(() => ({ items: [] })),
        apiFetch('/api/v1/reservations').catch(() => ({ items: [] })),
        apiFetch('/api/v1/invoices/tt78').catch(() => ({ items: [] }))
      ]);
      setOrder(oRes);
      setDealers(dRes.items || []);
      const doVins = new Set((oRes.vins || []).map((v: string) => v.toUpperCase()));
      setReservations((resvRes.items || []).filter((r: any) => doVins.has(String(r.vin || '').toUpperCase())));
      const matchedInvs = (invRes.items || []).filter((i: any) => i.refNo === oRes.doNo);
      setInvoices(matchedInvs);
      setSelectedXml(matchedInvs.length > 0 ? matchedInvs[0] : null);
    } catch (e: any) {
      notify(false, e.message || `Không tìm thấy lệnh giao xe ${doNo}`);
    } finally {
      setLoading(false);
    }
  }, [isNew, doNo, notify]);

  useEffect(() => {
    if (isNew) void loadCreateData();
    else void loadDetailData();
  }, [isNew, loadCreateData, loadDetailData]);

  // Derived values for Create Mode
  const activeDealer = useMemo(() => {
    const code = isNew ? dealerCode : order?.dealerCode;
    return dealers.find((d) => d.dealerCode === code) || null;
  }, [dealers, dealerCode, order?.dealerCode, isNew]);

  const resvByVin = useMemo(() => {
    const map: Record<string, any> = {};
    for (const r of reservations) {
      if (r.status === 'Active') map[String(r.vin || '').toUpperCase()] = r;
    }
    return map;
  }, [reservations]);

  const storageOptions = useMemo(() => {
    const set = new Set<string>();
    for (const v of availableVehicles) if (v.storageCode) set.add(v.storageCode);
    return Array.from(set).sort();
  }, [availableVehicles]);

  const filteredPickerVehicles = useMemo(() => {
    const kw = vinSearch.trim().toLowerCase();
    return availableVehicles.filter((v) => {
      if (storageFilter && v.storageCode !== storageFilter) return false;
      if (!kw) return true;
      return `${v.vin} ${v.model} ${v.specCode || ''} ${v.color || ''} ${v.storageCode || ''}`.toLowerCase().includes(kw);
    });
  }, [availableVehicles, vinSearch, storageFilter]);

  const isVinSelectable = useCallback((v: any) => {
    const ss = stopSaleMap[String(v.vin || '').toUpperCase()];
    if (ss?.isLocked) return { ok: false, reason: ss.lockReason || 'Stop-Sale Locked' };
    if (String(v.pdiStatus || '').toLowerCase() === 'failed') return { ok: false, reason: 'Chưa đạt PDI (Failed)' };
    const rv = resvByVin[String(v.vin || '').toUpperCase()];
    if (rv && rv.dealerCode !== dealerCode) return { ok: false, reason: `Đang giữ chỗ cho ${rv.dealerCode}` };
    return { ok: true, reason: rv ? `Giữ chỗ VIP (${rv.customerName})` : '' };
  }, [stopSaleMap, resvByVin, dealerCode]);

  useEffect(() => {
    if (!isNew) return;
    const byVin = new Map(availableVehicles.map((v) => [v.vin, v]));
    setSelectedVins((prev) => {
      const next = prev.filter((vin) => {
        const v = byVin.get(vin);
        return v ? isVinSelectable(v).ok : false;
      });
      return next.length === prev.length ? prev : next;
    });
  }, [isNew, dealerCode, availableVehicles, isVinSelectable]);

  const selectedVehiclesList = useMemo(
    () => availableVehicles.filter((v) => selectedVins.includes(v.vin)),
    [availableVehicles, selectedVins]
  );

  const selectedTotalVnd = useMemo(
    () => selectedVehiclesList.reduce((sum, v) => sum + Number(v.wholesalePrice || v.msrpPrice || 0), 0),
    [selectedVehiclesList]
  );

  const toggleVin = (vin: string) => {
    setSelectedVins((prev) => (prev.includes(vin) ? prev.filter((x) => x !== vin) : [...prev, vin]));
  };

  const selectAllEligible = () => {
    const next = filteredPickerVehicles.filter((v) => isVinSelectable(v).ok).map((v) => v.vin);
    setSelectedVins(Array.from(new Set([...selectedVins, ...next])));
  };

  const creditLimit = Number(activeDealer?.creditLimitVnd || 0);
  const currentAr = Number(activeDealer?.currentArVnd || 0);
  const projectedAr = currentAr + (isNew ? selectedTotalVnd : 0);
  const isOverCredit = creditLimit > 0 && projectedAr > creditLimit;
  const isDealerBlocked = Boolean(activeDealer?.isDeliveryBlocked);
  const creditUtilPct = creditLimit > 0 ? Math.min(100, Math.round((projectedAr / creditLimit) * 100)) : 0;

  const handleCreateDo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedVins.length === 0) return notify(false, 'Vui lòng tick chọn ít nhất 1 xe VIN khả dụng trong bảng.');
    if ((isOverCredit || isDealerBlocked) && !creditOverride) {
      return notify(false, 'Đại lý vượt hạn mức công nợ hoặc đang khóa giao xe — cần bật Credit Override và nêu lý do.');
    }
    setCreating(true);
    try {
      const res = await apiFetch('/api/delivery-orders', {
        method: 'POST',
        body: {
          dealerCode,
          orderType,
          creditOverride,
          creditOverrideReason: creditOverride ? creditOverrideReason.trim() || 'CFO duyệt ngoại lệ hạn mức' : null,
          vins: selectedVins
        }
      });
      notify(true, `Đã lập Lệnh giao xe ${res.doNo} (${res.count} xe) cho ${dealerCode}`);
      navigate(`/delivery-orders/${encodeURIComponent(res.doNo)}`);
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setCreating(false);
    }
  };

  const runDoAction = async (action: 'approve' | 'cancel' | 'credit-override', note?: string) => {
    setBusyAction(true);
    try {
      await apiFetch(`/api/v1/delivery-orders/${encodeURIComponent(doNo)}/${action}`, {
        method: 'POST',
        body: note ? { note } : {}
      });
      notify(true, `Đã thực hiện ${action} cho lệnh DO ${doNo}`);
      setInlineAction('none');
      setActionNote('');
      await loadDetailData();
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeliverDo = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      await apiFetch(`/api/delivery-orders/${encodeURIComponent(doNo)}/deliver`, {
        method: 'POST',
        body: deliverForm
      });
      notify(true, `Đã chốt bàn giao DO ${doNo} và kích hoạt bảo hành!`);
      setInlineAction('none');
      setDeliverForm({ ownerName: '', ownerPhone: '', plateNo: '' });
      await loadDetailData();
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleGenerateInvoice = async () => {
    try {
      const res = await apiFetch('/api/v1/invoices/tt78/generate', {
        method: 'POST',
        body: { refType: 'DeliveryOrder', refNo: doNo }
      });
      setSelectedXml(res);
      setActiveTab('invoice');
      notify(true, `Đã lập hóa đơn điện tử TT78 ${res.invoiceNo}`);
      await loadDetailData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleSendHilo = async (invoiceNo: string) => {
    try {
      const res = await apiFetch(`/api/v1/invoices/tt78/${encodeURIComponent(invoiceNo)}/submit-hilo`, { method: 'POST', body: {} });
      setSelectedXml(res);
      notify(true, `Đã phát hành hóa đơn ${invoiceNo} qua CQT Hilo (${res.cqtCode})`);
      await loadDetailData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  // ===== CREATE MODE (/delivery-orders/new) — INTERACTIVE CHECKBOX VIN PICKER =====
  if (isNew) {
    return (
      <div>
        <div className="mv-detail-bar">
          <div className="mv-detail-crumb">
            <button type="button" className="btn outline xs" onClick={() => navigate('/delivery-orders')}>
              <ArrowLeft size={13} /> Quay lại
            </button>
            <Link to="/delivery-orders" style={{ color: 'var(--brand)', fontWeight: 600, textDecoration: 'none' }}>Lệnh giao xe (DO)</Link>
            <span>/</span>
            <strong>Lập Lệnh giao xe mới (VIN Picker &amp; Credit Gate)</strong>
          </div>
          <button type="button" className="btn outline xs" onClick={() => void loadCreateData()}>
            <RefreshCw size={12} /> Tải lại tồn kho VIN
          </button>
        </div>

        <form onSubmit={handleCreateDo}>
          {/* Top config + Live Dealer Credit Gate */}
          <div className="mv-grid-2">
            <div className="mv-card" style={{ marginBottom: 0 }}>
              <div className="mv-card-head"><h3 className="mv-card-title"><PackageCheck size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />1. Thông tin Đại lý &amp; Loại lệnh giao</h3></div>
              <div className="mv-form-grid">
                <div className="mv-field" style={{ gridColumn: '1 / -1' }}>
                  <label>Đại lý nhận xe *</label>
                  <select className="mv-select" value={dealerCode} onChange={(e) => setDealerCode(e.target.value)}>
                    {dealers.length > 0 ? dealers.map((d) => (
                      <option key={d.dealerCode} value={d.dealerCode}>
                        {d.dealerCode} — {d.dealerName} ({d.dealerTier} · {d.region})
                      </option>
                    )) : <option value={dealerCode || 'VN001'}>{dealerCode || 'VN001'}</option>}
                  </select>
                </div>
                <div className="mv-field" style={{ gridColumn: '1 / -1' }}>
                  <label>Loại lệnh giao (Order Type)</label>
                  <select className="mv-select" value={orderType} onChange={(e) => setOrderType(e.target.value as 'Wholesale' | 'Retail')}>
                    <option value="Wholesale">Wholesale (Xuất sỉ về Bãi Đại lý)</option>
                    <option value="Retail">Retail (Giao thẳng Khách hàng cuối)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="mv-card" style={{ marginBottom: 0, borderColor: isOverCredit || isDealerBlocked ? 'var(--err)' : 'var(--border)' }}>
              <div className="mv-card-head">
                <h3 className="mv-card-title"><CreditCard size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />2. Kiểm tra Hạn mức Công nợ (Dealer Credit Gate)</h3>
                {isDealerBlocked ? <span className="badge err">ĐANG KHÓA GIAO</span> : isOverCredit ? <span className="badge err">VƯỢT HẠN MỨC</span> : <span className="badge ok">ĐỦ HẠN MỨC</span>}
              </div>

              {activeDealer ? (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: '#475569' }}>
                    <span>Công nợ hiện tại: <strong className="tnum">{currentAr.toLocaleString('vi-VN')} đ</strong></span>
                    <span>Hạn mức: <strong className="tnum">{creditLimit.toLocaleString('vi-VN')} đ</strong></span>
                  </div>
                  <div className="mv-credit-bar">
                    <div
                      className="mv-credit-bar-fill"
                      style={{ width: `${creditUtilPct}%`, background: isOverCredit || isDealerBlocked ? 'var(--err)' : creditUtilPct > 85 ? 'var(--warn)' : 'var(--ok)' }}
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                    <span>Giá trị DO đang chọn ({selectedVins.length} xe): <strong className="tnum" style={{ color: 'var(--brand)' }}>+{selectedTotalVnd.toLocaleString('vi-VN')} đ</strong></span>
                    <span>Còn lại: <strong className="tnum" style={{ color: isOverCredit ? 'var(--err)' : 'var(--ok)' }}>{(creditLimit - projectedAr).toLocaleString('vi-VN')} đ</strong></span>
                  </div>

                  <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #f1f5f9' }}>
                    <label style={{ fontSize: 12.8, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input type="checkbox" checked={creditOverride} onChange={(e) => setCreditOverride(e.target.checked)} />
                      Duyệt ngoại lệ công nợ (CFO Credit Override)
                    </label>
                    {creditOverride && (
                      <input
                        className="mv-input"
                        style={{ width: '100%', marginTop: 6 }}
                        required
                        placeholder="Nhập lý do duyệt ngoại lệ (VD: Đã nhận thư bảo lãnh ngân hàng VCB)..."
                        value={creditOverrideReason}
                        onChange={(e) => setCreditOverrideReason(e.target.value)}
                      />
                    )}
                  </div>
                </div>
              ) : (
                <div style={{ color: '#64748b' }}>Đang tải thông tin công nợ đại lý...</div>
              )}
            </div>
          </div>

          {/* Interactive Checkbox VIN Picker Table */}
          <div className="mv-card">
            <div className="mv-card-head">
              <div>
                <h3 className="mv-card-title"><Car size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />3. Chọn danh sách xe VIN khả dụng ({selectedVins.length} đã chọn / {availableVehicles.length} xe trong kho)</h3>
                <div style={{ fontSize: 12.2, color: '#64748b' }}>Tự động khóa tick với xe vướng Stop-Sale Recall, lỗi PDI (Failed) hoặc đang giữ chỗ cho đại lý khác.</div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="btn outline xs" onClick={selectAllEligible}>Chọn tất cả khả dụng</button>
                <button type="button" className="btn outline xs" onClick={() => setSelectedVins([])}>Bỏ chọn ({selectedVins.length})</button>
              </div>
            </div>

            <div className="mv-toolbar">
              <div className="mv-filters">
                <div style={{ position: 'relative' }}>
                  <Search size={14} style={{ position: 'absolute', left: 9, top: 10, color: '#64748b' }} />
                  <input
                    className="mv-input"
                    style={{ paddingLeft: 28, minWidth: 240 }}
                    placeholder="Lọc theo VIN, Dòng xe, Màu sắc..."
                    value={vinSearch}
                    onChange={(e) => setVinSearch(e.target.value)}
                  />
                </div>
                <select className="mv-select" value={storageFilter} onChange={(e) => setStorageFilter(e.target.value)}>
                  <option value="">Tất cả kho bãi</option>
                  {storageOptions.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ fontSize: 13 }}>
                  Tổng giá trị: <strong className="tnum" style={{ color: 'var(--brand)', fontSize: 15 }}>{selectedTotalVnd.toLocaleString('vi-VN')} đ</strong>
                </div>
                <button type="submit" className="btn" disabled={creating || selectedVins.length === 0}>
                  <PackageCheck size={14} /> {creating ? 'Đang lập DO...' : `Phát hành Lệnh DO (${selectedVins.length} xe)`}
                </button>
              </div>
            </div>

            <div className="mv-table-wrap" style={{ maxHeight: 440 }}>
              <table className="mv-table" data-no-row-detail="true">
                <thead>
                  <tr>
                    <th style={{ width: 42, textAlign: 'center' }}>Chọn</th>
                    <th>Số khung VIN</th>
                    <th>Dòng xe / Phiên bản</th>
                    <th>Màu / Năm</th>
                    <th>Kho bãi</th>
                    <th>PDI</th>
                    <th>Cảnh báo / Giữ chỗ</th>
                    <th style={{ textAlign: 'right' }}>Giá sỉ (VND)</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={8} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>Đang tải danh sách xe khả dụng...</td></tr>
                  ) : filteredPickerVehicles.length === 0 ? (
                    <tr><td colSpan={8} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>Không có xe khả dụng phù hợp bộ lọc.</td></tr>
                  ) : filteredPickerVehicles.map((v) => {
                    const check = isVinSelectable(v);
                    const checked = selectedVins.includes(v.vin);
                    return (
                      <tr
                        key={v.vin}
                        className={!check.ok ? 'mv-vin-row-blocked' : checked ? 'mv-vin-row-selected mv-row-clickable' : 'mv-row-clickable'}
                        onClick={() => { if (check.ok) toggleVin(v.vin); }}
                      >
                        <td style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            disabled={!check.ok}
                            checked={checked}
                            onChange={() => toggleVin(v.vin)}
                            title={check.ok ? `Chọn ${v.vin}` : check.reason}
                          />
                        </td>
                        <td className="mono"><strong>{v.vin}</strong></td>
                        <td><strong>{v.model}</strong><div style={{ fontSize: 11, color: '#64748b' }}>{v.specCode || 'STD'} · {v.fuelType || 'ICE'}</div></td>
                        <td>{v.color || '—'} · {v.modelYear || '—'}</td>
                        <td className="mono">{v.storageCode || '—'}</td>
                        <td><StatusBadge value={v.pdiStatus} /></td>
                        <td>
                          {!check.ok ? (
                            <span className="badge err"><ShieldAlert size={11} style={{ marginRight: 3 }} />{check.reason}</span>
                          ) : check.reason ? (
                            <span className="badge warn">{check.reason}</span>
                          ) : (
                            <span className="badge ok">Sẵn sàng xuất</span>
                          )}
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} className="tnum"><strong>{Number(v.wholesalePrice || v.msrpPrice || 0).toLocaleString('vi-VN')} đ</strong></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </form>
      </div>
    );
  }

  // ===== DETAIL MODE (/delivery-orders/:doNo) =====
  if (loading && !order) {
    return (
      <div className="mv-card" style={{ padding: 32, textAlign: 'center', color: '#64748b' }}>
        Đang tải Lệnh giao xe <strong className="mono">{doNo}</strong>...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mv-card" style={{ padding: 28 }}>
        <button type="button" className="btn outline xs" onClick={() => navigate('/delivery-orders')} style={{ marginBottom: 12 }}>
          <ArrowLeft size={13} /> Quay lại danh sách DO
        </button>
        <h3 style={{ margin: 0 }}>Không tìm thấy Lệnh giao xe {doNo}</h3>
      </div>
    );
  }

  const doVehicles = order.vehicles || [];

  return (
    <div>
      <div className="mv-detail-bar">
        <div className="mv-detail-crumb">
          <button type="button" className="btn outline xs" onClick={() => navigate('/delivery-orders')}>
            <ArrowLeft size={13} /> Quay lại
          </button>
          <Link to="/delivery-orders" style={{ color: 'var(--brand)', fontWeight: 600, textDecoration: 'none' }}>Lệnh giao xe (DO)</Link>
          <span>/</span>
          <strong className="mono" style={{ color: 'var(--text)' }}>{order.doNo}</strong>
        </div>
        <button type="button" className="btn outline xs" onClick={() => void loadDetailData()}>
          <RefreshCw size={12} /> Làm mới
        </button>
      </div>

      {/* Hero Header + Actions */}
      <div className="mv-detail-hero">
        <div className="mv-detail-hero-top">
          <div style={{ minWidth: 0, flex: '1 1 320px' }}>
            <h1 className="mv-detail-title">
              <span className="mono">{order.doNo}</span>
              <StatusBadge value={order.status} />
              <span className="badge info">{order.orderType || 'Wholesale'}</span>
              {order.creditOverrideApproved && <span className="badge warn">CFO Credit Override</span>}
            </h1>
            <div className="mv-detail-sub">
              <span>Đại lý: <strong>{order.dealerCode}</strong>{activeDealer ? ` — ${activeDealer.dealerName}` : ''}</span>
              <span>·</span>
              <span>Số lượng: <strong>{doVehicles.length} xe</strong></span>
              <span>·</span>
              <span>Giá trị DO: <strong className="tnum" style={{ color: 'var(--brand)' }}>{Number(order.totalValueVnd || 0).toLocaleString('vi-VN')} đ</strong></span>
            </div>
          </div>

          <div className="mv-detail-actions">
            {order.status === 'Open' && (
              <button type="button" className="btn" disabled={busyAction} onClick={() => void runDoAction('approve')}>
                <CheckCircle2 size={14} /> Duyệt xuất kho DO
              </button>
            )}
            {(order.status === 'Open' || order.status === 'Approved') && (
              <>
                <button type="button" className="btn ok" onClick={() => { setActiveTab('invoice'); setInlineAction('deliver'); }}>
                  <PackageCheck size={14} /> Chốt Bàn giao
                </button>
                <button type="button" className="btn warn" onClick={() => { setActiveTab('info'); setInlineAction('override'); }}>
                  <CreditCard size={14} /> Credit Override
                </button>
                <button type="button" className="btn danger" onClick={() => { setActiveTab('info'); setInlineAction('cancel'); }}>
                  <XCircle size={14} /> Hủy DO
                </button>
              </>
            )}
            {order.status !== 'Cancelled' && (
              <button type="button" className="btn outline" onClick={() => void handleGenerateInvoice()}>
                <Code2 size={14} /> Xuất HĐ TT78 XML
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3 Structured Tabs */}
      <div className="mv-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={activeTab === 'info'} className={`mv-tab ${activeTab === 'info' ? 'active' : ''}`} onClick={() => setActiveTab('info')}>
          <CreditCard size={14} /> 1. Thông tin DO &amp; Credit Gate
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'vins'} className={`mv-tab ${activeTab === 'vins' ? 'active' : ''}`} onClick={() => setActiveTab('vins')}>
          <Car size={14} /> 2. Danh sách VIN &amp; Giữ chỗ ({doVehicles.length})
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'invoice'} className={`mv-tab ${activeTab === 'invoice' ? 'active' : ''}`} onClick={() => setActiveTab('invoice')}>
          <FileText size={14} /> 3. Hóa đơn TT78 &amp; Bàn giao ({invoices.length})
        </button>
      </div>

      {/* TAB 1: Thông tin DO & Credit Gate */}
      {activeTab === 'info' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head"><h3 className="mv-card-title">Hồ sơ Lệnh giao xe &amp; Trạng thái Hạn mức Đại lý</h3></div>
            <div className="mv-kv-grid">
              <div className="mv-kv-item"><div className="mv-kv-label">Số Lệnh giao (DO)</div><div className="mv-kv-val mono">{order.doNo}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Loại lệnh</div><div className="mv-kv-val">{order.orderType || 'Wholesale'}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Đại lý nhận xe</div><div className="mv-kv-val">{order.dealerCode} {activeDealer ? `— ${activeDealer.dealerName}` : ''}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Tổng giá trị DO</div><div className="mv-kv-val tnum" style={{ color: 'var(--brand)' }}>{Number(order.totalValueVnd || 0).toLocaleString('vi-VN')} đ</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Ngày lập lệnh</div><div className="mv-kv-val mono">{order.createdAt ? new Date(order.createdAt).toLocaleString('vi-VN') : '—'}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Ngày chốt bàn giao</div><div className="mv-kv-val mono">{order.deliveredAt ? new Date(order.deliveredAt).toLocaleString('vi-VN') : 'Chưa bàn giao'}</div></div>
              <div className="mv-kv-item"><div className="mv-kv-label">Credit Override</div><div className="mv-kv-val">{order.creditOverrideApproved ? `Đã duyệt — ${order.creditOverrideReason || 'CFO Override'}` : 'Không áp dụng'}</div></div>
              <div className="mv-kv-item">
                <div className="mv-kv-label">Công nợ / Hạn mức ĐL</div>
                <div className="mv-kv-val tnum">{activeDealer ? `${Number(activeDealer.currentArVnd).toLocaleString('vi-VN')} / ${Number(activeDealer.creditLimitVnd).toLocaleString('vi-VN')} đ` : '—'}</div>
              </div>
            </div>

            {inlineAction === 'override' && (
              <form
                className="mv-inline-panel warn"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runDoAction('credit-override', actionNote.trim() || 'Giám đốc Tài chính duyệt ngoại lệ công nợ');
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 8 }}>Duyệt Ngoại lệ Tín dụng (CFO Credit Override)</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input className="mv-input" style={{ flex: '1 1 300px' }} required value={actionNote} onChange={(e) => setActionNote(e.target.value)} placeholder="Lý do phê duyệt (VD: Đã có bảo lãnh ngân hàng)..." />
                  <button type="submit" className="btn warn" disabled={busyAction}>Xác nhận Override</button>
                  <button type="button" className="btn outline" onClick={() => setInlineAction('none')}>Hủy</button>
                </div>
              </form>
            )}

            {inlineAction === 'cancel' && (
              <form
                className="mv-inline-panel danger"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runDoAction('cancel', actionNote.trim() || 'Điều chỉnh phân bổ xe');
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 8 }}>
                  <AlertTriangle size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  Hủy Lệnh giao xe {order.doNo} (Giải phóng toàn bộ VIN về kho YardIn)
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input className="mv-input" style={{ flex: '1 1 300px' }} required value={actionNote} onChange={(e) => setActionNote(e.target.value)} placeholder="Nhập lý do hủy lệnh DO..." />
                  <button type="submit" className="btn danger" disabled={busyAction}>Xác nhận Hủy DO</button>
                  <button type="button" className="btn outline" onClick={() => setInlineAction('none')}>Đóng</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Danh sách VIN & Giữ chỗ */}
      {activeTab === 'vins' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head"><h3 className="mv-card-title">Danh sách xe VIN thuộc Lệnh giao {order.doNo} ({doVehicles.length} xe)</h3></div>
            <div className="mv-table-wrap">
              <table className="mv-table" data-no-row-detail="true">
                <thead>
                  <tr>
                    <th>Số khung VIN</th>
                    <th>Dòng xe</th>
                    <th>Màu sắc</th>
                    <th>PDI</th>
                    <th>Trạng thái</th>
                    <th>Chủ xe / Biển số</th>
                    <th style={{ textAlign: 'right' }}>Giá sỉ (VND)</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {doVehicles.map((v: any) => (
                    <tr key={v.vin} className="mv-row-clickable" onDoubleClick={() => navigate(`/vehicles/${encodeURIComponent(v.vin)}`)}>
                      <td>
                        <button type="button" className="mv-code-link mono" onClick={() => navigate(`/vehicles/${encodeURIComponent(v.vin)}`)}>
                          {v.vin}
                        </button>
                      </td>
                      <td><strong>{v.model}</strong></td>
                      <td>{v.color || '—'}</td>
                      <td><StatusBadge value={v.pdiStatus} /></td>
                      <td><StatusBadge value={v.status} /></td>
                      <td>{v.ownerName || '—'} {v.plateNo && <span className="mono" style={{ color: 'var(--teal)' }}>({v.plateNo})</span>}</td>
                      <td style={{ textAlign: 'right' }} className="tnum"><strong>{Number(v.wholesalePrice || 0).toLocaleString('vi-VN')} đ</strong></td>
                      <td><button type="button" className="btn outline xs" onClick={() => navigate(`/vehicles/${encodeURIComponent(v.vin)}`)}>Hồ sơ VIN</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head"><h3 className="mv-card-title">Phiếu Giữ chỗ VIP (Reservations) chuyển đổi / liên quan ({reservations.length})</h3></div>
            <div className="mv-table-wrap">
              <table className="mv-table" data-no-row-detail="true">
                <thead><tr><th>Mã giữ chỗ</th><th>VIN</th><th>Khách hàng</th><th style={{ textAlign: 'right' }}>Tiền cọc</th><th>Trạng thái</th><th>Ghi chú</th></tr></thead>
                <tbody>
                  {reservations.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', color: '#64748b', padding: 16 }}>Không có phiếu giữ chỗ VIP nào gắn với các VIN trong DO này.</td></tr>
                  ) : reservations.map((r: any) => (
                    <tr key={r.reservationNo}>
                      <td className="mono"><strong>{r.reservationNo}</strong></td>
                      <td className="mono">{r.vin}</td>
                      <td>{r.customerName} ({r.customerPhone || '—'})</td>
                      <td style={{ textAlign: 'right' }} className="tnum">{Number(r.depositVnd || 0).toLocaleString('vi-VN')} đ</td>
                      <td><StatusBadge value={r.status} /></td>
                      <td>{r.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Hóa đơn TT78 & Bàn giao */}
      {activeTab === 'invoice' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {(order.status === 'Open' || order.status === 'Approved') && (
            <form onSubmit={handleDeliverDo} className="mv-card" style={{ marginBottom: 0, borderColor: 'var(--ok)' }}>
              <div className="mv-card-head">
                <h3 className="mv-card-title"><PackageCheck size={15} style={{ verticalAlign: 'middle', marginRight: 6, color: 'var(--ok)' }} />Chốt Bàn giao xe &amp; Kích hoạt Bảo hành Chính hãng</h3>
              </div>
              <div className="mv-form-grid">
                <div className="mv-field"><label>Tên chủ sở hữu (nếu giao lẻ 1 xe)</label><input className="mv-input" value={deliverForm.ownerName} onChange={(e) => setDeliverForm({ ...deliverForm, ownerName: e.target.value })} placeholder="Nguyễn Văn A" /></div>
                <div className="mv-field"><label>SĐT chủ xe</label><input className="mv-input" value={deliverForm.ownerPhone} onChange={(e) => setDeliverForm({ ...deliverForm, ownerPhone: e.target.value })} placeholder="0912345678" /></div>
                <div className="mv-field"><label>Biển số đăng ký (nếu đã cấp)</label><input className="mv-input mono" value={deliverForm.plateNo} onChange={(e) => setDeliverForm({ ...deliverForm, plateNo: e.target.value })} placeholder="30K-888.99" /></div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                <button type="submit" className="btn ok" disabled={busyAction}>{busyAction ? 'Đang bàn giao...' : 'Xác nhận Giao xe & Kích hoạt Bảo hành'}</button>
              </div>
            </form>
          )}

          <div className="mv-card" style={{ marginBottom: 0 }}>
            <div className="mv-card-head">
              <h3 className="mv-card-title">Hóa đơn Điện tử TT78 2.1.0 &amp; Cổng Thuế Hilo CQT</h3>
              {order.status !== 'Cancelled' && (
                <button type="button" className="btn xs" onClick={() => void handleGenerateInvoice()}>
                  <Code2 size={12} /> Tạo / Tải lại XML TT78
                </button>
              )}
            </div>

            {selectedXml ? (
              <div className="mv-inline-panel" style={{ marginTop: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  <div>
                    <strong className="mono">{selectedXml.invoiceNo}</strong> · Người mua: <strong>{selectedXml.buyerName}</strong> (MST: <span className="mono">{selectedXml.buyerTaxCode}</span>)
                    <div style={{ fontSize: 12.5, color: '#475569' }}>
                      Tổng thanh toán: <strong className="tnum">{Number(selectedXml.totalAmountVnd || 0).toLocaleString('vi-VN')} đ</strong> — <em>{selectedXml.amountInWordsVi}</em>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <StatusBadge value={selectedXml.hiloStatus} />
                    {selectedXml.cqtCode && <span className="mono" style={{ fontSize: 11.5 }}>{selectedXml.cqtCode}</span>}
                    {selectedXml.hiloStatus !== 'AcceptedCqt' && (
                      <button type="button" className="btn teal xs" onClick={() => void handleSendHilo(selectedXml.invoiceNo)}>
                        <Send size={12} /> Đẩy CQT Hilo
                      </button>
                    )}
                  </div>
                </div>
                <pre style={{ background: '#0f172a', color: '#e2e8f0', padding: 12, borderRadius: 8, overflowX: 'auto', fontSize: 11.5, margin: 0 }}>{selectedXml.xmlPayload}</pre>
              </div>
            ) : (
              <div style={{ padding: 18, borderRadius: 10, border: '1px dashed var(--border-strong)', textAlign: 'center', color: '#64748b' }}>
                Chưa phát hành hóa đơn TT78 cho Lệnh giao xe <strong className="mono">{order.doNo}</strong>. Bấm <strong>Tạo / Tải lại XML TT78</strong> ở trên để khởi tạo.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

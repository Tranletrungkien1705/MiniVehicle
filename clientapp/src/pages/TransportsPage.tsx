import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { Modal, StatusBadge } from '../components/UiPrimitives';

export function TransportsPage() {
  const { notify } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<any[]>([]);
  const [transporters, setTransporters] = useState<any[]>([]);
  const [dealers, setDealers] = useState<any[]>([]);
  const [storages, setStorages] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    dealerCode: 'VN001',
    transporterCode: 'TRACO-MB',
    truckPlateNo: '29C-778.12',
    driverName: 'Phạm Minh Tuấn',
    driverPhone: '0904556677',
    fromStorage: 'KHO-NB01',
    toStorage: 'DL-VN001',
    vinsText: '',
    remark: ''
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [trRes, tpRes, dRes, sRes] = await Promise.all([
        apiFetch('/api/transport-requests'),
        apiFetch('/api/v1/masters/transporters?pageSize=50').catch(() => ({ items: [] })),
        apiFetch('/api/v1/masters/dealers?pageSize=50').catch(() => ({ items: [] })),
        apiFetch('/api/v1/masters/storages?pageSize=50').catch(() => ({ items: [] }))
      ]);
      setRows(trRes.items || []);
      setTransporters(tpRes.items || []);
      setDealers(dRes.items || []);
      setStorages(sRes.items || []);
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleTransporterSelect = (code: string) => {
    const found = transporters.find((t) => t.transporterCode === code);
    setForm((prev) => ({
      ...prev,
      transporterCode: code,
      truckPlateNo: found?.truckPlateNo || prev.truckPlateNo,
      driverName: found?.driverName || prev.driverName,
      driverPhone: found?.driverPhone || prev.driverPhone
    }));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const vins = form.vinsText.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
    if (vins.length === 0) return notify(false, 'Cần nhập ít nhất 1 VIN.');
    try {
      await apiFetch('/api/transport-requests', { method: 'POST', body: { ...form, vins } });
      notify(true, 'Đã tạo kế hoạch vận chuyển xe lồng.');
      setOpen(false);
      setForm((p) => ({ ...p, vinsText: '', remark: '' }));
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const act = async (no: string, action: string) => {
    try {
      await apiFetch(`/api/transport-requests/${encodeURIComponent(no)}/${action}`, {
        method: 'POST',
        body: { note: `Thực hiện ${action}` }
      });
      notify(true, `Đã cập nhật lệnh vận chuyển ${no} (${action})`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const settleFreight = async (no: string) => {
    try {
      const res = await apiFetch(`/api/transport-requests/${encodeURIComponent(no)}/freight-settle`, { method: 'POST', body: {} });
      notify(true, `Đã chốt cước ${no}: ${Number(res.totalPayableVnd || 0).toLocaleString('vi-VN')} đ`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const openTransportDetail = (transportReqNo: string) => {
    navigate(`/transports/${encodeURIComponent(transportReqNo)}`);
  };

  const columns: ColumnDef<any>[] = [
    {
      key: 'transportReqNo',
      header: 'Mã lệnh VC',
      render: (r) => (
        <button type="button" className="mv-code-link mono" onClick={() => openTransportDetail(r.transportReqNo)}>
          {r.transportReqNo}
        </button>
      )
    },
    { key: 'dealerCode', header: 'Đại lý' },
    { key: 'transporterCode', header: 'Nhà xe' },
    { key: 'truckPlateNo', header: 'Xe lồng / Tài xế', render: (r) => <div><span className="mono">{r.truckPlateNo || '—'}</span><div style={{ fontSize: 11.5, color: '#64748b' }}>{r.driverName || ''}</div></div>, exportValue: (r) => `${r.truckPlateNo || ''} ${r.driverName || ''}` },
    { key: 'fromStorage', header: 'Tuyến Kho', render: (r) => `${r.fromStorage || '—'} → ${r.toStorage || '—'}` },
    { key: 'vinCount', header: 'Số xe', align: 'right', render: (r) => <strong className="tnum">{r.vinCount ?? 0} xe</strong> },
    {
      key: 'freightFeeVnd',
      header: 'Cước / Đối soát',
      align: 'right',
      render: (r) => (
        <div>
          <span className="tnum">{Number((r.freightFeeVnd || 0) + (r.tollFeeVnd || 0)).toLocaleString('vi-VN')} đ</span>
          <div><StatusBadge value={r.freightSettlementStatus || 'Unsettled'} /></div>
        </div>
      ),
      exportValue: (r) => `${Number((r.freightFeeVnd || 0) + (r.tollFeeVnd || 0)).toLocaleString('vi-VN')} (${r.freightSettlementStatus || 'Unsettled'})`
    },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: '_actions',
      header: 'Thao tác',
      render: (r) => (
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          <button type="button" className="btn xs" onClick={() => openTransportDetail(r.transportReqNo)}>
            <Eye size={12} /> Chi tiết
          </button>
          {r.status === 'Pending' && (
            <>
              <button type="button" className="btn outline xs" onClick={() => void act(r.transportReqNo, 'approve')}>Duyệt</button>
              <button type="button" className="btn danger xs" onClick={() => void act(r.transportReqNo, 'reject')}>Từ chối</button>
            </>
          )}
          {r.status === 'Approved' && (
            <>
              <button type="button" className="btn warn xs" onClick={() => void act(r.transportReqNo, 'dispatch')}>Xuất bến</button>
              <button type="button" className="btn outline xs" onClick={() => void act(r.transportReqNo, 'cancel')}>Hủy</button>
            </>
          )}
          {r.status === 'InTransit' && (
            <button type="button" className="btn ok xs" onClick={() => void act(r.transportReqNo, 'complete')}>Hạ tải</button>
          )}
          {(r.status === 'Completed' || r.status === 'InTransit') && r.freightSettlementStatus !== 'Settled' && (
            <button type="button" className="btn teal xs" onClick={() => void settleFreight(r.transportReqNo)}>Chốt cước</button>
          )}
        </div>
      )
    }
  ];

  return (
    <div>
      <DataTable
        title="Điều phối Yêu cầu Vận chuyển Xe lồng (Transport Requests)"
        rows={rows}
        columns={columns}
        loading={loading}
        searchPlaceholder="Tìm mã vận chuyển, biển xe lồng, tài xế..."
        onCreate={() => setOpen(true)}
        createLabel="+ Tạo kế hoạch Xe lồng"
        rowKey={(r, i) => String(r.transportReqNo ?? i)}
        onRowClick={(r) => openTransportDetail(r.transportReqNo)}
        onRowDoubleClick={(r) => openTransportDetail(r.transportReqNo)}
        disableFallbackRowDetail
      />

      <Modal open={open} wide title="Tạo Kế hoạch Vận chuyển Xe lồng" onClose={() => setOpen(false)}>
        <form onSubmit={handleCreate} className="mv-form-grid">
          <div className="mv-field">
            <label>Đại lý nhận xe *</label>
            <select className="mv-select" value={form.dealerCode} onChange={(e) => setForm({ ...form, dealerCode: e.target.value })}>
              {dealers.length > 0 ? dealers.map((d) => <option key={d.dealerCode} value={d.dealerCode}>{d.dealerCode} — {d.dealerName}</option>) : <option value="VN001">VN001</option>}
            </select>
          </div>
          <div className="mv-field">
            <label>Đơn vị Vận tải (Nhà xe)</label>
            <select className="mv-select" value={form.transporterCode} onChange={(e) => handleTransporterSelect(e.target.value)}>
              {transporters.length > 0 ? transporters.map((t) => <option key={t.transporterCode} value={t.transporterCode}>{t.transporterCode} — {t.companyName}</option>) : <option value="TRACO-MB">TRACO-MB</option>}
            </select>
          </div>
          <div className="mv-field">
            <label>Biển số xe lồng</label>
            <input className="mv-input mono" value={form.truckPlateNo} onChange={(e) => setForm({ ...form, truckPlateNo: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Lái xe &amp; SĐT</label>
            <input className="mv-input" value={form.driverName} onChange={(e) => setForm({ ...form, driverName: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Kho xuất phát</label>
            <select className="mv-select" value={form.fromStorage} onChange={(e) => setForm({ ...form, fromStorage: e.target.value })}>
              {storages.length > 0 ? storages.map((s) => <option key={s.storageCode} value={s.storageCode}>{s.storageCode}</option>) : <option value="KHO-NB01">KHO-NB01</option>}
            </select>
          </div>
          <div className="mv-field">
            <label>Bãi hạ tải</label>
            <input className="mv-input" value={form.toStorage} onChange={(e) => setForm({ ...form, toStorage: e.target.value })} />
          </div>
          <div className="mv-field" style={{ gridColumn: '1 / -1' }}>
            <label>Danh sách VIN chở trên chuyến *</label>
            <textarea className="mv-textarea mono" rows={2} required value={form.vinsText} onChange={(e) => setForm({ ...form, vinsText: e.target.value })} placeholder="KMHCT41DBRU000001, KMHCT41DBRU000008" />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setOpen(false)}>Hủy</button>
            <button type="submit" className="btn">Tạo lệnh Xe lồng</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

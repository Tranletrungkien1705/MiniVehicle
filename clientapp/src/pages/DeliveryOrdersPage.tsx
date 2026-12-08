import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { Modal, StatusBadge } from '../components/UiPrimitives';

export function DeliveryOrdersPage() {
  const { notify } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [dealers, setDealers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [doForm, setDoForm] = useState({ dealerCode: 'VN001', vinsText: '' });

  const [deliverNo, setDeliverNo] = useState<string | null>(null);
  const [deliverForm, setDeliverForm] = useState({ ownerName: '', ownerPhone: '', plateNo: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [oRes, dRes] = await Promise.all([
        apiFetch('/api/delivery-orders'),
        apiFetch('/api/v1/masters/dealers?pageSize=50').catch(() => ({ items: [] }))
      ]);
      setRows(oRes.items || []);
      setDealers(dRes.items || []);
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const vins = doForm.vinsText
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (vins.length === 0) return notify(false, 'Nhập ít nhất 1 số khung VIN.');
    try {
      await apiFetch('/api/delivery-orders', { method: 'POST', body: { dealerCode: doForm.dealerCode, vins } });
      notify(true, `Đã lập lệnh giao xe cho ${doForm.dealerCode}`);
      setCreateOpen(false);
      setDoForm({ dealerCode: dealers[0]?.dealerCode || 'VN001', vinsText: '' });
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleDeliver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliverNo) return;
    try {
      await apiFetch(`/api/delivery-orders/${encodeURIComponent(deliverNo)}/deliver`, {
        method: 'POST',
        body: deliverForm
      });
      notify(true, `Đã chốt bàn giao DO ${deliverNo} và kích hoạt bảo hành!`);
      setDeliverNo(null);
      setDeliverForm({ ownerName: '', ownerPhone: '', plateNo: '' });
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const columns: ColumnDef<any>[] = [
    { key: 'doNo', header: 'Số Lệnh giao (DO)', render: (r) => <strong className="mono">{r.doNo}</strong> },
    { key: 'dealerCode', header: 'Đại lý nhận' },
    { key: 'count', header: 'Số lượng xe', align: 'right' },
    { key: 'vins', header: 'Danh sách VIN', render: (r) => <span className="mono">{(r.vins || []).join(', ')}</span>, exportValue: (r) => (r.vins || []).join(', ') },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    { key: 'createdAt', header: 'Ngày lập', render: (r) => new Date(r.createdAt).toLocaleDateString('vi-VN'), exportValue: (r) => new Date(r.createdAt).toLocaleDateString('vi-VN') },
    {
      key: '_actions',
      header: 'Thao tác',
      render: (r) =>
        r.status === 'Open' ? (
          <button type="button" className="btn ok xs" onClick={() => setDeliverNo(r.doNo)}>
            Chốt Bàn giao
          </button>
        ) : (
          <span style={{ fontSize: 12, color: '#64748b' }}>
            {r.deliveredAt ? new Date(r.deliveredAt).toLocaleDateString('vi-VN') : 'Đã giao'}
          </span>
        )
    }
  ];

  return (
    <div>
      <DataTable
        title="Quản lý Lệnh giao xe (Delivery Orders)"
        rows={rows}
        columns={columns}
        loading={loading}
        searchPlaceholder="Tìm số DO, VIN, đại lý..."
        onCreate={() => setCreateOpen(true)}
        createLabel="+ Lập lệnh giao xe (DO)"
      />

      <Modal open={createOpen} title="Lập Lệnh giao xe mới (DO)" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="mv-field">
            <label>Đại lý nhận xe *</label>
            <select className="mv-select" value={doForm.dealerCode} onChange={(e) => setDoForm({ ...doForm, dealerCode: e.target.value })}>
              {dealers.length > 0 ? dealers.map((d) => <option key={d.dealerCode} value={d.dealerCode}>{d.dealerCode} — {d.dealerName}</option>) : <option value="VN001">VN001</option>}
            </select>
          </div>
          <div className="mv-field">
            <label>Danh sách VIN (cách nhau bằng dấu phẩy hoặc xuống dòng) *</label>
            <textarea
              className="mv-textarea mono"
              rows={3}
              required
              placeholder="KMHCT41DBRU000001, KMHCT41DBRU000008"
              value={doForm.vinsText}
              onChange={(e) => setDoForm({ ...doForm, vinsText: e.target.value })}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setCreateOpen(false)}>Hủy</button>
            <button type="submit" className="btn">Tạo lệnh DO</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!deliverNo} title={`Bàn giao xe & Kích hoạt Bảo hành — ${deliverNo || ''}`} onClose={() => setDeliverNo(null)}>
        <form onSubmit={handleDeliver} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="mv-field">
            <label>Tên chủ sở hữu (nếu giao lẻ 1 xe)</label>
            <input className="mv-input" value={deliverForm.ownerName} onChange={(e) => setDeliverForm({ ...deliverForm, ownerName: e.target.value })} placeholder="Nguyễn Văn A" />
          </div>
          <div className="mv-field">
            <label>SĐT chủ xe</label>
            <input className="mv-input" value={deliverForm.ownerPhone} onChange={(e) => setDeliverForm({ ...deliverForm, ownerPhone: e.target.value })} placeholder="0912345678" />
          </div>
          <div className="mv-field">
            <label>Biển số đăng ký (nếu có)</label>
            <input className="mv-input mono" value={deliverForm.plateNo} onChange={(e) => setDeliverForm({ ...deliverForm, plateNo: e.target.value })} placeholder="30K-888.99" />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setDeliverNo(null)}>Hủy</button>
            <button type="submit" className="btn ok">Xác nhận Giao xe</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

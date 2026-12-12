import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { Modal, StatusBadge } from '../components/UiPrimitives';

export function TransfersPage() {
  const { notify } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<any[]>([]);
  const [dealers, setDealers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ vin: '', toDealer: 'VN002', note: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, dRes] = await Promise.all([
        apiFetch('/api/transfers'),
        apiFetch('/api/v1/masters/dealers?pageSize=50').catch(() => ({ items: [] }))
      ]);
      setRows(tRes.items || []);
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
    try {
      await apiFetch('/api/transfers', { method: 'POST', body: form });
      notify(true, `Đã lập phiếu điều chuyển VIN ${form.vin.toUpperCase()}`);
      setOpen(false);
      setForm({ vin: '', toDealer: dealers[0]?.dealerCode || 'VN002', note: '' });
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const act = async (code: string, action: string) => {
    try {
      await apiFetch(`/api/transfers/${encodeURIComponent(code)}/${action}`, { method: 'POST' });
      notify(true, `Đã cập nhật phiếu ${code} (${action})`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const openTransferDetail = (code: string) => {
    navigate(`/transfers/${encodeURIComponent(code)}`);
  };

  const columns: ColumnDef<any>[] = [
    {
      key: 'code',
      header: 'Mã phiếu ĐC',
      render: (r) => (
        <button type="button" className="mv-code-link mono" onClick={() => openTransferDetail(r.code)}>
          {r.code}
        </button>
      )
    },
    {
      key: 'vin',
      header: 'Số khung VIN',
      render: (r) => (
        <button type="button" className="mv-code-link mono" onClick={() => navigate(`/vehicles/${encodeURIComponent(r.vin)}`)}>
          {r.vin}
        </button>
      )
    },
    { key: 'fromDealer', header: 'Từ Kho / ĐL' },
    { key: 'toDealer', header: 'Đến Đại lý' },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    { key: 'createdAt', header: 'Ngày tạo', render: (r) => new Date(r.createdAt).toLocaleDateString('vi-VN'), exportValue: (r) => new Date(r.createdAt).toLocaleDateString('vi-VN') },
    {
      key: '_actions',
      header: 'Thao tác',
      render: (r) => (
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          <button type="button" className="btn xs" onClick={() => openTransferDetail(r.code)}>
            <Eye size={12} /> Chi tiết
          </button>
          {r.status === 'Requested' && (
            <>
              <button type="button" className="btn outline xs" onClick={() => void act(r.code, 'approve')}>Duyệt &amp; Xuất</button>
              <button type="button" className="btn danger xs" onClick={() => void act(r.code, 'reject')}>Từ chối</button>
            </>
          )}
          {r.status === 'InTransit' && (
            <button type="button" className="btn ok xs" onClick={() => void act(r.code, 'receive')}>Xác nhận Nhập</button>
          )}
        </div>
      )
    }
  ];

  return (
    <div>
      <DataTable
        title="Điều chuyển Xe giữa Kho & Đại lý (Stock Transfers)"
        rows={rows}
        columns={columns}
        loading={loading}
        searchPlaceholder="Tìm mã phiếu, VIN, đại lý..."
        onCreate={() => setOpen(true)}
        createLabel="+ Tạo phiếu điều chuyển"
        rowKey={(r, i) => String(r.code ?? i)}
        onRowClick={(r) => openTransferDetail(r.code)}
        onRowDoubleClick={(r) => openTransferDetail(r.code)}
        disableFallbackRowDetail
      />

      <Modal open={open} title="Tạo phiếu Điều chuyển Xe" onClose={() => setOpen(false)}>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="mv-field">
            <label>Số khung VIN *</label>
            <input className="mv-input mono" required value={form.vin} onChange={(e) => setForm({ ...form, vin: e.target.value })} placeholder="KMHCT41DBRU000001" />
          </div>
          <div className="mv-field">
            <label>Đại lý đích *</label>
            <select className="mv-select" value={form.toDealer} onChange={(e) => setForm({ ...form, toDealer: e.target.value })}>
              {dealers.length > 0 ? dealers.map((d) => <option key={d.dealerCode} value={d.dealerCode}>{d.dealerCode} — {d.dealerName}</option>) : <option value="VN002">VN002</option>}
            </select>
          </div>
          <div className="mv-field">
            <label>Ghi chú điều chuyển</label>
            <input className="mv-input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Điều phối xe đáp ứng khách đặt cọc..." />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setOpen(false)}>Hủy</button>
            <button type="submit" className="btn">Tạo phiếu</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

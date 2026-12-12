import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { Modal, StatusBadge } from '../components/UiPrimitives';

export function RetrievesPage() {
  const { notify } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<any[]>([]);
  const [dealers, setDealers] = useState<any[]>([]);
  const [storages, setStorages] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ dealerCode: 'VN003', toStorage: 'KHO-HCM01', vinsText: '', reason: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, dRes, sRes] = await Promise.all([
        apiFetch('/api/retrieves'),
        apiFetch('/api/v1/masters/dealers?pageSize=50').catch(() => ({ items: [] })),
        apiFetch('/api/v1/masters/storages?pageSize=50').catch(() => ({ items: [] }))
      ]);
      setRows(rRes.items || []);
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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const vins = form.vinsText.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
    if (vins.length === 0) return notify(false, 'Cần nhập ít nhất 1 VIN.');
    try {
      await apiFetch('/api/retrieves', {
        method: 'POST',
        body: { dealerCode: form.dealerCode, toStorage: form.toStorage, reason: form.reason, vins }
      });
      notify(true, 'Đã tạo lệnh thu hồi xe về kho OEM.');
      setOpen(false);
      setForm({ dealerCode: 'VN003', toStorage: 'KHO-HCM01', vinsText: '', reason: '' });
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const act = async (no: string, action: string) => {
    try {
      await apiFetch(`/api/retrieves/${encodeURIComponent(no)}/${action}`, {
        method: 'POST',
        body: { note: `Thao tác ${action}` }
      });
      notify(true, `Đã cập nhật lệnh thu hồi ${no} (${action})`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const openRetrieveDetail = (retrieveNo: string) => {
    navigate(`/retrieves/${encodeURIComponent(retrieveNo)}`);
  };

  const columns: ColumnDef<any>[] = [
    {
      key: 'retrieveNo',
      header: 'Mã lệnh Thu hồi',
      render: (r) => (
        <button type="button" className="mv-code-link mono" onClick={() => openRetrieveDetail(r.retrieveNo)}>
          {r.retrieveNo}
        </button>
      )
    },
    { key: 'dealerCode', header: 'Đại lý trả xe' },
    { key: 'toStorage', header: 'Kho tiếp nhận' },
    { key: 'vinCount', header: 'Số VIN', align: 'right' },
    { key: 'reason', header: 'Lý do thu hồi' },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: '_actions',
      header: 'Thao tác',
      render: (r) => (
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          <button type="button" className="btn xs" onClick={() => openRetrieveDetail(r.retrieveNo)}>
            <Eye size={12} /> Chi tiết
          </button>
          {r.status === 'Requested' && (
            <>
              <button type="button" className="btn outline xs" onClick={() => void act(r.retrieveNo, 'approve')}>Duyệt</button>
              <button type="button" className="btn danger xs" onClick={() => void act(r.retrieveNo, 'reject')}>Từ chối</button>
            </>
          )}
          {r.status === 'Approved' && (
            <>
              <button type="button" className="btn warn xs" onClick={() => void act(r.retrieveNo, 'dispatch')}>Xuất trả</button>
              <button type="button" className="btn outline xs" onClick={() => void act(r.retrieveNo, 'cancel')}>Hủy</button>
            </>
          )}
          {r.status === 'InTransit' && (
            <button type="button" className="btn ok xs" onClick={() => void act(r.retrieveNo, 'receive')}>Nhập kho OEM</button>
          )}
        </div>
      )
    }
  ];

  return (
    <div>
      <DataTable
        title="Lệnh Thu hồi Xe từ Đại lý về Kho OEM (Car Retrieves)"
        rows={rows}
        columns={columns}
        loading={loading}
        searchPlaceholder="Tìm mã thu hồi, đại lý, lý do..."
        onCreate={() => setOpen(true)}
        createLabel="+ Tạo lệnh thu hồi"
        rowKey={(r, i) => String(r.retrieveNo ?? i)}
        onRowClick={(r) => openRetrieveDetail(r.retrieveNo)}
        onRowDoubleClick={(r) => openRetrieveDetail(r.retrieveNo)}
        disableFallbackRowDetail
      />

      <Modal open={open} title="Tạo Lệnh Thu hồi Xe về Kho OEM" onClose={() => setOpen(false)}>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="mv-field">
            <label>Đại lý bị thu hồi / trả xe *</label>
            <select className="mv-select" value={form.dealerCode} onChange={(e) => setForm({ ...form, dealerCode: e.target.value })}>
              {dealers.length > 0 ? dealers.map((d) => <option key={d.dealerCode} value={d.dealerCode}>{d.dealerCode} — {d.dealerName}</option>) : <option value="VN003">VN003</option>}
            </select>
          </div>
          <div className="mv-field">
            <label>Kho tiếp nhận</label>
            <select className="mv-select" value={form.toStorage} onChange={(e) => setForm({ ...form, toStorage: e.target.value })}>
              {storages.length > 0 ? storages.map((s) => <option key={s.storageCode} value={s.storageCode}>{s.storageCode} — {s.storageName}</option>) : <option value="KHO-HCM01">KHO-HCM01</option>}
            </select>
          </div>
          <div className="mv-field">
            <label>Danh sách VIN thu hồi *</label>
            <textarea className="mv-textarea mono" rows={2} required value={form.vinsText} onChange={(e) => setForm({ ...form, vinsText: e.target.value })} placeholder="KMHCT41DBRU000010" />
          </div>
          <div className="mv-field">
            <label>Lý do thu hồi</label>
            <input className="mv-input" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Điều chuyển tồn kho / Quá hạn công nợ..." />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setOpen(false)}>Hủy</button>
            <button type="submit" className="btn">Tạo lệnh thu hồi</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

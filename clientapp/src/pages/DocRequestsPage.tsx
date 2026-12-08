import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { Modal, StatusBadge } from '../components/UiPrimitives';

export function DocRequestsPage() {
  const { notify } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [dealers, setDealers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ vin: '', dealerCode: 'VN001', docType: 'Registration', note: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [drRes, dRes] = await Promise.all([
        apiFetch('/api/docreqs'),
        apiFetch('/api/v1/masters/dealers?pageSize=50').catch(() => ({ items: [] }))
      ]);
      setRows(drRes.items || []);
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
      await apiFetch('/api/docreqs', { method: 'POST', body: form });
      notify(true, 'Đã tạo đề nghị giao tài liệu xe.');
      setOpen(false);
      setForm({ vin: '', dealerCode: dealers[0]?.dealerCode || 'VN001', docType: 'Registration', note: '' });
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const act = async (code: string, action: string) => {
    let trackingNo: string | undefined;
    if (action === 'ship') {
      const input = window.prompt('Nhập mã vận đơn CPN (EMS / ViettelPost / GHN):', `VTP-${Date.now().toString().slice(-6)}`);
      if (!input) return;
      trackingNo = input;
    }
    try {
      await apiFetch(`/api/docreqs/${encodeURIComponent(code)}/${action}`, {
        method: 'POST',
        body: trackingNo ? { trackingNo } : {}
      });
      notify(true, `Đã cập nhật ĐNGT ${code} (${action})`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const columns: ColumnDef<any>[] = [
    { key: 'code', header: 'Mã ĐNGT', render: (r) => <strong className="mono">{r.code}</strong> },
    { key: 'vin', header: 'Số khung VIN', render: (r) => <span className="mono">{r.vin}</span> },
    { key: 'dealerCode', header: 'Đại lý' },
    { key: 'docType', header: 'Loại hồ sơ' },
    { key: 'trackingNo', header: 'Mã vận đơn', render: (r) => <span className="mono">{r.trackingNo || '—'}</span> },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: '_actions',
      header: 'Thao tác',
      render: (r) => (
        <div style={{ display: 'flex', gap: 5 }}>
          {r.status === 'Requested' && (
            <>
              <button type="button" className="btn xs" onClick={() => void act(r.code, 'approve')}>Duyệt</button>
              <button type="button" className="btn danger xs" onClick={() => void act(r.code, 'reject')}>Từ chối</button>
            </>
          )}
          {r.status === 'Approved' && (
            <button type="button" className="btn warn xs" onClick={() => void act(r.code, 'ship')}>Gửi CPN</button>
          )}
          {r.status === 'Shipped' && (
            <button type="button" className="btn ok xs" onClick={() => void act(r.code, 'receive')}>Đã nhận</button>
          )}
        </div>
      )
    }
  ];

  return (
    <div>
      <DataTable
        title="Đề nghị Giao Tài liệu Xe (ĐNGT — Registration / Invoice / COC / Warranty)"
        rows={rows}
        columns={columns}
        loading={loading}
        searchPlaceholder="Tìm mã ĐNGT, VIN, mã vận đơn..."
        onCreate={() => setOpen(true)}
        createLabel="+ Tạo Đề nghị Hồ sơ"
      />

      <Modal open={open} title="Tạo Đề nghị Giao Tài liệu Xe" onClose={() => setOpen(false)}>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="mv-field">
            <label>Số khung VIN (xe đã giao) *</label>
            <input className="mv-input mono" required value={form.vin} onChange={(e) => setForm({ ...form, vin: e.target.value })} placeholder="KMHCT41DBRU000005" />
          </div>
          <div className="mv-field">
            <label>Đại lý yêu cầu</label>
            <select className="mv-select" value={form.dealerCode} onChange={(e) => setForm({ ...form, dealerCode: e.target.value })}>
              {dealers.length > 0 ? dealers.map((d) => <option key={d.dealerCode} value={d.dealerCode}>{d.dealerCode} — {d.dealerName}</option>) : <option value="VN001">VN001</option>}
            </select>
          </div>
          <div className="mv-field">
            <label>Loại tài liệu</label>
            <select className="mv-select" value={form.docType} onChange={(e) => setForm({ ...form, docType: e.target.value })}>
              <option value="Registration">Hồ sơ Đăng ký Biển số</option>
              <option value="COC">Giấy Chứng nhận CL Xuất xưởng (COC)</option>
              <option value="Invoice">Hóa đơn GTGT gốc &amp; Tờ khai HQ</option>
              <option value="Warranty">Sổ Bảo hành</option>
            </select>
          </div>
          <div className="mv-field">
            <label>Ghi chú</label>
            <input className="mv-input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setOpen(false)}>Hủy</button>
            <button type="submit" className="btn">Gửi đề nghị</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

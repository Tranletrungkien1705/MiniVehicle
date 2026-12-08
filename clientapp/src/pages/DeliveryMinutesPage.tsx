import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { Modal, StatusBadge } from '../components/UiPrimitives';

export function DeliveryMinutesPage() {
  const { notify } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ vin: '', dealerCode: 'VN001', transporterCode: 'TRACO-MB', truckPlateNo: '29C-778.12', deliveredBy: 'Thủ kho Nguyễn Văn Bình' });

  const [inspectNo, setInspectNo] = useState<string | null>(null);
  const [inspectForm, setInspectForm] = useState({
    odoKm: 12,
    exteriorCondition: 'Đạt chuẩn, không trầy xước',
    interiorCondition: 'Sạch sẽ, đủ niêm phong',
    hasSpareWheel: true,
    hasToolKit: true,
    keyCount: 2,
    hasGuarantyBooklet: true,
    hasUserManual: true,
    hasOriginalCertificate: true,
    receivedBy: 'KTV Đại lý',
    remark: ''
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/delivery-minutes');
      setRows(res.items || []);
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
      await apiFetch('/api/delivery-minutes', { method: 'POST', body: createForm });
      notify(true, 'Đã tạo biên bản giao nhận.');
      setCreateOpen(false);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectNo) return;
    try {
      await apiFetch(`/api/delivery-minutes/${encodeURIComponent(inspectNo)}/inspect`, { method: 'POST', body: inspectForm });
      notify(true, `Đã kiểm tra biên bản ${inspectNo}`);
      setInspectNo(null);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const confirmMinutes = async (no: string) => {
    try {
      await apiFetch(`/api/delivery-minutes/${encodeURIComponent(no)}/confirm`, {
        method: 'POST',
        body: { confirmedBy: 'Giám đốc Đại lý', remark: 'Xác nhận đủ phụ kiện & hồ sơ' }
      });
      notify(true, `Đã ký xác nhận biên bản ${no}`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const rejectMinutes = async (no: string) => {
    const reason = window.prompt('Nhập lý do từ chối biên bản (xước sơn / thiếu phụ kiện):', 'Trầy xước cản trước khi vận chuyển');
    if (!reason) return;
    try {
      await apiFetch(`/api/delivery-minutes/${encodeURIComponent(no)}/reject`, { method: 'POST', body: { reason } });
      notify(true, `Đã từ chối biên bản ${no}`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const columns: ColumnDef<any>[] = [
    { key: 'dlvMnNo', header: 'Số Biên bản', render: (r) => <strong className="mono">{r.dlvMnNo}</strong> },
    { key: 'vin', header: 'Số khung VIN', render: (r) => <span className="mono">{r.vin}</span> },
    { key: 'dealerCode', header: 'Đại lý' },
    { key: 'transporterCode', header: 'Nhà xe / Biển', render: (r) => `${r.transporterCode || '—'} (${r.truckPlateNo || '—'})` },
    { key: 'odoKm', header: 'ODO nhận', align: 'right', render: (r) => `${r.odoKm} km` },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: '_actions',
      header: 'Thao tác',
      render: (r) => (
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {(r.status === 'Draft' || r.status === 'Inspected') && (
            <>
              <button type="button" className="btn xs" onClick={() => setInspectNo(r.dlvMnNo)}>Kiểm nhận 6 mục</button>
              <button type="button" className="btn ok xs" onClick={() => void confirmMinutes(r.dlvMnNo)}>Ký nhận</button>
              <button type="button" className="btn danger xs" onClick={() => void rejectMinutes(r.dlvMnNo)}>Từ chối</button>
            </>
          )}
        </div>
      )
    }
  ];

  return (
    <div>
      <DataTable
        title="Biên bản Giao nhận Xe 2 bên (Delivery Minutes)"
        rows={rows}
        columns={columns}
        loading={loading}
        searchPlaceholder="Tìm số biên bản, VIN, đại lý..."
        onCreate={() => setCreateOpen(true)}
        createLabel="+ Lập biên bản giao nhận"
      />

      <Modal open={createOpen} title="Lập Biên bản Giao nhận Xe" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="mv-form-grid">
          <div className="mv-field">
            <label>Số khung VIN *</label>
            <input className="mv-input mono" required value={createForm.vin} onChange={(e) => setCreateForm({ ...createForm, vin: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Đại lý nhận *</label>
            <input className="mv-input" required value={createForm.dealerCode} onChange={(e) => setCreateForm({ ...createForm, dealerCode: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Nhà xe vận chuyển</label>
            <input className="mv-input" value={createForm.transporterCode} onChange={(e) => setCreateForm({ ...createForm, transporterCode: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Biển số xe lồng</label>
            <input className="mv-input mono" value={createForm.truckPlateNo} onChange={(e) => setCreateForm({ ...createForm, truckPlateNo: e.target.value })} />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setCreateOpen(false)}>Hủy</button>
            <button type="submit" className="btn">Tạo biên bản</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!inspectNo} wide title={`Kiểm nhận 6 Hạng mục Phụ kiện & Tình trạng — ${inspectNo || ''}`} onClose={() => setInspectNo(null)}>
        <form onSubmit={handleInspect} className="mv-form-grid">
          <div className="mv-field">
            <label>ODO thực tế khi hạ tải (km)</label>
            <input className="mv-input" type="number" value={inspectForm.odoKm} onChange={(e) => setInspectForm({ ...inspectForm, odoKm: Number(e.target.value) })} />
          </div>
          <div className="mv-field">
            <label>Số lượng chìa khóa</label>
            <input className="mv-input" type="number" value={inspectForm.keyCount} onChange={(e) => setInspectForm({ ...inspectForm, keyCount: Number(e.target.value) })} />
          </div>
          <div className="mv-field">
            <label>Tình trạng ngoại thất</label>
            <input className="mv-input" value={inspectForm.exteriorCondition} onChange={(e) => setInspectForm({ ...inspectForm, exteriorCondition: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Tình trạng nội thất</label>
            <input className="mv-input" value={inspectForm.interiorCondition} onChange={(e) => setInspectForm({ ...inspectForm, interiorCondition: e.target.value })} />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 16, flexWrap: 'wrap', padding: '6px 0' }}>
            <label><input type="checkbox" checked={inspectForm.hasSpareWheel} onChange={(e) => setInspectForm({ ...inspectForm, hasSpareWheel: e.target.checked })} /> Có lốp sơ cua</label>
            <label><input type="checkbox" checked={inspectForm.hasToolKit} onChange={(e) => setInspectForm({ ...inspectForm, hasToolKit: e.target.checked })} /> Có bộ đồ nghề kích lốp</label>
            <label><input type="checkbox" checked={inspectForm.hasGuarantyBooklet} onChange={(e) => setInspectForm({ ...inspectForm, hasGuarantyBooklet: e.target.checked })} /> Đủ sổ bảo hành</label>
            <label><input type="checkbox" checked={inspectForm.hasUserManual} onChange={(e) => setInspectForm({ ...inspectForm, hasUserManual: e.target.checked })} /> Đủ sách HDSD</label>
            <label><input type="checkbox" checked={inspectForm.hasOriginalCertificate} onChange={(e) => setInspectForm({ ...inspectForm, hasOriginalCertificate: e.target.checked })} /> Đủ giấy CNCL XK (COC)</label>
          </div>
          <div className="mv-field" style={{ gridColumn: '1 / -1' }}>
            <label>Người nhận (KTV Đại lý)</label>
            <input className="mv-input" value={inspectForm.receivedBy} onChange={(e) => setInspectForm({ ...inspectForm, receivedBy: e.target.value })} />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setInspectNo(null)}>Hủy</button>
            <button type="submit" className="btn">Lưu biên bản kiểm nhận</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

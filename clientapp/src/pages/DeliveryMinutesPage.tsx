import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { Modal, StatusBadge } from '../components/UiPrimitives';

export function DeliveryMinutesPage() {
  const { notify } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<any[]>([]);
  const [damageClaims, setDamageClaims] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ vin: '', dealerCode: 'VN001', transporterCode: 'TRACO-MB', truckPlateNo: '29C-778.12', deliveredBy: 'Thủ kho Nguyễn Văn Bình' });

  const [inspectNo, setInspectNo] = useState<string | null>(null);
  const [inspectForm, setInspectForm] = useState({
    odoKm: 12, exteriorCondition: 'Đạt chuẩn, không trầy xước', interiorCondition: 'Sạch sẽ, đủ niêm phong',
    hasSpareWheel: true, hasToolKit: true, keyCount: 2, hasGuarantyBooklet: true, hasUserManual: true,
    hasOriginalCertificate: true, receivedBy: 'KTV Đại lý', remark: ''
  });

  const [partialNo, setPartialNo] = useState<string | null>(null);
  const [partialForm, setPartialForm] = useState({
    resolutionMode: 'MinorDamageClaim',
    damageType: 'MinorScratch',
    description: 'Xước nhẹ cản trước bên phụ khi hạ tải',
    repairEstimateVnd: '2200000',
    carrierLiabilityVnd: '2200000',
    resolvedBy: 'Giám định Giao nhận',
    returnStorageCode: 'KHO-NB01'
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [res, dmgRes] = await Promise.all([
        apiFetch('/api/delivery-minutes'),
        apiFetch('/api/v1/damage-claims').catch(() => ({ items: [] }))
      ]);
      setRows(res.items || []);
      setDamageClaims(dmgRes.items || []);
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

  const handlePartialResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partialNo) return;
    try {
      const res = await apiFetch(`/api/delivery-minutes/${encodeURIComponent(partialNo)}/partial-resolve`, {
        method: 'POST',
        body: {
          ...partialForm,
          repairEstimateVnd: Number(partialForm.repairEstimateVnd || 0),
          carrierLiabilityVnd: Number(partialForm.carrierLiabilityVnd || 0)
        }
      });
      notify(true, `Đã xử lý ${partialNo} -> Tạo khiếu nại vận tải ${res.damageClaimNo}`);
      setPartialNo(null);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const confirmMinutes = async (no: string) => {
    try {
      await apiFetch(`/api/delivery-minutes/${encodeURIComponent(no)}/confirm`, { method: 'POST', body: { confirmedBy: 'Giám đốc Đại lý', remark: 'Xác nhận đủ phụ kiện & hồ sơ' } });
      notify(true, `Đã ký xác nhận biên bản ${no}`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const rejectMinutes = async (no: string) => {
    const reason = window.prompt('Nhập lý do từ chối biên bản:', 'Trầy xước cản trước khi vận chuyển');
    if (!reason) return;
    try {
      await apiFetch(`/api/delivery-minutes/${encodeURIComponent(no)}/reject`, { method: 'POST', body: { reason } });
      notify(true, `Đã từ chối biên bản ${no}`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const dmgAction = async (claimNo: string, action: string) => {
    try {
      await apiFetch(`/api/v1/damage-claims/${encodeURIComponent(claimNo)}/${action}`, { method: 'POST', body: { note: 'Trưởng bộ phận Vận tải' } });
      notify(true, `Đã cập nhật khiếu nại ${claimNo} (${action})`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const openMinuteDetail = (dlvMnNo: string) => {
    navigate(`/delivery-minutes/${encodeURIComponent(dlvMnNo)}`);
  };

  const columns: ColumnDef<any>[] = [
    {
      key: 'dlvMnNo',
      header: 'Số Biên bản',
      render: (r) => (
        <button type="button" className="mv-code-link mono" onClick={() => openMinuteDetail(r.dlvMnNo)}>
          {r.dlvMnNo}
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
    { key: 'dealerCode', header: 'Đại lý' },
    { key: 'transporterCode', header: 'Nhà xe / Biển', render: (r) => `${r.transporterCode || '—'} (${r.truckPlateNo || '—'})` },
    { key: 'odoKm', header: 'ODO nhận', align: 'right', render: (r) => `${r.odoKm} km` },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: '_actions',
      header: 'Thao tác',
      render: (r) => (
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          <button type="button" className="btn xs" onClick={() => openMinuteDetail(r.dlvMnNo)}>
            <Eye size={12} /> Chi tiết
          </button>
          {(r.status === 'Draft' || r.status === 'Inspected') && (
            <>
              <button type="button" className="btn outline xs" onClick={() => setInspectNo(r.dlvMnNo)}>Kiểm 6 mục</button>
              <button type="button" className="btn ok xs" onClick={() => void confirmMinutes(r.dlvMnNo)}>Ký nhận</button>
              <button type="button" className="btn warn xs" onClick={() => setPartialNo(r.dlvMnNo)}>Khiếu nại / Trả xe</button>
              <button type="button" className="btn danger xs" onClick={() => void rejectMinutes(r.dlvMnNo)}>Từ chối</button>
            </>
          )}
        </div>
      )
    }
  ];

  const dmgColumns: ColumnDef<any>[] = [
    { key: 'claimNo', header: 'Mã Khiếu nại', render: (r) => <strong className="mono">{r.claimNo}</strong> },
    {
      key: 'dlvMnNo',
      header: 'Biên bản',
      render: (r) => r.dlvMnNo ? (
        <button type="button" className="mv-code-link mono" onClick={() => openMinuteDetail(r.dlvMnNo)}>
          {r.dlvMnNo}
        </button>
      ) : '—'
    },
    {
      key: 'vin',
      header: 'VIN',
      render: (r) => (
        <button type="button" className="mv-code-link mono" onClick={() => navigate(`/vehicles/${encodeURIComponent(r.vin)}`)}>
          {r.vin}
        </button>
      )
    },
    { key: 'transporterCode', header: 'Nhà xe' },
    { key: 'damageType', header: 'Loại lỗi', render: (r) => <StatusBadge value={r.damageType} /> },
    { key: 'description', header: 'Mô tả hư hỏng' },
    { key: 'carrierLiabilityVnd', header: 'Nhà xe đền bù', align: 'right', render: (r) => `${Number(r.carrierLiabilityVnd || 0).toLocaleString('vi-VN')} đ` },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: '_actions',
      header: 'Xử lý',
      render: (r) => (
        <div style={{ display: 'flex', gap: 4 }}>
          {r.dlvMnNo && (
            <button type="button" className="btn outline xs" onClick={() => openMinuteDetail(r.dlvMnNo)}>
              <Eye size={12} /> Chi tiết
            </button>
          )}
          {r.status === 'Pending' && <button type="button" className="btn xs" onClick={() => void dmgAction(r.claimNo, 'approve')}>Duyệt</button>}
          {(r.status === 'Pending' || r.status === 'Approved') && <button type="button" className="btn ok xs" onClick={() => void dmgAction(r.claimNo, 'settle')}>Chốt đền bù</button>}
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
        rowKey={(r, i) => String(r.dlvMnNo ?? i)}
        onRowClick={(r) => openMinuteDetail(r.dlvMnNo)}
        onRowDoubleClick={(r) => openMinuteDetail(r.dlvMnNo)}
        disableFallbackRowDetail
      />

      <div style={{ marginTop: 18 }}>
        <DataTable
          disablePageExport
          title="Hồ sơ Khiếu nại Hư hỏng Vận tải Xe lồng (Transit Damage Claims)"
          rows={damageClaims}
          columns={dmgColumns}
          loading={loading}
          searchPlaceholder="Tìm mã khiếu nại, VIN, nhà xe..."
          rowKey={(r, i) => String(r.claimNo ?? i)}
          onRowClick={(r) => { if (r.dlvMnNo) openMinuteDetail(r.dlvMnNo); }}
          onRowDoubleClick={(r) => { if (r.dlvMnNo) openMinuteDetail(r.dlvMnNo); }}
          disableFallbackRowDetail
        />
      </div>

      <Modal open={createOpen} title="Lập Biên bản Giao nhận Xe" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="mv-form-grid">
          <div className="mv-field"><label>Số khung VIN *</label><input className="mv-input mono" required value={createForm.vin} onChange={(e) => setCreateForm({ ...createForm, vin: e.target.value })} /></div>
          <div className="mv-field"><label>Đại lý nhận *</label><input className="mv-input" required value={createForm.dealerCode} onChange={(e) => setCreateForm({ ...createForm, dealerCode: e.target.value })} /></div>
          <div className="mv-field"><label>Nhà xe vận chuyển</label><input className="mv-input" value={createForm.transporterCode} onChange={(e) => setCreateForm({ ...createForm, transporterCode: e.target.value })} /></div>
          <div className="mv-field"><label>Biển số xe lồng</label><input className="mv-input mono" value={createForm.truckPlateNo} onChange={(e) => setCreateForm({ ...createForm, truckPlateNo: e.target.value })} /></div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setCreateOpen(false)}>Hủy</button>
            <button type="submit" className="btn">Tạo biên bản</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!inspectNo} wide title={`Kiểm nhận 6 Hạng mục Phụ kiện & Tình trạng — ${inspectNo || ''}`} onClose={() => setInspectNo(null)}>
        <form onSubmit={handleInspect} className="mv-form-grid">
          <div className="mv-field"><label>ODO thực tế khi hạ tải (km)</label><input className="mv-input" type="number" value={inspectForm.odoKm} onChange={(e) => setInspectForm({ ...inspectForm, odoKm: Number(e.target.value) })} /></div>
          <div className="mv-field"><label>Số lượng chìa khóa</label><input className="mv-input" type="number" value={inspectForm.keyCount} onChange={(e) => setInspectForm({ ...inspectForm, keyCount: Number(e.target.value) })} /></div>
          <div className="mv-field"><label>Tình trạng ngoại thất</label><input className="mv-input" value={inspectForm.exteriorCondition} onChange={(e) => setInspectForm({ ...inspectForm, exteriorCondition: e.target.value })} /></div>
          <div className="mv-field"><label>Tình trạng nội thất</label><input className="mv-input" value={inspectForm.interiorCondition} onChange={(e) => setInspectForm({ ...inspectForm, interiorCondition: e.target.value })} /></div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 16, flexWrap: 'wrap', padding: '6px 0' }}>
            <label><input type="checkbox" checked={inspectForm.hasSpareWheel} onChange={(e) => setInspectForm({ ...inspectForm, hasSpareWheel: e.target.checked })} /> Có lốp sơ cua</label>
            <label><input type="checkbox" checked={inspectForm.hasToolKit} onChange={(e) => setInspectForm({ ...inspectForm, hasToolKit: e.target.checked })} /> Có bộ đồ nghề kích lốp</label>
            <label><input type="checkbox" checked={inspectForm.hasGuarantyBooklet} onChange={(e) => setInspectForm({ ...inspectForm, hasGuarantyBooklet: e.target.checked })} /> Đủ sổ bảo hành</label>
            <label><input type="checkbox" checked={inspectForm.hasUserManual} onChange={(e) => setInspectForm({ ...inspectForm, hasUserManual: e.target.checked })} /> Đủ sách HDSD</label>
            <label><input type="checkbox" checked={inspectForm.hasOriginalCertificate} onChange={(e) => setInspectForm({ ...inspectForm, hasOriginalCertificate: e.target.checked })} /> Đủ giấy CNCL XK (COC)</label>
          </div>
          <div className="mv-field" style={{ gridColumn: '1 / -1' }}><label>Người nhận (KTV Đại lý)</label><input className="mv-input" value={inspectForm.receivedBy} onChange={(e) => setInspectForm({ ...inspectForm, receivedBy: e.target.value })} /></div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setInspectNo(null)}>Hủy</button>
            <button type="submit" className="btn">Lưu biên bản kiểm nhận</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!partialNo} wide title={`Nghiệm thu có Khiếu nại / Trả xe Vận tải — ${partialNo || ''}`} onClose={() => setPartialNo(null)}>
        <form onSubmit={handlePartialResolve} className="mv-form-grid">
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
          <div className="mv-field"><label>Dự toán khắc phục (VND)</label><input className="mv-input" type="number" value={partialForm.repairEstimateVnd} onChange={(e) => setPartialForm({ ...partialForm, repairEstimateVnd: e.target.value })} /></div>
          <div className="mv-field"><label>Nhà xe bồi thường (VND)</label><input className="mv-input" type="number" value={partialForm.carrierLiabilityVnd} onChange={(e) => setPartialForm({ ...partialForm, carrierLiabilityVnd: e.target.value })} /></div>
          <div className="mv-field" style={{ gridColumn: '1 / -1' }}><label>Mô tả biên bản hiện trường *</label><input className="mv-input" required value={partialForm.description} onChange={(e) => setPartialForm({ ...partialForm, description: e.target.value })} /></div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setPartialNo(null)}>Hủy</button>
            <button type="submit" className="btn warn">Xác nhận Xử lý</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
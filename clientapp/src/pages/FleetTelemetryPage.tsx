import React, { useCallback, useEffect, useState } from 'react';
import { FileCheck2, RefreshCw } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { Modal, StatusBadge } from '../components/UiPrimitives';

export function FleetTelemetryPage() {
  const { notify } = useAuth();
  const [tab, setTab] = useState<'telemetry' | 'assignments' | 'maintenance' | 'compliance'>('telemetry');
  const [rows, setRows] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [compliance, setCompliance] = useState<{ histories: any[]; vehicles: any[] }>({ histories: [], vehicles: [] });
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [fleets, setFleets] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [logOpen, setLogOpen] = useState(false);
  const [form, setForm] = useState({
    vin: 'KMHCT41DBRU000005', driverName: 'Nguyễn Văn Hùng', routeName: 'Hà Nội – Hải Phòng',
    odoKm: '5500', fuelOrKwh: '40', batterySohPct: '', costVnd: '1200000', logType: 'OdoFuel', nextInspectionDate: '', note: ''
  });

  const [regOpen, setRegOpen] = useState(false);
  const [regForm, setRegForm] = useState({
    vin: 'KMHCT41DBRU000005', registrationTaxRef: 'ETAX-2026-88912', plateNo: '30K-688.88',
    inspectionExpiry: '2029-03-01', insuranceExpiry: '2027-03-01', note: 'Miễn kiểm định lần đầu 36 tháng theo TT47/2024'
  });

  const [transferOpen, setTransferOpen] = useState(false);
  const [transferForm, setTransferForm] = useState({
    vin: 'KMHCT41DBRU000005', newOwnerName: '', newOwnerPhone: '', newOwnerIdentityOrTaxNo: '',
    ownerType: 'Personal', newPlateNo: '', isAuctionPlate: false, registrationTaxRef: '', note: ''
  });

  const [assignOpen, setAssignOpen] = useState(false);
  const [assignForm, setAssignForm] = useState({ fleetCode: 'FLT-ANPHAT', vin: 'KMHCT41DBRU000005', driverName: '', driverPhone: '', routeName: '', startOdoKm: '' });

  const [schedOpen, setSchedOpen] = useState(false);
  const [schedForm, setSchedForm] = useState({ vin: 'KMHCT41DBRU000005', planCode: 'MP-ICE-10K', targetOdoKm: '', targetDate: '', note: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, vRes, faRes, msRes, cRes, flRes, mpRes] = await Promise.all([
        apiFetch('/api/v1/fleet/telemetry'),
        apiFetch('/api/vehicles'),
        apiFetch('/api/v1/fleet/assignments').catch(() => ({ items: [] })),
        apiFetch('/api/v1/fleet/maintenance-schedules').catch(() => ({ items: [] })),
        apiFetch('/api/v1/compliance/dossiers').catch(() => ({ histories: [], vehicles: [] })),
        apiFetch('/api/v1/masters/fleets?pageSize=50').catch(() => ({ items: [] })),
        apiFetch('/api/v1/masters/maintenance-plans?pageSize=50').catch(() => ({ items: [] }))
      ]);
      setRows(tRes.items || []);
      setVehicles(vRes.items || []);
      setAssignments(faRes.items || []);
      setSchedules(msRes.items || []);
      setCompliance({ histories: cRes.histories || [], vehicles: cRes.vehicles || [] });
      setFleets(flRes.items || []);
      setPlans(mpRes.items || []);
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/fleet/telemetry', {
        method: 'POST',
        body: {
          vin: form.vin, driverName: form.driverName || null, routeName: form.routeName || null,
          odoKm: Number(form.odoKm), fuelOrKwh: Number(form.fuelOrKwh || 0),
          batterySohPct: form.batterySohPct ? Number(form.batterySohPct) : null,
          costVnd: Number(form.costVnd || 0), logType: form.logType,
          nextInspectionDate: form.nextInspectionDate || null, note: form.note || null
        }
      });
      notify(true, `Đã ghi nhận Telemetry ODO cho VIN ${form.vin}`);
      setLogOpen(false);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleRegSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/v1/vehicles/${encodeURIComponent(regForm.vin)}/registration-inspection`, {
        method: 'POST',
        body: {
          registrationTaxRef: regForm.registrationTaxRef, plateNo: regForm.plateNo,
          inspectionExpiry: regForm.inspectionExpiry || null, insuranceExpiry: regForm.insuranceExpiry || null, note: regForm.note
        }
      });
      notify(true, `Đã cập nhật Biển số & Đăng kiểm cho ${regForm.vin}`);
      setRegOpen(false);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch(`/api/v1/vehicles/${encodeURIComponent(transferForm.vin)}/transfer-ownership`, {
        method: 'POST',
        body: transferForm
      });
      notify(true, `Đã sang tên ${transferForm.vin} -> ${res.newOwner} (Chính sách biển cũ: ${res.platePolicy})`);
      setTransferOpen(false);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/fleet/assignments', {
        method: 'POST',
        body: { ...assignForm, startOdoKm: assignForm.startOdoKm ? Number(assignForm.startOdoKm) : null }
      });
      notify(true, 'Đã phân công tài xế / xe đội.');
      setAssignOpen(false);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const completeAssign = async (no: string, startOdo: number) => {
    const val = window.prompt('Nhập ODO thực tế khi trả xe (km):', String(startOdo + 500));
    if (!val) return;
    try {
      await apiFetch(`/api/v1/fleet/assignments/${encodeURIComponent(no)}/complete`, { method: 'POST', body: { currentOdoKm: Number(val), note: 'Hoàn tất ca vận hành' } });
      notify(true, `Đã chốt phân công ${no}`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleSchedSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/fleet/maintenance-schedules', {
        method: 'POST',
        body: {
          vin: schedForm.vin, planCode: schedForm.planCode,
          targetOdoKm: schedForm.targetOdoKm ? Number(schedForm.targetOdoKm) : null,
          targetDate: schedForm.targetDate || null, note: schedForm.note || null
        }
      });
      notify(true, 'Đã lập lịch bảo dưỡng định kỳ.');
      setSchedOpen(false);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const completeSched = async (no: string, targetOdo: number, estCost: number) => {
    const val = window.prompt('Nhập ODO thực tế lúc bảo dưỡng (km):', String(targetOdo));
    if (!val) return;
    try {
      await apiFetch(`/api/v1/fleet/maintenance-schedules/${encodeURIComponent(no)}/complete`, {
        method: 'POST',
        body: { actualOdoKm: Number(val), actualCostVnd: estCost, note: 'Hoàn tất tại xưởng' }
      });
      notify(true, `Đã hoàn tất bảo dưỡng ${no}`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const telemetryColumns: ColumnDef<any>[] = [
    { key: 'loggedAt', header: 'Thời gian', render: (r) => new Date(r.loggedAt).toLocaleDateString('vi-VN'), exportValue: (r) => new Date(r.loggedAt).toLocaleDateString('vi-VN') },
    { key: 'vin', header: 'VIN / Biển số', render: (r) => <div><strong className="mono">{r.vin}</strong><div className="mono" style={{ fontSize: 11.5, color: '#0f766e' }}>{r.plateNo || '—'}</div></div>, exportValue: (r) => `${r.vin} ${r.plateNo || ''}` },
    { key: 'logType', header: 'Phân loại', render: (r) => <StatusBadge value={r.logType} /> },
    { key: 'driverName', header: 'Tài xế / Tuyến', render: (r) => <div>{r.driverName || '—'}<div style={{ fontSize: 11.5, color: '#64748b' }}>{r.routeName || ''}</div></div>, exportValue: (r) => `${r.driverName || ''} ${r.routeName || ''}` },
    { key: 'odoKm', header: 'ODO (km)', align: 'right', render: (r) => <strong className="tnum">{Number(r.odoKm || 0).toLocaleString('vi-VN')}</strong> },
    { key: 'fuelOrKwh', header: 'NL / Pin SOH%', render: (r) => <span>{r.fuelOrKwh} {r.batterySohPct != null ? `· SOH ${r.batterySohPct}%` : 'L'}</span> },
    { key: 'costVnd', header: 'Chi phí (đ)', align: 'right', render: (r) => `${Number(r.costVnd || 0).toLocaleString('vi-VN')} đ` },
    { key: 'alertStatus', header: 'Cảnh báo ĐK/BD', render: (r) => <StatusBadge value={r.alertStatus} /> },
    { key: 'note', header: 'Ghi chú' }
  ];

  const assignColumns: ColumnDef<any>[] = [
    { key: 'assignmentNo', header: 'Mã phân công', render: (r) => <strong className="mono">{r.assignmentNo}</strong> },
    { key: 'fleetCode', header: 'Đội xe' },
    { key: 'vin', header: 'VIN', render: (r) => <span className="mono">{r.vin}</span> },
    { key: 'driverName', header: 'Tài xế / SĐT', render: (r) => `${r.driverName} · ${r.driverPhone || '—'}` },
    { key: 'routeName', header: 'Tuyến vận hành' },
    { key: 'startOdoKm', header: 'ODO Giao → Hiện tại', align: 'right', render: (r) => `${Number(r.startOdoKm).toLocaleString('vi-VN')} → ${Number(r.currentOdoKm).toLocaleString('vi-VN')} km` },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: '_actions',
      header: 'Thao tác',
      render: (r) => r.status === 'Active' ? (
        <button type="button" className="btn ok xs" onClick={() => void completeAssign(r.assignmentNo, r.currentOdoKm)}>Thu hồi / Chốt ca</button>
      ) : null
    }
  ];

  const schedColumns: ColumnDef<any>[] = [
    { key: 'scheduleNo', header: 'Mã Lịch BD', render: (r) => <strong className="mono">{r.scheduleNo}</strong> },
    { key: 'vin', header: 'Số khung VIN', render: (r) => <span className="mono">{r.vin}</span> },
    { key: 'servicePackageName', header: 'Gói bảo dưỡng / Plan', render: (r) => <div>{r.servicePackageName}<div className="mono" style={{ fontSize: 11, color: '#64748b' }}>{r.planCode}</div></div>, exportValue: (r) => r.servicePackageName },
    { key: 'targetOdoKm', header: 'Mốc km', align: 'right', render: (r) => `${Number(r.targetOdoKm || 0).toLocaleString('vi-VN')} km` },
    { key: 'targetDate', header: 'Ngày dự kiến', render: (r) => new Date(r.targetDate).toLocaleDateString('vi-VN'), exportValue: (r) => new Date(r.targetDate).toLocaleDateString('vi-VN') },
    { key: 'estimatedCostVnd', header: 'Dự toán / Thực tế', align: 'right', render: (r) => `${Number(r.actualCostVnd ?? r.estimatedCostVnd ?? 0).toLocaleString('vi-VN')} đ` },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: '_actions',
      header: 'Xác nhận',
      render: (r) => r.status !== 'Completed' ? (
        <button type="button" className="btn ok xs" onClick={() => void completeSched(r.scheduleNo, r.targetOdoKm, r.estimatedCostVnd)}>Hoàn tất BD</button>
      ) : null
    }
  ];

  const historyColumns: ColumnDef<any>[] = [
    { key: 'vin', header: 'Số khung VIN', render: (r) => <strong className="mono">{r.vin}</strong> },
    { key: 'ownerName', header: 'Chủ sở hữu', render: (r) => <div>{r.ownerName}<div className="mono" style={{ fontSize: 11, color: '#64748b' }}>{r.identityOrTaxNo || r.ownerPhone || ''}</div></div>, exportValue: (r) => r.ownerName },
    { key: 'ownerType', header: 'Loại hình' },
    { key: 'plateNo', header: 'Biển số', render: (r) => <span className="mono">{r.plateNo || '—'}</span> },
    { key: 'plateStatus', header: 'Trạng thái Biển TT79', render: (r) => <StatusBadge value={r.plateStatus} /> },
    { key: 'acquiredAt', header: 'Ngày nhận → Chuyển', render: (r) => `${new Date(r.acquiredAt).toLocaleDateString('vi-VN')}${r.transferredAt ? ' → ' + new Date(r.transferredAt).toLocaleDateString('vi-VN') : ' (Hiện tại)'}`, exportValue: (r) => new Date(r.acquiredAt).toLocaleDateString('vi-VN') },
    { key: 'note', header: 'Ghi chú TT79/TT47' }
  ];

  const overdueCount = rows.filter((r) => r.alertStatus === 'Overdue').length;
  const dueSoonCount = rows.filter((r) => r.alertStatus === 'DueSoon').length;

  return (
    <div>
      <div className="mv-kpis">
        <div className="mv-kpi"><div className="mv-kpi-label">Nhật ký Telemetry Đội xe</div><div className="mv-kpi-val">{rows.length}</div><div className="mv-kpi-sub">Kiểm soát ODO đơn điệu (chống tua công-tơ-mét)</div></div>
        <div className="mv-kpi"><div className="mv-kpi-label">Sắp đến hạn Bảo dưỡng / ĐK</div><div className="mv-kpi-val" style={{ color: 'var(--warn)' }}>{dueSoonCount}</div><div className="mv-kpi-sub">Cảnh báo trước 500 km hoặc 30 ngày</div></div>
        <div className="mv-kpi"><div className="mv-kpi-label">Quá hạn Đăng kiểm (Overdue)</div><div className="mv-kpi-val" style={{ color: 'var(--err)' }}>{overdueCount}</div><div className="mv-kpi-sub">Tuân thủ TT47/2024 &amp; Biển định danh TT79/2024</div></div>
      </div>

      <div className="mv-card" style={{ display: 'flex', gap: 8, padding: '10px 14px', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className={`btn ${tab === 'telemetry' ? '' : 'outline'}`} onClick={() => setTab('telemetry')}>Telemetry ODO/EV ({rows.length})</button>
          <button type="button" className={`btn ${tab === 'assignments' ? '' : 'outline'}`} onClick={() => setTab('assignments')}>Phân công Đội xe ({assignments.length})</button>
          <button type="button" className={`btn ${tab === 'maintenance' ? '' : 'outline'}`} onClick={() => setTab('maintenance')}>Lịch Bảo dưỡng ({schedules.length})</button>
          <button type="button" className={`btn ${tab === 'compliance' ? '' : 'outline'}`} onClick={() => setTab('compliance')}>Sang tên TT79 &amp; Đăng kiểm ({compliance.histories.length})</button>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn outline" onClick={() => setRegOpen(true)}><FileCheck2 size={14} /> Đăng kiểm &amp; eTax</button>
          <button type="button" className="btn teal" onClick={() => setTransferOpen(true)}><RefreshCw size={14} /> Sang tên TT79</button>
        </div>
      </div>

      {tab === 'telemetry' && (
        <DataTable title="Theo dõi Telemetry ODO, Nhiên liệu & SOH Pin EV" rows={rows} columns={telemetryColumns} loading={loading} searchPlaceholder="Tìm VIN, biển số, tài xế, tuyến..." onCreate={() => setLogOpen(true)} createLabel="+ Ghi nhật ký ODO / EV" />
      )}
      {tab === 'assignments' && (
        <DataTable title="Phân công Tài xế & Vận hành Đội xe Doanh nghiệp" rows={assignments} columns={assignColumns} loading={loading} searchPlaceholder="Tìm mã đội, VIN, tài xế..." onCreate={() => setAssignOpen(true)} createLabel="+ Phân công Xe" />
      )}
      {tab === 'maintenance' && (
        <DataTable title="Lịch Bảo dưỡng Định kỳ theo km & Thời gian" rows={schedules} columns={schedColumns} loading={loading} searchPlaceholder="Tìm VIN, gói bảo dưỡng..." onCreate={() => setSchedOpen(true)} createLabel="+ Lập lịch Bảo dưỡng" />
      )}
      {tab === 'compliance' && (
        <DataTable title="Lịch sử Chủ sở hữu & Biển số Định danh 5 năm (Thông tư 79/2024)" rows={compliance.histories} columns={historyColumns} loading={loading} searchPlaceholder="Tìm VIN, chủ xe, biển số..." onCreate={() => setTransferOpen(true)} createLabel="+ Sang tên Chủ xe" />
      )}

      <Modal open={logOpen} wide title="Ghi nhật ký Telemetry ODO / Nhiên liệu / Bảo dưỡng" onClose={() => setLogOpen(false)}>
        <form onSubmit={handleLogSubmit} className="mv-form-grid">
          <div className="mv-field">
            <label>Số khung VIN *</label>
            <select className="mv-select mono" value={form.vin} onChange={(e) => setForm({ ...form, vin: e.target.value })}>
              {vehicles.length > 0
                ? vehicles.map((v) => <option key={v.vin} value={v.vin}>{v.vin} — {v.model} (ODO: {v.currentOdoKm} km)</option>)
                : <option value={form.vin || ''}>{form.vin || '-- Chưa có xe --'}</option>}
            </select>
          </div>
          <div className="mv-field">
            <label>Loại nhật ký</label>
            <select className="mv-select" value={form.logType} onChange={(e) => setForm({ ...form, logType: e.target.value })}>
              <option value="OdoFuel">OdoFuel (Nhật ký ODO &amp; Nhiên liệu/Sạc EV)</option>
              <option value="Maintenance">Maintenance (Bảo dưỡng định kỳ)</option>
              <option value="Inspection">Inspection (Đăng kiểm / Phí đường bộ)</option>
            </select>
          </div>
          <div className="mv-field"><label>ODO mới (km) *</label><input className="mv-input" type="number" required value={form.odoKm} onChange={(e) => setForm({ ...form, odoKm: e.target.value })} /></div>
          <div className="mv-field"><label>Nhiên liệu (L) / Điện (kWh)</label><input className="mv-input" type="number" step="0.1" value={form.fuelOrKwh} onChange={(e) => setForm({ ...form, fuelOrKwh: e.target.value })} /></div>
          <div className="mv-field"><label>SOH Pin cao áp (%)</label><input className="mv-input" type="number" step="0.1" value={form.batterySohPct} onChange={(e) => setForm({ ...form, batterySohPct: e.target.value })} /></div>
          <div className="mv-field"><label>Chi phí phát sinh (VND)</label><input className="mv-input" type="number" value={form.costVnd} onChange={(e) => setForm({ ...form, costVnd: e.target.value })} /></div>
          <div className="mv-field"><label>Tài xế</label><input className="mv-input" value={form.driverName} onChange={(e) => setForm({ ...form, driverName: e.target.value })} /></div>
          <div className="mv-field"><label>Tuyến đường</label><input className="mv-input" value={form.routeName} onChange={(e) => setForm({ ...form, routeName: e.target.value })} /></div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}><button type="button" className="btn outline" onClick={() => setLogOpen(false)}>Hủy</button><button type="submit" className="btn">Lưu Telemetry</button></div>
        </form>
      </Modal>

      <Modal open={regOpen} title="Cập nhật Biển Định danh (TT79) & Đăng kiểm (TT47/2024)" onClose={() => setRegOpen(false)}>
        <form onSubmit={handleRegSubmit} className="mv-form-grid">
          <div className="mv-field" style={{ gridColumn: '1 / -1' }}>
            <label>Số khung VIN *</label>
            <select className="mv-select mono" value={regForm.vin} onChange={(e) => setRegForm({ ...regForm, vin: e.target.value })}>
              {vehicles.length > 0
                ? vehicles.map((v) => <option key={v.vin} value={v.vin}>{v.vin} — {v.model} ({v.plateNo || 'Chưa biển'})</option>)
                : <option value={regForm.vin || ''}>{regForm.vin || '-- Chưa có xe --'}</option>}
            </select>
          </div>
          <div className="mv-field"><label>Mã hồ sơ Trước bạ eTax</label><input className="mv-input mono" value={regForm.registrationTaxRef} onChange={(e) => setRegForm({ ...regForm, registrationTaxRef: e.target.value })} /></div>
          <div className="mv-field"><label>Biển số định danh</label><input className="mv-input mono" value={regForm.plateNo} onChange={(e) => setRegForm({ ...regForm, plateNo: e.target.value })} /></div>
          <div className="mv-field"><label>Hết hạn Đăng kiểm</label><input className="mv-input" type="date" value={regForm.inspectionExpiry} onChange={(e) => setRegForm({ ...regForm, inspectionExpiry: e.target.value })} /></div>
          <div className="mv-field"><label>Hết hạn BH TNDS</label><input className="mv-input" type="date" value={regForm.insuranceExpiry} onChange={(e) => setRegForm({ ...regForm, insuranceExpiry: e.target.value })} /></div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}><button type="button" className="btn outline" onClick={() => setRegOpen(false)}>Hủy</button><button type="submit" className="btn ok">Lưu hồ sơ Pháp lý</button></div>
        </form>
      </Modal>

      <Modal open={transferOpen} wide title="Sang tên Chủ xe & Xử lý Biển Định danh TT79/2024" onClose={() => setTransferOpen(false)}>
        <form onSubmit={handleTransferSubmit} className="mv-form-grid">
          <div className="mv-field" style={{ gridColumn: '1 / -1' }}>
            <label>Số khung VIN (xe đã bàn giao) *</label>
            <select className="mv-select mono" value={transferForm.vin} onChange={(e) => setTransferForm({ ...transferForm, vin: e.target.value })}>
              {vehicles.filter((v) => v.status === 'Delivered').length > 0
                ? vehicles.filter((v) => v.status === 'Delivered').map((v) => <option key={v.vin} value={v.vin}>{v.vin} — {v.ownerName || 'Chưa chủ'} ({v.plateNo || 'Chưa biển'})</option>)
                : <option value={transferForm.vin || ''}>{transferForm.vin || '-- Chưa có xe đã bàn giao --'}</option>}
            </select>
          </div>
          <div className="mv-field"><label>Tên chủ sở hữu mới *</label><input className="mv-input" required value={transferForm.newOwnerName} onChange={(e) => setTransferForm({ ...transferForm, newOwnerName: e.target.value })} /></div>
          <div className="mv-field"><label>CCCD / MST chủ mới</label><input className="mv-input mono" value={transferForm.newOwnerIdentityOrTaxNo} onChange={(e) => setTransferForm({ ...transferForm, newOwnerIdentityOrTaxNo: e.target.value })} /></div>
          <div className="mv-field"><label>Số ĐT chủ mới</label><input className="mv-input" value={transferForm.newOwnerPhone} onChange={(e) => setTransferForm({ ...transferForm, newOwnerPhone: e.target.value })} /></div>
          <div className="mv-field"><label>Biển số định danh mới</label><input className="mv-input mono" value={transferForm.newPlateNo} onChange={(e) => setTransferForm({ ...transferForm, newPlateNo: e.target.value })} placeholder="30L-999.88" /></div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={{ fontSize: 13 }}><input type="checkbox" checked={transferForm.isAuctionPlate} onChange={(e) => setTransferForm({ ...transferForm, isAuctionPlate: e.target.checked })} /> Biển số trúng đấu giá (chuyển kèm xe thay vì thu hồi 5 năm)</label>
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}><button type="button" className="btn outline" onClick={() => setTransferOpen(false)}>Hủy</button><button type="submit" className="btn teal">Xác nhận Sang tên</button></div>
        </form>
      </Modal>

      <Modal open={assignOpen} title="Phân công Tài xế / Vận hành Đội xe" onClose={() => setAssignOpen(false)}>
        <form onSubmit={handleAssignSubmit} className="mv-form-grid">
          <div className="mv-field">
            <label>Đội xe</label>
            <select className="mv-select" value={assignForm.fleetCode} onChange={(e) => setAssignForm({ ...assignForm, fleetCode: e.target.value })}>
              {fleets.length > 0 ? fleets.map((f) => <option key={f.fleetCode} value={f.fleetCode}>{f.fleetCode} — {f.fleetName}</option>) : <option value="FLT-ANPHAT">FLT-ANPHAT</option>}
            </select>
          </div>
          <div className="mv-field">
            <label>Xe (VIN)</label>
            <select className="mv-select mono" value={assignForm.vin} onChange={(e) => setAssignForm({ ...assignForm, vin: e.target.value })}>
              {vehicles.length > 0
                ? vehicles.map((v) => <option key={v.vin} value={v.vin}>{v.vin} — {v.model}</option>)
                : <option value={assignForm.vin || ''}>{assignForm.vin || '-- Chưa có xe --'}</option>}
            </select>
          </div>
          <div className="mv-field"><label>Tài xế *</label><input className="mv-input" required value={assignForm.driverName} onChange={(e) => setAssignForm({ ...assignForm, driverName: e.target.value })} /></div>
          <div className="mv-field"><label>Tuyến đường</label><input className="mv-input" value={assignForm.routeName} onChange={(e) => setAssignForm({ ...assignForm, routeName: e.target.value })} /></div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}><button type="button" className="btn outline" onClick={() => setAssignOpen(false)}>Hủy</button><button type="submit" className="btn">Lưu phân công</button></div>
        </form>
      </Modal>

      <Modal open={schedOpen} title="Lập Lịch Bảo dưỡng Định kỳ" onClose={() => setSchedOpen(false)}>
        <form onSubmit={handleSchedSubmit} className="mv-form-grid">
          <div className="mv-field">
            <label>Số khung VIN *</label>
            <select className="mv-select mono" value={schedForm.vin} onChange={(e) => setSchedForm({ ...schedForm, vin: e.target.value })}>
              {vehicles.length > 0
                ? vehicles.map((v) => <option key={v.vin} value={v.vin}>{v.vin} — {v.model} ({v.currentOdoKm} km)</option>)
                : <option value={schedForm.vin || ''}>{schedForm.vin || '-- Chưa có xe --'}</option>}
            </select>
          </div>
          <div className="mv-field">
            <label>Định mức Bảo dưỡng</label>
            <select className="mv-select" value={schedForm.planCode} onChange={(e) => setSchedForm({ ...schedForm, planCode: e.target.value })}>
              {plans.length > 0 ? plans.map((p) => <option key={p.planCode} value={p.planCode}>{p.planCode} — {p.servicePackageName}</option>) : <option value="MP-ICE-10K">MP-ICE-10K</option>}
            </select>
          </div>
          <div className="mv-field"><label>Mốc ODO (để trống = tự tính)</label><input className="mv-input" type="number" value={schedForm.targetOdoKm} onChange={(e) => setSchedForm({ ...schedForm, targetOdoKm: e.target.value })} /></div>
          <div className="mv-field"><label>Ngày dự kiến</label><input className="mv-input" type="date" value={schedForm.targetDate} onChange={(e) => setSchedForm({ ...schedForm, targetDate: e.target.value })} /></div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}><button type="button" className="btn outline" onClick={() => setSchedOpen(false)}>Hủy</button><button type="submit" className="btn">Tạo lịch BD</button></div>
        </form>
      </Modal>
    </div>
  );
}
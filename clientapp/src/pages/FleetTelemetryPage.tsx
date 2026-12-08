import React, { useCallback, useEffect, useState } from 'react';
import { FileCheck2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { Modal, StatusBadge } from '../components/UiPrimitives';

export function FleetTelemetryPage() {
  const { notify } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [logOpen, setLogOpen] = useState(false);
  const [form, setForm] = useState({
    vin: 'KMHCT41DBRU000005',
    driverName: 'Nguyễn Văn Hùng',
    routeName: 'Hà Nội – Hải Phòng',
    odoKm: '5500',
    fuelOrKwh: '40',
    batterySohPct: '',
    costVnd: '1200000',
    logType: 'OdoFuel',
    nextInspectionDate: '',
    note: ''
  });

  const [regOpen, setRegOpen] = useState(false);
  const [regForm, setRegForm] = useState({
    vin: 'KMHCT41DBRU000005',
    registrationTaxRef: 'ETAX-2026-88912',
    plateNo: '30K-688.88',
    inspectionExpiry: '2029-03-01',
    insuranceExpiry: '2027-03-01',
    note: 'Miễn kiểm định lần đầu 36 tháng theo TT47/2024'
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, vRes] = await Promise.all([
        apiFetch('/api/v1/fleet/telemetry'),
        apiFetch('/api/vehicles')
      ]);
      setRows(tRes.items || []);
      setVehicles(vRes.items || []);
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
          vin: form.vin,
          driverName: form.driverName || null,
          routeName: form.routeName || null,
          odoKm: Number(form.odoKm),
          fuelOrKwh: Number(form.fuelOrKwh || 0),
          batterySohPct: form.batterySohPct ? Number(form.batterySohPct) : null,
          costVnd: Number(form.costVnd || 0),
          logType: form.logType,
          nextInspectionDate: form.nextInspectionDate || null,
          note: form.note || null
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
          registrationTaxRef: regForm.registrationTaxRef,
          plateNo: regForm.plateNo,
          inspectionExpiry: regForm.inspectionExpiry || null,
          insuranceExpiry: regForm.insuranceExpiry || null,
          note: regForm.note
        }
      });
      notify(true, `Đã cập nhật Hồ sơ Biển số & Đăng kiểm cho ${regForm.vin}`);
      setRegOpen(false);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const columns: ColumnDef<any>[] = [
    { key: 'loggedAt', header: 'Thời gian', render: (r) => new Date(r.loggedAt).toLocaleDateString('vi-VN'), exportValue: (r) => new Date(r.loggedAt).toLocaleDateString('vi-VN') },
    { key: 'vin', header: 'Số khung VIN / Biển số', render: (r) => <div><strong className="mono">{r.vin}</strong><div className="mono" style={{ fontSize: 11.5, color: '#0f766e' }}>{r.plateNo || '—'}</div></div>, exportValue: (r) => `${r.vin} ${r.plateNo || ''}` },
    { key: 'logType', header: 'Phân loại', render: (r) => <StatusBadge value={r.logType} /> },
    { key: 'driverName', header: 'Tài xế / Tuyến', render: (r) => <div>{r.driverName || '—'}<div style={{ fontSize: 11.5, color: '#64748b' }}>{r.routeName || ''}</div></div>, exportValue: (r) => `${r.driverName || ''} ${r.routeName || ''}` },
    { key: 'odoKm', header: 'ODO (km)', align: 'right', render: (r) => <strong className="tnum">{Number(r.odoKm || 0).toLocaleString('vi-VN')}</strong> },
    { key: 'fuelOrKwh', header: 'NL / Pin SOH%', render: (r) => <span>{r.fuelOrKwh} {r.batterySohPct != null ? `· SOH ${r.batterySohPct}%` : 'L'}</span> },
    { key: 'costVnd', header: 'Chi phí (đ)', align: 'right', render: (r) => `${Number(r.costVnd || 0).toLocaleString('vi-VN')} đ` },
    { key: 'alertStatus', header: 'Cảnh báo ĐK/BD', render: (r) => <StatusBadge value={r.alertStatus} /> },
    { key: 'note', header: 'Ghi chú' }
  ];

  const overdueCount = rows.filter((r) => r.alertStatus === 'Overdue').length;
  const dueSoonCount = rows.filter((r) => r.alertStatus === 'DueSoon').length;

  return (
    <div>
      <div className="mv-kpis">
        <div className="mv-kpi">
          <div className="mv-kpi-label">Nhật ký Telemetry Đội xe</div>
          <div className="mv-kpi-val">{rows.length}</div>
          <div className="mv-kpi-sub">Kiểm soát ODO đơn điệu (chống tua công-tơ-mét)</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Sắp đến hạn Bảo dưỡng / ĐK</div>
          <div className="mv-kpi-val" style={{ color: 'var(--warn)' }}>{dueSoonCount}</div>
          <div className="mv-kpi-sub">Ngưỡng cảnh báo trước 500 km hoặc 30 ngày</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Quá hạn Đăng kiểm (Overdue)</div>
          <div className="mv-kpi-val" style={{ color: 'var(--err)' }}>{overdueCount}</div>
          <div className="mv-kpi-sub">Cảnh báo tuân thủ TT47/2024/TT-BGTVT</div>
        </div>
      </div>

      <DataTable
        title="Theo dõi Đội xe, Telemetry ODO/Pin EV, Bảo dưỡng & Đăng kiểm VN 2026"
        rows={rows}
        columns={columns}
        loading={loading}
        searchPlaceholder="Tìm VIN, biển số, tài xế, tuyến..."
        onCreate={() => setLogOpen(true)}
        createLabel="+ Ghi nhật ký ODO / Bảo dưỡng"
        extraFilters={
          <button type="button" className="btn outline" onClick={() => setRegOpen(true)}>
            <FileCheck2 size={14} /> Cập nhật Biển định danh &amp; Đăng kiểm
          </button>
        }
      />

      <Modal open={logOpen} wide title="Ghi nhật ký Telemetry ODO / Nhiên liệu / Bảo dưỡng" onClose={() => setLogOpen(false)}>
        <form onSubmit={handleLogSubmit} className="mv-form-grid">
          <div className="mv-field">
            <label>Số khung VIN *</label>
            <select className="mv-select mono" value={form.vin} onChange={(e) => setForm({ ...form, vin: e.target.value })}>
              {vehicles.map((v) => (
                <option key={v.vin} value={v.vin}>{v.vin} — {v.model} (ODO: {v.currentOdoKm} km)</option>
              ))}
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
          <div className="mv-field">
            <label>ODO mới (km) — phải &gt;= ODO hiện tại *</label>
            <input className="mv-input" type="number" required value={form.odoKm} onChange={(e) => setForm({ ...form, odoKm: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Nhiên liệu (Lít) hoặc Điện (kWh)</label>
            <input className="mv-input" type="number" step="0.1" value={form.fuelOrKwh} onChange={(e) => setForm({ ...form, fuelOrKwh: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>SOH Pin cao áp (%) — cho EV/HEV</label>
            <input className="mv-input" type="number" step="0.1" value={form.batterySohPct} onChange={(e) => setForm({ ...form, batterySohPct: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Chi phí phát sinh (VND)</label>
            <input className="mv-input" type="number" value={form.costVnd} onChange={(e) => setForm({ ...form, costVnd: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Tài xế</label>
            <input className="mv-input" value={form.driverName} onChange={(e) => setForm({ ...form, driverName: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Tuyến đường</label>
            <input className="mv-input" value={form.routeName} onChange={(e) => setForm({ ...form, routeName: e.target.value })} />
          </div>
          <div className="mv-field" style={{ gridColumn: '1 / -1' }}>
            <label>Ghi chú</label>
            <input className="mv-input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setLogOpen(false)}>Hủy</button>
            <button type="submit" className="btn">Lưu Telemetry</button>
          </div>
        </form>
      </Modal>

      <Modal open={regOpen} title="Cập nhật Biển số Định danh (TT79) & Đăng kiểm (TT47/2024)" onClose={() => setRegOpen(false)}>
        <form onSubmit={handleRegSubmit} className="mv-form-grid">
          <div className="mv-field" style={{ gridColumn: '1 / -1' }}>
            <label>Số khung VIN *</label>
            <select className="mv-select mono" value={regForm.vin} onChange={(e) => setRegForm({ ...regForm, vin: e.target.value })}>
              {vehicles.map((v) => (
                <option key={v.vin} value={v.vin}>{v.vin} — {v.model} ({v.plateNo || 'Chưa biển'})</option>
              ))}
            </select>
          </div>
          <div className="mv-field">
            <label>Mã hồ sơ Trước bạ eTax</label>
            <input className="mv-input mono" value={regForm.registrationTaxRef} onChange={(e) => setRegForm({ ...regForm, registrationTaxRef: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Biển số định danh</label>
            <input className="mv-input mono" value={regForm.plateNo} onChange={(e) => setRegForm({ ...regForm, plateNo: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Ngày hết hạn Đăng kiểm</label>
            <input className="mv-input" type="date" value={regForm.inspectionExpiry} onChange={(e) => setRegForm({ ...regForm, inspectionExpiry: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Ngày hết hạn BH TNDS</label>
            <input className="mv-input" type="date" value={regForm.insuranceExpiry} onChange={(e) => setRegForm({ ...regForm, insuranceExpiry: e.target.value })} />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setRegOpen(false)}>Hủy</button>
            <button type="submit" className="btn ok">Lưu hồ sơ Pháp lý</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

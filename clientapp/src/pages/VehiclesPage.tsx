import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, FileText } from 'lucide-react';
import { apiFetch, downloadExport } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { Modal, StatusBadge } from '../components/UiPrimitives';
import { VehicleMediaInputs, VehicleThumbnail, splitMediaList } from '../utils/mediaUtils';

export function VehiclesPage() {
  const { notify } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<any[]>([]);
  const [dealers, setDealers] = useState<any[]>([]);
  const [storages, setStorages] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [dealerFilter, setDealerFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ vin: '', model: '', specCode: 'ACC-SPE', storageCode: 'KHO-NB01', color: 'Trắng', engineNo: '', modelYear: 2026, imageUrl: '', videoUrl: '', pdfUrl: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (dealerFilter) params.set('dealer', dealerFilter);
      const [vRes, dRes, sRes] = await Promise.all([
        apiFetch(`/api/vehicles?${params.toString()}`),
        apiFetch('/api/v1/masters/dealers?pageSize=50').catch(() => ({ items: [] })),
        apiFetch('/api/v1/masters/storages?pageSize=50').catch(() => ({ items: [] }))
      ]);
      setRows(vRes.items || []);
      setDealers(dRes.items || []);
      setStorages(sRes.items || []);
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, dealerFilter, notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openDossierPage = (vin: string) => {
    navigate(`/vehicles/${encodeURIComponent(vin)}`);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const newVin = form.vin.trim().toUpperCase();
      await apiFetch('/api/vehicles', { method: 'POST', body: form });
      notify(true, `Đã nhập xe VIN ${newVin} vào kho.`);
      setCreateOpen(false);
      setForm({ vin: '', model: '', specCode: 'ACC-SPE', storageCode: 'KHO-NB01', color: 'Trắng', engineNo: '', modelYear: 2026, imageUrl: '', videoUrl: '', pdfUrl: '' });
      navigate(`/vehicles/${encodeURIComponent(newVin)}`);
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const columns: ColumnDef<any>[] = [
    {
      key: 'imageUrl',
      header: 'Ảnh xe',
      render: (r) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <VehicleThumbnail
            src={r.imageUrl}
            model={r.model}
            color={r.color}
            vin={r.vin}
            width={56}
            height={38}
            onClick={() => openDossierPage(r.vin)}
          />
          {(splitMediaList(r.videoUrl).length > 0 || splitMediaList(r.pdfUrl).length > 0) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 10, color: '#0f766e', fontWeight: 700 }}>
              {splitMediaList(r.videoUrl).length > 0 && <span>Video</span>}
              {splitMediaList(r.pdfUrl).length > 0 && <span>PDF</span>}
            </div>
          )}
        </div>
      ),
      exportValue: (r) => r.imageUrl || ''
    },
    {
      key: 'vin',
      header: 'Số khung VIN',
      render: (r) => (
        <button type="button" className="mv-code-link mono" onClick={() => openDossierPage(r.vin)}>
          {r.vin}
        </button>
      )
    },
    { key: 'model', header: 'Dòng xe / Phiên bản', render: (r) => <div><strong>{r.model}</strong><div style={{ fontSize: 11.5, color: '#64748b' }}>{r.specCode || 'STD'} · {r.fuelType || 'ICE'}</div></div>, exportValue: (r) => `${r.model} (${r.specCode || 'STD'})` },
    { key: 'color', header: 'Màu / Năm', render: (r) => `${r.color || '—'} · ${r.modelYear || '—'}`, exportValue: (r) => `${r.color || ''} ${r.modelYear || ''}` },
    { key: 'storageCode', header: 'Kho bãi' },
    { key: 'pdiStatus', header: 'PDI', render: (r) => <StatusBadge value={r.pdiStatus} /> },
    { key: 'lifecycleStage', header: 'Giai đoạn Vòng đời', render: (r) => <StatusBadge value={r.lifecycleStage || r.status} /> },
    { key: 'currentOdoKm', header: 'ODO (km)', align: 'right', render: (r) => <span className="tnum">{Number(r.currentOdoKm || 0).toLocaleString('vi-VN')}</span> },
    { key: 'dealerCode', header: 'Đại lý' },
    { key: 'plateNo', header: 'Chủ xe / Biển số', render: (r) => <div>{r.ownerName || '—'}<div className="mono" style={{ fontSize: 11.5, color: '#0f766e' }}>{r.plateNo || ''}</div></div>, exportValue: (r) => `${r.ownerName || ''} ${r.plateNo || ''}` },
    {
      key: '_actions',
      header: 'Thao tác',
      render: (r) => (
        <div style={{ display: 'flex', gap: 5 }}>
          <button type="button" className="btn xs" onClick={() => openDossierPage(r.vin)}>
            <Eye size={12} /> Xem chi tiết
          </button>
          <button
            type="button"
            className="btn outline xs"
            onClick={() =>
              void downloadExport(`/api/v1/export/vehicles/${encodeURIComponent(r.vin)}/dossier.pdf`, `ly-lich-${r.vin}.pdf`).then(
                () => notify(true, `Đã tải lý lịch ${r.vin}.pdf`),
                (e) => notify(false, e.message)
              )
            }
          >
            <FileText size={12} /> PDF
          </button>
        </div>
      )
    }
  ];

  return (
    <div>
      <DataTable
        title="Hồ sơ Xe theo Số khung VIN & Máy trạng thái Vòng đời"
        rows={rows}
        columns={columns}
        loading={loading}
        searchPlaceholder="Tìm VIN, Model, Số máy, Biển số..."
        onCreate={() => setCreateOpen(true)}
        createLabel="+ Nhập xe mới"
        excelUrl="/api/v1/export/vehicles.xlsx"
        pdfUrl="/api/v1/export/vehicles.pdf"
        onRowDoubleClick={(r) => openDossierPage(r.vin)}
        extraFilters={
          <>
            <select className="mv-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">Tất cả trạng thái</option>
              <option value="InStock">Trong kho (InStock)</option>
              <option value="Allocated">Đã phân bổ (Allocated)</option>
              <option value="OnDelivery">Đang giao (OnDelivery)</option>
              <option value="Delivered">Đã bàn giao (Delivered)</option>
            </select>
            <select className="mv-select" value={dealerFilter} onChange={(e) => setDealerFilter(e.target.value)}>
              <option value="">Tất cả đại lý</option>
              {dealers.map((d) => (
                <option key={d.dealerCode} value={d.dealerCode}>{d.dealerCode} — {d.dealerName}</option>
              ))}
            </select>
          </>
        }
      />

      <Modal open={createOpen} title="Nhập hồ sơ Xe mới theo Số khung VIN" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="mv-form-grid">
          <div className="mv-field">
            <label>Số khung VIN *</label>
            <input className="mv-input mono" required value={form.vin} onChange={(e) => setForm({ ...form, vin: e.target.value })} placeholder="KMHCT41DBRU000099" />
          </div>
          <div className="mv-field">
            <label>Dòng xe (Model) *</label>
            <input className="mv-input" required value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder="Santa Fe 2.5 Calligraphy" />
          </div>
          <div className="mv-field">
            <label>Mã phiên bản</label>
            <input className="mv-input" value={form.specCode} onChange={(e) => setForm({ ...form, specCode: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Kho bãi tiếp nhận</label>
            <select className="mv-select" value={form.storageCode} onChange={(e) => setForm({ ...form, storageCode: e.target.value })}>
              {storages.length > 0 ? storages.map((s) => <option key={s.storageCode} value={s.storageCode}>{s.storageCode} — {s.storageName}</option>) : <option value="KHO-NB01">KHO-NB01</option>}
            </select>
          </div>
          <div className="mv-field">
            <label>Màu sắc</label>
            <input className="mv-input" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Số máy</label>
            <input className="mv-input mono" value={form.engineNo} onChange={(e) => setForm({ ...form, engineNo: e.target.value })} />
          </div>
          <div className="mv-field" style={{ gridColumn: '1 / -1' }}>
            <VehicleMediaInputs
              imageUrl={form.imageUrl}
              videoUrl={form.videoUrl}
              pdfUrl={form.pdfUrl}
              ownerId={form.vin}
              model={form.model}
              color={form.color}
              onChangeImage={(val) => setForm((prev) => ({ ...prev, imageUrl: val }))}
              onChangeVideo={(val) => setForm((prev) => ({ ...prev, videoUrl: val }))}
              onChangePdf={(val) => setForm((prev) => ({ ...prev, pdfUrl: val }))}
            />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <button type="button" className="btn outline" onClick={() => setCreateOpen(false)}>Hủy</button>
            <button type="submit" className="btn">Lưu hồ sơ VIN</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

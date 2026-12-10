import React, { useCallback, useEffect, useState } from 'react';
import { FileText, GitCommitHorizontal } from 'lucide-react';
import { apiFetch, downloadExport, getAccessToken, getTenantApiKey } from '../api/client';
import { VinaAvatar, VinaImageUploader } from '../vinacore-ui/index.js';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { LIFECYCLE_STAGES, LifecycleStepper, Modal, StatusBadge } from '../components/UiPrimitives';

export function VehiclesPage() {
  const { notify } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [dealers, setDealers] = useState<any[]>([]);
  const [storages, setStorages] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [dealerFilter, setDealerFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ vin: '', model: '', specCode: 'ACC-SPE', storageCode: 'KHO-NB01', color: 'Trắng', engineNo: '', modelYear: 2026, imageUrl: '' });

  const [selectedVin, setSelectedVin] = useState<string | null>(null);
  const [dossier, setDossier] = useState<any>(null);
  const [stageForm, setStageForm] = useState({ targetStage: 'AllocatedToDealer', dealerCode: 'VN001', storageCode: '', plateNo: '', odoKm: '', note: '' });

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

  const openDossier = async (vin: string) => {
    setSelectedVin(vin);
    try {
      const data = await apiFetch(`/api/vehicles/${encodeURIComponent(vin)}/history`);
      setDossier(data);
      setStageForm({
        targetStage: data.lifecycleStage || 'YardIn',
        dealerCode: data.dealerCode || dealers[0]?.dealerCode || 'VN001',
        storageCode: data.storageCode || 'KHO-NB01',
        plateNo: data.plateNo || '',
        odoKm: String(data.currentOdoKm ?? 0),
        note: ''
      });
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/vehicles', { method: 'POST', body: form });
      notify(true, `Đã nhập xe VIN ${form.vin.toUpperCase()} vào kho.`);
      setCreateOpen(false);
      setForm({ vin: '', model: '', specCode: 'ACC-SPE', storageCode: 'KHO-NB01', color: 'Trắng', engineNo: '', modelYear: 2026, imageUrl: '' });
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleTransitionStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVin) return;
    try {
      await apiFetch(`/api/v1/vehicles/${encodeURIComponent(selectedVin)}/lifecycle`, {
        method: 'POST',
        body: {
          targetStage: stageForm.targetStage,
          dealerCode: stageForm.dealerCode || null,
          storageCode: stageForm.storageCode || null,
          plateNo: stageForm.plateNo || null,
          odoKm: stageForm.odoKm ? Number(stageForm.odoKm) : null,
          note: stageForm.note || null
        }
      });
      notify(true, `Đã chuyển trạng thái vòng đời VIN ${selectedVin} -> ${stageForm.targetStage}`);
      await openDossier(selectedVin);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const columns: ColumnDef<any>[] = [
    {
      key: 'imageUrl',
      header: 'Ảnh',
      render: (r) => <VinaAvatar src={r.imageUrl} name={r.model} shape="rounded" size={44} />,
      exportValue: (r) => r.imageUrl || ''
    },
    {
      key: 'vin',
      header: 'Số khung VIN',
      render: (r) => (
        <button type="button" className="btn outline xs mono" onClick={() => void openDossier(r.vin)}>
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
          <button type="button" className="btn xs" onClick={() => void openDossier(r.vin)}>
            <GitCommitHorizontal size={12} /> Vòng đời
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
            <VinaImageUploader
              label="Ảnh xe"
              value={form.imageUrl}
              onChange={(url: string) => setForm({ ...form, imageUrl: url })}
              uploadEndpoint="/api/v1/media/upload"
              ownerType="vin_vehicle"
              ownerId={form.vin}
              headers={{ Authorization: `Bearer ${getAccessToken()}`, 'X-Api-Key': getTenantApiKey() }}
            />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <button type="button" className="btn outline" onClick={() => setCreateOpen(false)}>Hủy</button>
            <button type="submit" className="btn">Lưu hồ sơ VIN</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!selectedVin}
        wide
        title={`Lý lịch & Máy trạng thái Vòng đời — VIN ${selectedVin || ''}`}
        onClose={() => { setSelectedVin(null); setDossier(null); }}
      >
        {dossier && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
                Chuỗi State Machine 11 Giai đoạn Vòng đời VIN:
              </div>
              <LifecycleStepper stage={dossier.lifecycleStage} />
            </div>

            <form onSubmit={handleTransitionStage} className="mv-card" style={{ marginBottom: 0, background: '#f8fafc' }}>
              <div className="mv-card-head">
                <strong style={{ fontSize: 13 }}>Chuyển trạng thái Vòng đời VIN</strong>
                <button
                  type="button"
                  className="btn outline xs"
                  onClick={() => void downloadExport(`/api/v1/export/vehicles/${encodeURIComponent(dossier.vin)}/dossier.pdf`, `ly-lich-${dossier.vin}.pdf`)}
                >
                  <FileText size={13} /> Tải Lý lịch PDF
                </button>
              </div>
              <div className="mv-form-grid">
                <div className="mv-field">
                  <label>Giai đoạn đích</label>
                  <select className="mv-select" value={stageForm.targetStage} onChange={(e) => setStageForm({ ...stageForm, targetStage: e.target.value })}>
                    {LIFECYCLE_STAGES.map((st) => (
                      <option key={st.key} value={st.key}>{st.key} ({st.label})</option>
                    ))}
                  </select>
                </div>
                <div className="mv-field">
                  <label>Đại lý</label>
                  <input className="mv-input" value={stageForm.dealerCode} onChange={(e) => setStageForm({ ...stageForm, dealerCode: e.target.value })} />
                </div>
                <div className="mv-field">
                  <label>Kho bãi</label>
                  <input className="mv-input" value={stageForm.storageCode} onChange={(e) => setStageForm({ ...stageForm, storageCode: e.target.value })} />
                </div>
                <div className="mv-field">
                  <label>ODO hiện tại (km)</label>
                  <input className="mv-input" type="number" value={stageForm.odoKm} onChange={(e) => setStageForm({ ...stageForm, odoKm: e.target.value })} />
                </div>
                <div className="mv-field">
                  <label>Biển số (nếu đã đăng ký)</label>
                  <input className="mv-input mono" value={stageForm.plateNo} onChange={(e) => setStageForm({ ...stageForm, plateNo: e.target.value })} />
                </div>
                <div className="mv-field">
                  <label>Ghi chú chuyển bước</label>
                  <input className="mv-input" value={stageForm.note} onChange={(e) => setStageForm({ ...stageForm, note: e.target.value })} placeholder="Số tờ khai HQ / COC / Ghi chú..." />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
                <button type="submit" className="btn">Xác nhận chuyển giai đoạn</button>
              </div>
            </form>

            <div>
              <strong style={{ fontSize: 13 }}>Timeline Nhật ký Sự kiện ({dossier.history?.length || 0})</strong>
              <div className="mv-table-wrap" style={{ marginTop: 6, maxHeight: 240 }}>
                <table className="mv-table">
                  <thead>
                    <tr>
                      <th>Thời gian</th>
                      <th>Mốc sự kiện</th>
                      <th>ODO</th>
                      <th>Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(dossier.history || []).slice().reverse().map((h: any, i: number) => (
                      <tr key={i}>
                        <td className="mono">{new Date(h.at).toLocaleString('vi-VN')}</td>
                        <td><StatusBadge value={h.kind} /></td>
                        <td className="tnum">{h.odoKm != null ? `${Number(h.odoKm).toLocaleString('vi-VN')} km` : '—'}</td>
                        <td>{h.note || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

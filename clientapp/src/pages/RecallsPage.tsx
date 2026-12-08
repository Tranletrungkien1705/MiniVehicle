import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, Eye, Lock, ShieldAlert, Unlock } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { Modal, StatusBadge } from '../components/UiPrimitives';

export function RecallsPage() {
  const { notify } = useAuth();
  const [tab, setTab] = useState<'stop-sale' | 'campaigns'>('stop-sale');
  const [rows, setRows] = useState<any[]>([]);
  const [stopSaleRows, setStopSaleRows] = useState<any[]>([]);
  const [stopSaleSummary, setStopSaleSummary] = useState<{ total: number; lockedCount: number }>({ total: 0, lockedCount: 0 });
  const [dealers, setDealers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    code: '',
    title: '',
    model: '',
    severity: 'SafetyStopSale',
    vrNoticeNo: '',
    reason: '',
    remedy: '',
    vinsText: ''
  });

  const [detailCampaign, setDetailCampaign] = useState<any>(null);
  const [doneModal, setDoneModal] = useState<{ code: string; vin: string } | null>(null);
  const [doneForm, setDoneForm] = useState({ doneBy: 'VN001', repairOrderNo: '', odoKm: '', technicianName: 'KTV Đại lý', note: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, dRes, ssRes] = await Promise.all([
        apiFetch('/api/recalls'),
        apiFetch('/api/v1/masters/dealers?pageSize=50').catch(() => ({ items: [] })),
        apiFetch('/api/v1/recalls/stop-sale-vins').catch(() => ({ total: 0, lockedCount: 0, items: [] }))
      ]);
      setRows(rRes.items || []);
      setDealers(dRes.items || []);
      setStopSaleRows(ssRes.items || []);
      setStopSaleSummary({ total: ssRes.total || 0, lockedCount: ssRes.lockedCount || 0 });
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCampaign = async (code: string) => {
    try {
      const d = await apiFetch(`/api/recalls/${encodeURIComponent(code)}`);
      setDetailCampaign(d);
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const vins = form.vinsText.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
    try {
      await apiFetch('/api/v1/recalls', {
        method: 'POST',
        body: {
          code: form.code,
          title: form.title,
          model: form.model || null,
          severity: form.severity,
          vrNoticeNo: form.vrNoticeNo || null,
          reason: form.reason || null,
          remedy: form.remedy || null,
          vins: vins.length > 0 ? vins : null
        }
      });
      notify(true, `Đã phát hành chiến dịch triệu hồi ${form.code.toUpperCase()}`);
      setCreateOpen(false);
      setForm({ code: '', title: '', model: '', severity: 'SafetyStopSale', vrNoticeNo: '', reason: '', remedy: '', vinsText: '' });
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const notifyAll = async (code: string) => {
    try {
      const res: any = await apiFetch(`/api/v1/recalls/${encodeURIComponent(code)}/notify`, {
        method: 'POST',
        body: { dealerCode: dealers[0]?.dealerCode || 'VN001' }
      });
      notify(true, `Đã gửi thông báo triệu hồi cho ${res.notified} xe thuộc ${code}`);
      await openCampaign(code);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleMarkDone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doneModal) return;
    try {
      await apiFetch(`/api/v1/recalls/${encodeURIComponent(doneModal.code)}/done`, {
        method: 'POST',
        body: {
          vin: doneModal.vin,
          doneBy: doneForm.doneBy,
          repairOrderNo: doneForm.repairOrderNo || null,
          odoKm: doneForm.odoKm ? Number(doneForm.odoKm) : null,
          technicianName: doneForm.technicianName || null,
          note: doneForm.note || null
        }
      });
      notify(true, `Đã hoàn tất khắc phục Recall cho VIN ${doneModal.vin}`);
      const campCode = doneModal.code;
      setDoneModal(null);
      await openCampaign(campCode);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const columns: ColumnDef<any>[] = [
    { key: 'code', header: 'Mã Chiến dịch', render: (r) => <strong className="mono">{r.code}</strong> },
    { key: 'title', header: 'Nội dung Chiến dịch', render: (r) => <div><strong>{r.title}</strong><div style={{ fontSize: 11.5, color: '#64748b' }}>CV Cục ĐK: {r.vrNoticeNo || '—'} · Model: {r.model || 'Theo danh sách VIN'}</div></div>, exportValue: (r) => `${r.title} (${r.vrNoticeNo || ''})` },
    { key: 'severity', header: 'Mức độ', render: (r) => <StatusBadge value={r.severity || 'ServiceAction'} /> },
    {
      key: 'progress',
      header: 'Tiến độ (Ảnh hưởng → TB → Xong %)',
      render: (r) => {
        const aff = r.affected || 0;
        const pct = aff > 0 ? Math.round(((r.done || 0) * 100) / aff) : 100;
        return (
          <div style={{ minWidth: 165 }}>
            <div style={{ fontSize: 12, marginBottom: 3 }}>
              {aff} xe · Đã TB: {r.notified || 0} · Xong: <strong>{r.done || 0} ({pct}%)</strong>
            </div>
            <div style={{ height: 6, background: '#e2e8f0', borderRadius: 4, overflow: 'hidden' }}>
              <div style={{ width: `${pct}%`, height: '100%', background: pct === 100 ? 'var(--ok)' : 'var(--brand)' }} />
            </div>
          </div>
        );
      },
      exportValue: (r) => `${r.done || 0}/${r.affected || 0}`
    },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: '_actions',
      header: 'Thao tác',
      render: (r) => (
        <div style={{ display: 'flex', gap: 5 }}>
          <button type="button" className="btn xs" onClick={() => void openCampaign(r.code)}>
            <Eye size={12} /> Theo dõi VIN
          </button>
          {r.status === 'Open' && (
            <button type="button" className="btn warn xs" onClick={() => void notifyAll(r.code)}>
              <Bell size={12} /> Thông báo
            </button>
          )}
        </div>
      )
    }
  ];

  const toggleStopSaleLock = async (vin: string, lock: boolean) => {
    const reason = window.prompt(lock ? `Nhập lý do khóa Stop-Sale VIN ${vin}:` : `Nhập lý do mở khóa xuất kho VIN ${vin}:`, lock ? 'Chờ kiểm tra an toàn bổ sung' : 'Đã kiểm soát đạt chuẩn xuất kho');
    if (reason === null) return;
    try {
      await apiFetch(`/api/v1/vehicles/${encodeURIComponent(vin)}/stop-sale-lock`, {
        method: 'POST',
        body: { lock, reason }
      });
      notify(true, lock ? `Đã khóa Stop-Sale VIN ${vin}` : `Đã mở khóa VIN ${vin}`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const stopSaleCols: ColumnDef<any>[] = [
    { key: 'vin', header: 'Số khung VIN', render: (r) => <strong className="mono">{r.vin}</strong> },
    { key: 'model', header: 'Dòng xe / Màu', render: (r) => <div><strong>{r.model}</strong><div style={{ fontSize: 11.5, color: '#64748b' }}>{r.color || '—'} · {r.storageCode || 'Kho'}</div></div>, exportValue: (r) => `${r.model} (${r.color || ''})` },
    { key: 'pdiStatus', header: 'PDI', render: (r) => <StatusBadge value={r.pdiStatus} /> },
    { key: 'status', header: 'Trạng thái Kho', render: (r) => <StatusBadge value={r.status} /> },
    { key: 'lockReason', header: 'Kiểm soát Stop-Sale / Lý do khóa', render: (r) => <span className={`badge ${r.isLocked ? 'err' : 'ok'}`}>{r.lockReason}</span> },
    {
      key: '_lockAct',
      header: 'Khóa / Mở VIN',
      render: (r) => (
        <div style={{ display: 'flex', gap: 5 }}>
          {r.manualLock ? (
            <button type="button" className="btn ok xs" onClick={() => void toggleStopSaleLock(r.vin, false)}>
              <Unlock size={12} /> Mở khóa
            </button>
          ) : (
            <button type="button" className="btn err xs" onClick={() => void toggleStopSaleLock(r.vin, true)}>
              <Lock size={12} /> Khóa VIN
            </button>
          )}
        </div>
      )
    }
  ];

  return (
    <div>
      <div className="mv-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 className="mv-card-title" style={{ fontSize: 16 }}>
            <ShieldAlert size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            B3 · Kiểm soát Recall / Stop-Sale &amp; Khóa VIN trước Xuất kho
          </h2>
          <div style={{ fontSize: 12.5, color: '#64748b' }}>
            Đang khóa: <strong style={{ color: stopSaleSummary.lockedCount > 0 ? 'var(--err)' : 'var(--ok)' }}>{stopSaleSummary.lockedCount}</strong> / {stopSaleSummary.total} xe · Chiến dịch đang mở: {rows.filter((r) => r.status === 'Open').length}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className={`btn sm ${tab === 'stop-sale' ? '' : 'outline'}`} onClick={() => setTab('stop-sale')}>
            1. Kiểm soát &amp; Khóa VIN ({stopSaleSummary.lockedCount} khóa)
          </button>
          <button type="button" className={`btn sm ${tab === 'campaigns' ? '' : 'outline'}`} onClick={() => setTab('campaigns')}>
            2. Chiến dịch Triệu hồi ({rows.length})
          </button>
        </div>
      </div>

      {tab === 'stop-sale' ? (
        <DataTable
          title="Bảng Kiểm soát Stop-Sale, Lỗi PDI & Khóa Xuất kho theo VIN"
          rows={stopSaleRows}
          columns={stopSaleCols}
          loading={loading}
          searchPlaceholder="Tìm VIN, model, kho, lý do khóa..."
        />
      ) : (
        <DataTable
          title="Chiến dịch Triệu hồi & Giám sát Tiến độ (Recall Execution Tracker)"
          rows={rows}
          columns={columns}
          loading={loading}
          searchPlaceholder="Tìm mã chiến dịch, tiêu đề, model..."
          onCreate={() => setCreateOpen(true)}
          createLabel="+ Tạo chiến dịch Triệu hồi"
        />
      )}

      <Modal open={createOpen} wide title="Phát hành Chiến dịch Triệu hồi mới" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="mv-form-grid">
          <div className="mv-field">
            <label>Mã chiến dịch *</label>
            <input className="mv-input mono" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="RC-2026-BRK06" />
          </div>
          <div className="mv-field">
            <label>Mức độ nghiêm trọng</label>
            <select className="mv-select" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
              <option value="SafetyStopSale">SafetyStopSale (Chặn bán an toàn)</option>
              <option value="ServiceAction">ServiceAction (Khuyến nghị kỹ thuật)</option>
            </select>
          </div>
          <div className="mv-field" style={{ gridColumn: '1 / -1' }}>
            <label>Tiêu đề chiến dịch *</label>
            <input className="mv-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Lọc theo Dòng xe (Model)</label>
            <input className="mv-input" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder="Tucson 2.0 Xăng Đặc Biệt" />
          </div>
          <div className="mv-field">
            <label>Số công văn Cục Đăng kiểm VN</label>
            <input className="mv-input mono" value={form.vrNoticeNo} onChange={(e) => setForm({ ...form, vrNoticeNo: e.target.value })} placeholder="CV-DKVN-2026/055" />
          </div>
          <div className="mv-field" style={{ gridColumn: '1 / -1' }}>
            <label>Danh sách VIN chỉ định thêm (nếu có)</label>
            <textarea className="mv-textarea mono" rows={2} value={form.vinsText} onChange={(e) => setForm({ ...form, vinsText: e.target.value })} placeholder="KMHCT41DBRU000001, ..." />
          </div>
          <div className="mv-field">
            <label>Nguyên nhân kỹ thuật</label>
            <input className="mv-input" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Biện pháp khắc phục</label>
            <input className="mv-input" value={form.remedy} onChange={(e) => setForm({ ...form, remedy: e.target.value })} />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setCreateOpen(false)}>Hủy</button>
            <button type="submit" className="btn">Phát hành chiến dịch</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!detailCampaign} wide title={`Chi tiết VIN thuộc Chiến dịch ${detailCampaign?.code || ''}`} onClose={() => setDetailCampaign(null)}>
        {detailCampaign && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <strong>{detailCampaign.title}</strong>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  Ảnh hưởng: {detailCampaign.affected} · Đã thông báo: {detailCampaign.notified || 0} · Hoàn tất: {detailCampaign.done}
                </div>
              </div>
              <button type="button" className="btn warn xs" onClick={() => void notifyAll(detailCampaign.code)}>
                <Bell size={13} /> Gửi thông báo tất cả VIN Open
              </button>
            </div>
            <div className="mv-table-wrap">
              <table className="mv-table">
                <thead>
                  <tr>
                    <th>Số khung VIN</th>
                    <th>Trạng thái</th>
                    <th>Thông báo lúc</th>
                    <th>ĐL thực hiện / RO</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {(detailCampaign.vehicles || []).map((v: any) => (
                    <tr key={v.vin}>
                      <td className="mono"><strong>{v.vin}</strong></td>
                      <td><StatusBadge value={v.status} /></td>
                      <td>{v.notifiedAt ? new Date(v.notifiedAt).toLocaleDateString('vi-VN') : 'Chưa thông báo'}</td>
                      <td>{v.doneBy ? `${v.doneBy} (${v.repairOrderNo || 'RO'})` : v.assignedDealerCode || '—'}</td>
                      <td>
                        {v.status !== 'Done' && (
                          <button
                            type="button"
                            className="btn ok xs"
                            onClick={() => {
                              setDoneForm({ doneBy: v.assignedDealerCode || dealers[0]?.dealerCode || 'VN001', repairOrderNo: 'RO-2026-01', odoKm: '', technicianName: 'KTV Đại lý', note: '' });
                              setDoneModal({ code: detailCampaign.code, vin: v.vin });
                            }}
                          >
                            <CheckCircle2 size={12} /> Chốt Hoàn thành
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!doneModal} title={`Chốt Hoàn thành Triệu hồi — ${doneModal?.vin || ''}`} onClose={() => setDoneModal(null)}>
        <form onSubmit={handleMarkDone} className="mv-form-grid">
          <div className="mv-field">
            <label>Đại lý thực hiện *</label>
            <select className="mv-select" value={doneForm.doneBy} onChange={(e) => setDoneForm({ ...doneForm, doneBy: e.target.value })}>
              {dealers.length > 0 ? dealers.map((d) => <option key={d.dealerCode} value={d.dealerCode}>{d.dealerCode} — {d.dealerName}</option>) : <option value="VN001">VN001</option>}
            </select>
          </div>
          <div className="mv-field">
            <label>Số Lệnh sửa chữa (RO)</label>
            <input className="mv-input mono" value={doneForm.repairOrderNo} onChange={(e) => setDoneForm({ ...doneForm, repairOrderNo: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>ODO thực tế (km)</label>
            <input className="mv-input" type="number" value={doneForm.odoKm} onChange={(e) => setDoneForm({ ...doneForm, odoKm: e.target.value })} />
          </div>
          <div className="mv-field">
            <label>Kỹ thuật viên thực hiện</label>
            <input className="mv-input" value={doneForm.technicianName} onChange={(e) => setDoneForm({ ...doneForm, technicianName: e.target.value })} />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setDoneModal(null)}>Hủy</button>
            <button type="submit" className="btn ok">Xác nhận Hoàn tất</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

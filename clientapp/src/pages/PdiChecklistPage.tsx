import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { Modal, StatusBadge } from '../components/UiPrimitives';

export function PdiChecklistPage() {
  const { notify } = useAuth();
  const [records, setRecords] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedVin, setSelectedVin] = useState('');
  const [inspectorName, setInspectorName] = useState('KTV Nguyễn Đức Anh');
  const [odoKm, setOdoKm] = useState('5');
  const [batterySoh, setBatterySoh] = useState('100');
  const [note, setNote] = useState('');
  const [checkStates, setCheckStates] = useState<Record<string, { result: string; note: string }>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [recRes, vehRes, tplRes] = await Promise.all([
        apiFetch('/api/v1/pdi/records'),
        apiFetch('/api/vehicles'),
        apiFetch('/api/v1/masters/pdi-templates?pageSize=50')
      ]);
      setRecords(recRes.items || []);
      const vList = vehRes.items || [];
      setVehicles(vList);
      const tList = tplRes.items || [];
      setTemplates(tList);
      if (!selectedVin && vList.length > 0) setSelectedVin(vList[0].vin);
      const init: Record<string, { result: string; note: string }> = {};
      for (const t of tList) init[t.itemCode] = { result: 'Pass', note: '' };
      setCheckStates(init);
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setLoading(false);
    }
  }, [notify, selectedVin]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmitChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const items = templates.map((t) => ({
        itemCode: t.itemCode,
        itemName: t.itemName,
        severity: t.severity,
        result: checkStates[t.itemCode]?.result || 'Pass',
        note: checkStates[t.itemCode]?.note || ''
      }));
      await apiFetch(`/api/v1/vehicles/${encodeURIComponent(selectedVin)}/pdi-checklist`, {
        method: 'POST',
        body: {
          templateCode: 'PDI-STD-2026',
          inspectorName,
          odoKm: Number(odoKm || 0),
          batterySohPct: batterySoh ? Number(batterySoh) : null,
          items,
          note
        }
      });
      notify(true, `Đã lưu biên bản kiểm tra PDI cho VIN ${selectedVin}`);
      setModalOpen(false);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleCompleteRework = async (id: number) => {
    try {
      await apiFetch(`/api/v1/pdi/records/${id}/complete-rework`, {
        method: 'POST',
        body: { note: 'Đã xử lý lỗi và tái kiểm tra đạt 100%', inspectorName }
      });
      notify(true, 'Đã hoàn tất khắc phục PDI (Rework) — Xe sẵn sàng phân bổ.');
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const columns: ColumnDef<any>[] = [
    { key: 'recordNo', header: 'Mã phiếu PDI', render: (r) => <strong className="mono">{r.recordNo}</strong> },
    { key: 'vin', header: 'Số khung VIN', render: (r) => <span className="mono">{r.vin}</span> },
    { key: 'inspectorName', header: 'KTV Thực hiện' },
    { key: 'odoKm', header: 'ODO (km)', align: 'right' },
    { key: 'passedCount', header: 'Đạt / Lỗi', render: (r) => <span>{r.passedCount} Đạt / <strong style={{ color: r.failedCount > 0 ? 'var(--err)' : 'inherit' }}>{r.failedCount} Lỗi</strong></span>, exportValue: (r) => `${r.passedCount}/${r.failedCount}` },
    { key: 'overallResult', header: 'Kết quả', render: (r) => <StatusBadge value={r.overallResult} /> },
    { key: 'reworkStatus', header: 'Khắc phục (Rework)', render: (r) => <StatusBadge value={r.reworkStatus} /> },
    { key: 'reworkNote', header: 'Ghi chú lỗi / Khắc phục' },
    {
      key: '_actions',
      header: 'Thao tác',
      render: (r) =>
        r.reworkStatus === 'Open' ? (
          <button type="button" className="btn ok xs" onClick={() => void handleCompleteRework(r.id)}>
            <CheckCircle2 size={12} /> Chốt Rework Đạt
          </button>
        ) : (
          <span style={{ fontSize: 12, color: '#64748b' }}>Hoàn tất</span>
        )
    }
  ];

  return (
    <div>
      <DataTable
        title="Kiểm tra Tiền giao xe (PDI Multi-Point Checklist & Rework)"
        rows={records}
        columns={columns}
        loading={loading}
        searchPlaceholder="Tìm mã phiếu PDI, VIN, KTV..."
        onCreate={() => setModalOpen(true)}
        createLabel="+ Thực hiện PDI Checklist"
      />

      <Modal open={modalOpen} wide title="Phiếu Kiểm tra Tiền giao xe (PDI Đa điểm)" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmitChecklist} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="mv-form-grid">
            <div className="mv-field">
              <label>Chọn Số khung VIN *</label>
              <select className="mv-select mono" value={selectedVin} onChange={(e) => setSelectedVin(e.target.value)} required>
                {vehicles.map((v) => (
                  <option key={v.vin} value={v.vin}>{v.vin} — {v.model} ({v.pdiStatus})</option>
                ))}
              </select>
            </div>
            <div className="mv-field">
              <label>Kỹ thuật viên PDI *</label>
              <input className="mv-input" value={inspectorName} onChange={(e) => setInspectorName(e.target.value)} required />
            </div>
            <div className="mv-field">
              <label>ODO kiểm tra (km)</label>
              <input className="mv-input" type="number" value={odoKm} onChange={(e) => setOdoKm(e.target.value)} />
            </div>
            <div className="mv-field">
              <label>SOH Pin cao áp (%) — cho EV/HEV</label>
              <input className="mv-input" type="number" step="0.1" value={batterySoh} onChange={(e) => setBatterySoh(e.target.value)} />
            </div>
          </div>

          <div className="mv-table-wrap" style={{ maxHeight: 280 }}>
            <table className="mv-table">
              <thead>
                <tr>
                  <th>Nhóm</th>
                  <th>Hạng mục kiểm tra</th>
                  <th>Mức độ</th>
                  <th>Đánh giá</th>
                  <th>Ghi chú</th>
                </tr>
              </thead>
              <tbody>
                {templates.map((t) => {
                  const st = checkStates[t.itemCode] || { result: 'Pass', note: '' };
                  return (
                    <tr key={t.itemCode}>
                      <td>{t.groupName}</td>
                      <td>
                        <strong>{t.itemName}</strong>
                        <div style={{ fontSize: 11, color: '#64748b' }}>Chuẩn: {t.expectedSpec}</div>
                      </td>
                      <td><StatusBadge value={t.severity} /></td>
                      <td>
                        <select
                          className="mv-select"
                          style={{ padding: '4px 6px', fontSize: 12 }}
                          value={st.result}
                          onChange={(e) =>
                            setCheckStates((prev) => ({ ...prev, [t.itemCode]: { ...st, result: e.target.value } }))
                          }
                        >
                          <option value="Pass">Pass (Đạt)</option>
                          <option value="Fail">Fail (Lỗi)</option>
                        </select>
                      </td>
                      <td>
                        <input
                          className="mv-input"
                          style={{ padding: '4px 8px', fontSize: 12, width: '100%' }}
                          placeholder="Ghi chú nếu lỗi..."
                          value={st.note}
                          onChange={(e) =>
                            setCheckStates((prev) => ({ ...prev, [t.itemCode]: { ...st, note: e.target.value } }))
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mv-field">
            <label>Ghi chú tổng hợp PDI</label>
            <input className="mv-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Kết luận kiểm tra tiền giao xe..." />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setModalOpen(false)}>Hủy</button>
            <button type="submit" className="btn"><ClipboardCheck size={14} /> Lưu kết quả PDI</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

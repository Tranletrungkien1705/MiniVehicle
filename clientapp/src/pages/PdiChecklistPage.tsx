import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Eye } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { StatusBadge } from '../components/UiPrimitives';

export function PdiChecklistPage() {
  const { notify } = useAuth();
  const navigate = useNavigate();
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const recRes = await apiFetch('/api/v1/pdi/records');
      setRecords(recRes.items || []);
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openPdiDetail = (id: number) => {
    navigate(`/pdi/${id}`);
  };

  const handleCompleteRework = async (id: number) => {
    try {
      await apiFetch(`/api/v1/pdi/records/${id}/complete-rework`, {
        method: 'POST',
        body: { note: 'Đã xử lý lỗi và tái kiểm tra đạt 100%', inspectorName: 'KCS Xưởng PDI' }
      });
      notify(true, 'Đã hoàn tất khắc phục PDI (Rework) — Xe sẵn sàng phân bổ.');
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const columns: ColumnDef<any>[] = [
    {
      key: 'recordNo',
      header: 'Mã phiếu PDI',
      render: (r) => (
        <button type="button" className="mv-code-link mono" onClick={() => openPdiDetail(r.id)}>
          {r.recordNo}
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
    { key: 'inspectorName', header: 'KTV Thực hiện' },
    { key: 'odoKm', header: 'ODO (km)', align: 'right' },
    { key: 'passedCount', header: 'Đạt / Lỗi', render: (r) => <span>{r.passedCount} Đạt / <strong style={{ color: r.failedCount > 0 ? 'var(--err)' : 'inherit' }}>{r.failedCount} Lỗi</strong></span>, exportValue: (r) => `${r.passedCount}/${r.failedCount}` },
    { key: 'overallResult', header: 'Kết quả', render: (r) => <StatusBadge value={r.overallResult} /> },
    { key: 'reworkStatus', header: 'Khắc phục (Rework)', render: (r) => <StatusBadge value={r.reworkStatus} /> },
    { key: 'reworkNote', header: 'Ghi chú lỗi / Khắc phục' },
    {
      key: '_actions',
      header: 'Thao tác',
      render: (r) => (
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          <button type="button" className="btn xs" onClick={() => openPdiDetail(r.id)}>
            <Eye size={12} /> Xem chi tiết
          </button>
          {r.reworkStatus === 'Open' && (
            <button type="button" className="btn ok xs" onClick={() => void handleCompleteRework(r.id)}>
              <CheckCircle2 size={12} /> Chốt Rework
            </button>
          )}
        </div>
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
        onCreate={() => navigate('/pdi/new')}
        createLabel="+ Thực hiện PDI Checklist"
        onRowDoubleClick={(r) => openPdiDetail(r.id)}
      />
    </div>
  );
}

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  VinaAuditDiffDrawer,
  VinaFloatingBulkBar,
  VinaKpiStrip,
  VinaListToolbar,
  VinaSavedViewsBar,
  useVinaPageExport,
} from '../vinacore-ui/index.js';
import { apiFetch, downloadExport, slugifyVietnamese } from '../api/client';
import { useAuth } from '../auth/AuthContext';

const STATUS_META = {
  Blocked: { label: 'Khóa cứng (Lỗi PDI)', bg: '#fef2f2', fg: '#b91c1c', border: '#fecaca' },
  InProgress: { label: 'Đang kiểm định', bg: '#fffbeb', fg: '#b45309', border: '#fde68a' },
  ReadyForRelease: { label: 'Sẵn sàng mở khóa', bg: '#eff6ff', fg: '#1d4ed8', border: '#bfdbfe' },
  Released: { label: 'Đã xuất bàn giao', bg: '#ecfdf5', fg: '#047857', border: '#a7f3d0' },
};

const ZONE_STATUS_META = {
  Pass: { label: 'Đạt (Pass)', bg: '#ecfdf5', fg: '#047857', border: '#a7f3d0' },
  Fail: { label: 'Lỗi (Fail)', bg: '#fef2f2', fg: '#b91c1c', border: '#fecaca' },
  Pending: { label: 'Chờ kiểm', bg: '#f8fafc', fg: '#475569', border: '#cbd5e1' },
};

const AUDIT_FIELD_LABELS = {
  zone: 'Vùng kiểm định 360°',
  zoneStatus: 'Kết quả vùng',
  photoNote: 'Ảnh / Ghi chú chứng từ',
  defectNote: 'Ghi chú lỗi kỹ thuật',
  deliveryLocked: 'Khóa cứng bàn giao',
  inspectionStatus: 'Trạng thái phiếu PDI',
  lockReason: 'Lý do khóa / Mở khóa',
  releasedBy: 'Người duyệt mở khóa',
  releasedAtUtc: 'Thời điểm xuất bàn giao',
  passedCount: 'Số vùng Đạt',
  failedCount: 'Số vùng Lỗi',
};

function fmtDateTime(val) {
  if (!val) return '—';
  try {
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return String(val);
  }
}

export function DigitalPdi360Page() {
  const { notify, session } = useAuth();
  const [summary, setSummary] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [lockedOnly, setLockedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [activeInspection, setActiveInspection] = useState(null);
  const [selectedZoneCode, setSelectedZoneCode] = useState('Z1_EXTERIOR');
  const [zoneStatusDraft, setZoneStatusDraft] = useState('Pass');
  const [photoNoteDraft, setPhotoNoteDraft] = useState('');
  const [defectNoteDraft, setDefectNoteDraft] = useState('');
  const [saveZoneBusy, setSaveZoneBusy] = useState(false);
  const [releaseBusy, setReleaseBusy] = useState(false);
  const [modalAlert, setModalAlert] = useState(null);

  const [auditTarget, setAuditTarget] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('q', search.trim());
      if (statusFilter && statusFilter !== 'all') qs.set('status', statusFilter);
      if (lockedOnly) qs.set('lockedOnly', 'true');
      const [sumRes, listRes] = await Promise.all([
        apiFetch('/api/v1/pdi-360/summary'),
        apiFetch(`/api/v1/pdi-360/inspections${qs.toString() ? `?${qs.toString()}` : ''}`),
      ]);
      setSummary(sumRes);
      const loaded = Array.isArray(listRes?.items) ? listRes.items : [];
      setItems(loaded);
      setActiveInspection((prev) => {
        if (!prev) return null;
        return loaded.find((x) => x.id === prev.id) || prev;
      });
    } catch (e) {
      notify(false, e?.message || 'Không thể tải dữ liệu PDI 360°.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, lockedOnly, notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, lockedOnly, pageSize]);

  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const pagedItems = useMemo(() => {
    const start = (page - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, page, pageSize]);

  const exportPayload = useMemo(
    () => ({
      title: 'Kiểm định PDI Số hóa 360° & Khóa Cứng Bàn giao Xe',
      subtitle: `Tổng ${items.length} xe · Khóa cứng: ${items.filter((x) => x.deliveryLocked).length} · Mở khóa: ${items.filter((x) => !x.deliveryLocked).length}`,
      columns: [
        { key: 'inspectionCode', header: 'Mã phiếu PDI' },
        { key: 'vin', header: 'Số khung VIN' },
        { key: 'modelName', header: 'Dòng xe' },
        { key: 'dealerCode', header: 'Đại lý / Bãi' },
        { key: 'progress', header: 'Tiến độ 8 vùng' },
        { key: 'deliveryLocked', header: 'Khóa bàn giao' },
        { key: 'status', header: 'Trạng thái' },
        { key: 'lockReason', header: 'Lý do khóa / Kết luận' },
      ],
      rows: items.map((x) => ({
        inspectionCode: x.inspectionCode,
        vin: x.vin,
        modelName: `${x.modelName} (${x.colorName})`,
        dealerCode: `${x.dealerCode} · ${x.yardLocation}`,
        progress: `${x.passedCount}/${x.totalZones} Đạt · ${x.failedCount} Lỗi · ${x.evidencedCount}/${x.totalZones} Ảnh`,
        deliveryLocked: x.deliveryLocked ? 'KHÓA CỨNG' : 'MỞ KHÓA',
        status: STATUS_META[x.status]?.label || x.status,
        lockReason: x.lockReason,
      })),
    }),
    [items]
  );

  useVinaPageExport(
    {
      screenKey: 'pdi-360',
      title: 'PDI 360° & Khóa Giao xe',
      onExportExcel: () =>
        downloadExport('/api/v1/export/table.xlsx', `${slugifyVietnamese('pdi-360-khoa-giao-xe')}.xlsx`, {
          method: 'POST',
          body: exportPayload,
        }),
      onExportPdf: () =>
        downloadExport('/api/v1/export/table.pdf', `${slugifyVietnamese('pdi-360-khoa-giao-xe')}.pdf`, {
          method: 'POST',
          body: exportPayload,
        }),
    },
    [exportPayload]
  );

  const openInspectionModal = (insp) => {
    setActiveInspection(insp);
    setModalAlert(null);
    const firstIssue =
      insp.zones?.find((z) => z.status === 'Fail') ||
      insp.zones?.find((z) => z.status !== 'Pass') ||
      insp.zones?.find((z) => !z.photoNote) ||
      insp.zones?.[0];
    if (firstIssue) {
      setSelectedZoneCode(firstIssue.zoneCode);
      setZoneStatusDraft(firstIssue.status);
      setPhotoNoteDraft(firstIssue.photoNote || '');
      setDefectNoteDraft(firstIssue.defectNote || '');
    }
  };

  const selectZone = (zone) => {
    setSelectedZoneCode(zone.zoneCode);
    setZoneStatusDraft(zone.status);
    setPhotoNoteDraft(zone.photoNote || '');
    setDefectNoteDraft(zone.defectNote || '');
    setModalAlert(null);
  };

  const handleSaveZoneCheck = async (e) => {
    e.preventDefault();
    if (!activeInspection) return;
    setSaveZoneBusy(true);
    setModalAlert(null);
    try {
      const res = await apiFetch(`/api/v1/pdi-360/inspections/${activeInspection.id}/record-check`, {
        method: 'POST',
        body: {
          zoneCode: selectedZoneCode,
          status: zoneStatusDraft,
          photoNote: photoNoteDraft,
          defectNote: defectNoteDraft,
          checkedBy: session?.name || session?.email || 'KTV PDI 360°',
        },
      });
      if (res?.inspection) {
        setActiveInspection(res.inspection);
        setItems((prev) => prev.map((x) => (x.id === res.inspection.id ? res.inspection : x)));
      }
      setModalAlert({
        ok: true,
        text: `Đã cập nhật vùng ${selectedZoneCode} → ${zoneStatusDraft}. Trạng thái khóa cứng: ${
          res?.inspection?.deliveryLocked ? 'ĐANG KHÓA' : 'ĐÃ ĐẠT — MỞ KHÓA'
        }.`,
      });
      notify(true, `Đã ghi nhận kiểm định 360° cho VIN ${activeInspection.vin}.`);
      const sumRes = await apiFetch('/api/v1/pdi-360/summary');
      setSummary(sumRes);
    } catch (err) {
      setModalAlert({ ok: false, text: err?.message || 'Cập nhật vùng kiểm định thất bại.' });
      notify(false, err?.message || 'Cập nhật vùng kiểm định thất bại.');
    } finally {
      setSaveZoneBusy(false);
    }
  };

  const handleReleaseSingle = async (insp) => {
    setReleaseBusy(true);
    setModalAlert(null);
    try {
      const res = await apiFetch(`/api/v1/pdi-360/inspections/${insp.id}/release-delivery`, {
        method: 'POST',
        body: {
          releasedBy: session?.name || session?.email || 'Trưởng KCS PDI',
          handoverNote: 'Xác nhận đạt 100% 8 vùng PDI 360° + ảnh chứng từ, cho phép bàn giao xe.',
        },
      });
      if (res?.inspection) {
        setItems((prev) => prev.map((x) => (x.id === res.inspection.id ? res.inspection : x)));
        if (activeInspection?.id === res.inspection.id) setActiveInspection(res.inspection);
      }
      setModalAlert({ ok: true, text: `Đã mở khóa và xuất bàn giao thành công VIN ${insp.vin}.` });
      notify(true, `Đã mở khóa bàn giao VIN ${insp.vin}.`);
      const sumRes = await apiFetch('/api/v1/pdi-360/summary');
      setSummary(sumRes);
    } catch (err) {
      const msg = err?.message || 'Không thể mở khóa bàn giao do còn hạng mục chưa đạt.';
      setModalAlert({ ok: false, text: msg });
      notify(false, msg);
    } finally {
      setReleaseBusy(false);
    }
  };

  const handleBatchRelease = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await apiFetch('/api/v1/pdi-360/inspections/batch-release', {
        method: 'POST',
        body: {
          ids: selectedIds,
          releasedBy: session?.name || session?.email || 'Trưởng KCS PDI',
          handoverNote: 'Xuất bàn giao hàng loạt sau kiểm định 360°.',
        },
      });
      const releasedCount = res?.releasedCount ?? 0;
      const blockedCount = res?.blockedCount ?? 0;
      notify(
        releasedCount > 0,
        `Bàn giao hàng loạt: Mở khóa thành công ${releasedCount} xe · Bị chặn khóa cứng ${blockedCount} xe.`
      );
      setSelectedIds([]);
      await loadData();
    } catch (err) {
      notify(false, err?.message || 'Xuất bàn giao hàng loạt thất bại.');
    } finally {
      setBulkBusy(false);
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAllPage = (checked) => {
    const pageIds = pagedItems.map((x) => x.id);
    if (checked) {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    } else {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    }
  };

  const kpiItems = useMemo(
    () => [
      {
        key: 'all',
        label: 'Tổng hồ sơ PDI 360°',
        value: summary?.totalInspections ?? items.length,
        subtext: `${summary?.zoneCountPerVin ?? 8} vùng chuẩn / xe`,
        tone: 'brand',
        onClick: () => {
          setStatusFilter('all');
          setLockedOnly(false);
        },
      },
      {
        key: 'locked',
        label: 'Đang khóa cứng bàn giao',
        value: summary?.lockedCount ?? 0,
        delta: `${summary?.totalMandatoryDefects ?? 0} lỗi bắt buộc`,
        deltaType: (summary?.lockedCount ?? 0) > 0 ? 'down' : 'up',
        subtext: `${summary?.missingEvidenceCount ?? 0} thiếu ảnh 360°`,
        tone: 'danger',
        active: lockedOnly,
        onClick: () => {
          setStatusFilter('all');
          setLockedOnly((v) => !v);
        },
      },
      {
        key: 'ReadyForRelease',
        label: 'Sẵn sàng mở khóa',
        value: summary?.readyForReleaseCount ?? 0,
        subtext: 'Đạt 8/8 vùng & đủ ảnh',
        tone: 'info',
        active: statusFilter === 'ReadyForRelease' && !lockedOnly,
        onClick: () => {
          setLockedOnly(false);
          setStatusFilter((prev) => (prev === 'ReadyForRelease' ? 'all' : 'ReadyForRelease'));
        },
      },
      {
        key: 'Released',
        label: 'Đã xuất bàn giao',
        value: summary?.releasedCount ?? 0,
        delta: `${summary?.passRatePct ?? 0}% đạt chuẩn`,
        deltaType: 'up',
        subtext: 'Đã mở khóa xuất bãi',
        tone: 'success',
        active: statusFilter === 'Released' && !lockedOnly,
        onClick: () => {
          setLockedOnly(false);
          setStatusFilter((prev) => (prev === 'Released' ? 'all' : 'Released'));
        },
      },
    ],
    [summary, items.length, lockedOnly, statusFilter]
  );

  const defaultViews = useMemo(
    () => [
      { id: 'v_locked', name: 'Khóa cứng bàn giao', filters: { status: 'all', lockedOnly: true }, count: summary?.lockedCount ?? 0 },
      { id: 'v_blocked', name: 'Có lỗi bắt buộc', filters: { status: 'Blocked', lockedOnly: false }, count: summary?.blockedCount ?? 0 },
      { id: 'v_inprog', name: 'Đang kiểm / Thiếu ảnh', filters: { status: 'InProgress', lockedOnly: false }, count: summary?.inProgressCount ?? 0 },
      { id: 'v_ready', name: 'Sẵn sàng mở khóa', filters: { status: 'ReadyForRelease', lockedOnly: false }, count: summary?.readyForReleaseCount ?? 0 },
      { id: 'v_released', name: 'Đã bàn giao', filters: { status: 'Released', lockedOnly: false }, count: summary?.releasedCount ?? 0 },
    ],
    [summary]
  );

  const currentFilters = useMemo(
    () => ({ status: statusFilter, lockedOnly, q: search }),
    [statusFilter, lockedOnly, search]
  );

  const allPageSelected = pagedItems.length > 0 && pagedItems.every((x) => selectedIds.includes(x.id));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, width: '100%' }}>
      <div className="mv-card" style={{ padding: 16 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#0f172a' }}>
              Kiểm định PDI Số hóa 360° &amp; Khóa Cứng Bàn giao Xe
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: '#475569' }}>
              Cổng khóa cứng (Hard-Gate) bắt buộc đạt 100% 8 vùng kiểm tra 360° + ảnh chứng từ trước khi cho phép mở khóa bàn giao VIN cho Đại lý/Khách hàng.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn ghost sm" onClick={() => void loadData()} disabled={loading}>
              {loading ? 'Đang tải...' : 'Làm mới dữ liệu'}
            </button>
          </div>
        </div>
      </div>

      <VinaKpiStrip items={kpiItems} loading={loading && !summary} />

      <VinaSavedViewsBar
        appCode="minivehicle"
        screenKey="pdi-360"
        currentFilters={currentFilters}
        defaultViews={defaultViews}
        onApplyView={(filters) => {
          setStatusFilter(filters?.status || 'all');
          setLockedOnly(Boolean(filters?.lockedOnly));
          if (typeof filters?.q === 'string') setSearch(filters.q);
        }}
        onResetFilters={() => {
          setStatusFilter('all');
          setLockedOnly(false);
          setSearch('');
        }}
      />

      <VinaListToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Tìm theo số khung VIN, mã phiếu PDI, dòng xe, đại lý, lý do khóa..."
        filters={[
          { key: 'all', label: 'Tất cả', active: statusFilter === 'all' && !lockedOnly, count: summary?.totalInspections, onClick: () => { setStatusFilter('all'); setLockedOnly(false); } },
          { key: 'locked', label: 'Chỉ xe đang khóa cứng', active: lockedOnly, count: summary?.lockedCount, onClick: () => { setStatusFilter('all'); setLockedOnly((v) => !v); } },
          { key: 'Blocked', label: 'Lỗi bắt buộc', active: statusFilter === 'Blocked' && !lockedOnly, count: summary?.blockedCount, onClick: () => { setLockedOnly(false); setStatusFilter('Blocked'); } },
          { key: 'ReadyForRelease', label: 'Sẵn sàng giao', active: statusFilter === 'ReadyForRelease' && !lockedOnly, count: summary?.readyForReleaseCount, onClick: () => { setLockedOnly(false); setStatusFilter('ReadyForRelease'); } },
          { key: 'Released', label: 'Đã bàn giao', active: statusFilter === 'Released' && !lockedOnly, count: summary?.releasedCount, onClick: () => { setLockedOnly(false); setStatusFilter('Released'); } },
        ]}
      />

      <div className="mv-card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 960, fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#334155' }}>
                <th style={{ padding: '10px 12px', width: 38 }}>
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả trang này"
                    checked={allPageSelected}
                    onChange={(e) => toggleSelectAllPage(e.target.checked)}
                  />
                </th>
                <th style={{ padding: '10px 12px' }}>Mã phiếu / VIN</th>
                <th style={{ padding: '10px 12px' }}>Dòng xe &amp; Đại lý</th>
                <th style={{ padding: '10px 12px' }}>Tiến độ 8 vùng 360°</th>
                <th style={{ padding: '10px 12px' }}>Cổng khóa bàn giao</th>
                <th style={{ padding: '10px 12px' }}>Lý do khóa / Trạng thái</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {pagedItems.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: 28, textAlign: 'center', color: '#64748b' }}>
                    {loading ? 'Đang tải danh sách kiểm định PDI 360°...' : 'Không có hồ sơ kiểm định PDI 360° khớp bộ lọc.'}
                  </td>
                </tr>
              ) : (
                pagedItems.map((insp) => {
                  const stMeta = STATUS_META[insp.status] || STATUS_META.InProgress;
                  const pct = insp.totalZones ? Math.round((insp.passedCount * 100) / insp.totalZones) : 0;
                  const checked = selectedIds.includes(insp.id);
                  return (
                    <tr
                      key={insp.id}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        background: checked ? '#f0fdf4' : '#ffffff',
                      }}
                    >
                      <td style={{ padding: '10px 12px' }}>
                        <input
                          type="checkbox"
                          aria-label={`Chọn VIN ${insp.vin}`}
                          checked={checked}
                          onChange={() => toggleSelect(insp.id)}
                        />
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <div className="mono" style={{ fontWeight: 700, color: '#0f172a' }}>{insp.vin}</div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>{insp.inspectionCode} · KTV: {insp.inspectorName}</div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{insp.modelName}</div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>
                          {insp.colorName} · {insp.dealerCode} · {insp.yardLocation}
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px', minWidth: 190 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                          <span style={{ fontWeight: 600, color: '#047857' }}>{insp.passedCount}/{insp.totalZones} Đạt</span>
                          <span style={{ color: insp.failedCount > 0 ? '#b91c1c' : '#64748b', fontWeight: insp.failedCount > 0 ? 700 : 400 }}>
                            {insp.failedCount} Lỗi · {insp.evidencedCount}/{insp.totalZones} Ảnh
                          </span>
                        </div>
                        <div style={{ height: 7, borderRadius: 99, background: '#e2e8f0', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${pct}%`,
                              height: '100%',
                              background: insp.failedCount > 0 ? '#dc2626' : insp.deliveryLocked ? '#d97706' : '#059669',
                              transition: 'width 0.25s ease',
                            }}
                          />
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '4px 9px',
                            borderRadius: 999,
                            fontSize: 11.5,
                            fontWeight: 700,
                            background: insp.deliveryLocked ? '#fef2f2' : '#ecfdf5',
                            color: insp.deliveryLocked ? '#b91c1c' : '#047857',
                            border: `1px solid ${insp.deliveryLocked ? '#fecaca' : '#a7f3d0'}`,
                          }}
                        >
                          {insp.deliveryLocked ? '🔒 KHÓA CỨNG' : '🔓 MỞ KHÓA'}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', maxWidth: 280 }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '2px 8px',
                            borderRadius: 6,
                            fontSize: 11.5,
                            fontWeight: 600,
                            background: stMeta.bg,
                            color: stMeta.fg,
                            border: `1px solid ${stMeta.border}`,
                            marginBottom: 4,
                          }}
                        >
                          {stMeta.label}
                        </span>
                        <div style={{ fontSize: 12, color: '#475569', lineHeight: 1.4 }}>{insp.lockReason}</div>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <button type="button" className="btn xs" onClick={() => openInspectionModal(insp)}>
                            Kiểm tra 360°
                          </button>
                          {insp.status !== 'Released' && (
                            <button
                              type="button"
                              className={insp.deliveryLocked ? 'btn ghost xs' : 'btn ok xs'}
                              disabled={releaseBusy}
                              onClick={() => void handleReleaseSingle(insp)}
                              title={insp.deliveryLocked ? 'Xe đang bị khóa cứng — bấm để kiểm chứng cổng chặn 400' : 'Mở khóa và xuất bàn giao VIN'}
                            >
                              Xuất bàn giao
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn ghost xs"
                            onClick={() => setAuditTarget(insp)}
                          >
                            Audit ({insp.auditEntries?.length || 0})
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            padding: '10px 14px',
            borderTop: '1px solid #e2e8f0',
            background: '#f8fafc',
            fontSize: 12.5,
            color: '#475569',
          }}
        >
          <div>
            Trang <strong>{page} / {totalPages}</strong> · Tổng <strong>{items.length}</strong> bản ghi
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <select
              aria-label="Số dòng mỗi trang"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13 }}
            >
              <option value={15}>15 dòng/trang</option>
              <option value={25}>25 dòng/trang</option>
              <option value={50}>50 dòng/trang</option>
            </select>
            <button type="button" className="btn ghost xs" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              Trước
            </button>
            <button type="button" className="btn ghost xs" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
              Sau
            </button>
          </div>
        </div>
      </div>

      <VinaFloatingBulkBar
        selectedCount={selectedIds.length}
        totalCount={items.length}
        unitLabel="xe VIN"
        onClearSelection={() => setSelectedIds([])}
        onSelectAll={() => setSelectedIds(items.map((x) => x.id))}
        actions={[
          {
            key: 'batch-release',
            label: 'Mở khóa & Bàn giao hàng loạt',
            variant: 'primary',
            loading: bulkBusy,
            loadingLabel: 'Đang mở khóa...',
            onClick: () => void handleBatchRelease(),
          },
        ]}
      />

      {activeInspection && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Kiểm định 360° cho VIN ${activeInspection.vin}`}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1100,
            background: 'rgba(15, 23, 42, 0.55)',
            display: 'grid',
            placeItems: 'center',
            padding: 12,
          }}
          onClick={() => setActiveInspection(null)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 960,
              maxHeight: '90dvh',
              overflowY: 'auto',
              background: '#ffffff',
              borderRadius: 14,
              padding: 18,
              boxShadow: '0 24px 50px rgba(15, 23, 42, 0.28)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
                  Kiểm định 8 Vùng 360° — <span className="mono">{activeInspection.vin}</span>
                </h2>
                <div style={{ fontSize: 12.5, color: '#475569', marginTop: 3 }}>
                  {activeInspection.inspectionCode} · {activeInspection.modelName} ({activeInspection.colorName}) · ODO {activeInspection.odoKm} km · Pin SOH {activeInspection.batterySohPct}%
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span
                  style={{
                    padding: '4px 10px',
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 700,
                    background: activeInspection.deliveryLocked ? '#fef2f2' : '#ecfdf5',
                    color: activeInspection.deliveryLocked ? '#b91c1c' : '#047857',
                    border: `1px solid ${activeInspection.deliveryLocked ? '#fecaca' : '#a7f3d0'}`,
                  }}
                >
                  {activeInspection.deliveryLocked ? '🔒 ĐANG KHÓA CỨNG' : '🔓 ĐỦ ĐIỀU KIỆN MỞ KHÓA'}
                </span>
                <button type="button" className="btn ghost xs" onClick={() => setActiveInspection(null)}>
                  Đóng
                </button>
              </div>
            </div>

            {modalAlert && (
              <div
                style={{
                  padding: '9px 12px',
                  borderRadius: 8,
                  marginBottom: 12,
                  fontSize: 13,
                  background: modalAlert.ok ? '#ecfdf5' : '#fef2f2',
                  color: modalAlert.ok ? '#047857' : '#b91c1c',
                  border: `1px solid ${modalAlert.ok ? '#a7f3d0' : '#fecaca'}`,
                }}
              >
                {modalAlert.text}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 8, marginBottom: 14 }}>
              {(activeInspection.zones || []).map((z) => {
                const zm = ZONE_STATUS_META[z.status] || ZONE_STATUS_META.Pending;
                const isSelected = z.zoneCode === selectedZoneCode;
                const missingPhoto = z.isMandatory && z.status === 'Pass' && !z.photoNote;
                return (
                  <button
                    key={z.zoneCode}
                    type="button"
                    onClick={() => selectZone(z)}
                    style={{
                      textAlign: 'left',
                      padding: 10,
                      borderRadius: 10,
                      cursor: 'pointer',
                      background: isSelected ? '#f0fdf4' : '#ffffff',
                      border: isSelected ? '2px solid #00703c' : `1px solid ${zm.border}`,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 12.5, color: '#0f172a' }}>{z.zoneName}</strong>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: 6,
                          background: zm.bg,
                          color: zm.fg,
                        }}
                      >
                        {zm.label}
                      </span>
                    </div>
                    <div style={{ fontSize: 11.5, color: missingPhoto ? '#b45309' : '#64748b', marginTop: 4 }}>
                      {z.photoNote ? `📷 ${z.photoNote}` : '⚠ Chưa có ảnh/chứng từ'}
                    </div>
                    {z.defectNote && (
                      <div style={{ fontSize: 11.5, color: '#b91c1c', marginTop: 3 }}>Lỗi: {z.defectNote}</div>
                    )}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={handleSaveZoneCheck}
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 10,
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 13.5, color: '#0f172a' }}>
                Ghi nhận kết quả vùng đang chọn: <span className="mono">{selectedZoneCode}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Kết quả kiểm định *</label>
                  <select
                    value={zoneStatusDraft}
                    onChange={(e) => setZoneStatusDraft(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 16 }}
                  >
                    <option value="Pass">Đạt (Pass)</option>
                    <option value="Fail">Không đạt (Fail — Khóa cứng)</option>
                    <option value="Pending">Chờ kiểm (Pending — Khóa cứng)</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Ảnh / Ghi chú chứng từ 360° (Bắt buộc để mở khóa)</label>
                  <input
                    type="text"
                    value={photoNoteDraft}
                    onChange={(e) => setPhotoNoteDraft(e.target.value)}
                    placeholder="VD: IMG360-0101-OK.jpg · Đạt chuẩn hãng"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 16 }}
                  />
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Ghi chú lỗi kỹ thuật / Khắc phục</label>
                <input
                  type="text"
                  value={defectNoteDraft}
                  onChange={(e) => setDefectNoteDraft(e.target.value)}
                  placeholder="Mô tả lỗi nếu Fail hoặc ghi chú sau tái kiểm..."
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 16 }}
                />
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 4 }}>
                <div style={{ fontSize: 12, color: '#475569' }}>
                  Cập nhật gần nhất: {fmtDateTime(activeInspection.updatedAtUtc)} · {activeInspection.lockReason}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="submit" className="btn sm" disabled={saveZoneBusy}>
                    {saveZoneBusy ? 'Đang lưu...' : 'Lưu kết quả vùng & Tính khóa cứng'}
                  </button>
                  {activeInspection.status !== 'Released' && (
                    <button
                      type="button"
                      className={activeInspection.deliveryLocked ? 'btn ghost sm' : 'btn ok sm'}
                      disabled={releaseBusy}
                      onClick={() => void handleReleaseSingle(activeInspection)}
                    >
                      {releaseBusy ? 'Đang xử lý...' : 'Mở khóa & Xuất bàn giao VIN'}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <VinaAuditDiffDrawer
        open={Boolean(auditTarget)}
        onClose={() => setAuditTarget(null)}
        title={auditTarget ? `Nhật ký Audit PDI 360° — ${auditTarget.vin}` : 'Nhật ký Audit PDI 360°'}
        subtitle={auditTarget ? `${auditTarget.inspectionCode} · ${auditTarget.modelName}` : ''}
        entries={auditTarget?.auditEntries || []}
        fieldLabels={AUDIT_FIELD_LABELS}
      />
    </div>
  );
}

export default DigitalPdi360Page;

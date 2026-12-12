import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wrench
} from 'lucide-react';
import { apiFetch, getAccessToken, getTenantApiKey } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { VinaImageUploader } from '../vinacore-ui/index.js';
import { StatusBadge } from '../components/UiPrimitives';

export function PdiDetailPage() {
  const { id: rawId } = useParams();
  const [searchParams] = useSearchParams();
  const isNew = !rawId || rawId === 'new';
  const recordIdParam = decodeURIComponent(rawId || '').trim();
  const navigate = useNavigate();
  const { notify } = useAuth();

  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);

  // Create mode state (/pdi/new)
  const [selectedVin, setSelectedVin] = useState(searchParams.get('vin') || '');
  const [inspectorName, setInspectorName] = useState('KTV Nguyễn Đức Anh');
  const [odoKm, setOdoKm] = useState('5');
  const [batterySoh, setBatterySoh] = useState('100');
  const [note, setNote] = useState('');
  const [checkStates, setCheckStates] = useState<Record<string, { result: 'Pass' | 'Fail'; note: string }>>({});
  const [saving, setSaving] = useState(false);

  // Detail mode state (/pdi/:id)
  const [record, setRecord] = useState<any>(null);
  const [vehicle, setVehicle] = useState<any>(null);
  const [photos, setPhotos] = useState<any[]>([]);
  const [reworkInspector, setReworkInspector] = useState('KCS Nguyễn Văn Minh');
  const [reworkNote, setReworkNote] = useState('');
  const [completingRework, setCompletingRework] = useState(false);

  const loadCreateData = useCallback(async () => {
    setLoading(true);
    try {
      const [vRes, tRes] = await Promise.all([
        apiFetch('/api/vehicles'),
        apiFetch('/api/v1/masters/pdi-templates?pageSize=50')
      ]);
      const vList = vRes.items || [];
      const tList = tRes.items || [];
      setVehicles(vList);
      setTemplates(tList);
      const qVin = (searchParams.get('vin') || '').trim().toUpperCase();
      const matched = vList.find((v: any) => v.vin === qVin) || vList[0];
      if (matched) {
        setSelectedVin(matched.vin);
        setOdoKm(String(Math.max(Number(matched.currentOdoKm || 0), 1)));
        setBatterySoh(matched.batterySohPct != null ? String(matched.batterySohPct) : '100');
      }
      const init: Record<string, { result: 'Pass' | 'Fail'; note: string }> = {};
      for (const t of tList) init[t.itemCode] = { result: 'Pass', note: '' };
      setCheckStates(init);
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setLoading(false);
    }
  }, [notify, searchParams]);

  const loadDetailData = useCallback(async () => {
    if (isNew || !recordIdParam) return;
    setLoading(true);
    try {
      const [recRes, tplRes] = await Promise.all([
        apiFetch(`/api/v1/pdi/records/${encodeURIComponent(recordIdParam)}`),
        apiFetch('/api/v1/masters/pdi-templates?pageSize=50').catch(() => ({ items: [] }))
      ]);
      setRecord(recRes.record);
      setVehicle(recRes.vehicle || null);
      setTemplates(tplRes.items || []);
      const ownerId = recRes.record?.recordNo || String(recRes.record?.id || '');
      const [pByRec, pByVin] = await Promise.all([
        apiFetch(`/api/v1/media?ownerType=pdi_record&ownerId=${encodeURIComponent(ownerId)}`).catch(() => ({ items: [] })),
        recRes.record?.vin
          ? apiFetch(`/api/v1/media?ownerType=pdi_record&ownerId=${encodeURIComponent(recRes.record.vin)}`).catch(() => ({ items: [] }))
          : Promise.resolve({ items: [] })
      ]);
      const merged = [...(pByRec.items || []), ...(pByVin.items || [])];
      const uniq = Array.from(new Map(merged.map((x: any) => [x.id, x])).values());
      setPhotos(uniq);
    } catch (e: any) {
      notify(false, e.message || `Không tìm thấy phiếu PDI ${recordIdParam}`);
    } finally {
      setLoading(false);
    }
  }, [isNew, recordIdParam, notify]);

  useEffect(() => {
    if (isNew) void loadCreateData();
    else void loadDetailData();
  }, [isNew, loadCreateData, loadDetailData]);

  // Load pre-upload defect photos for selectedVin in Create mode
  useEffect(() => {
    if (!isNew || !selectedVin) return;
    apiFetch(`/api/v1/media?ownerType=pdi_record&ownerId=${encodeURIComponent(selectedVin)}`)
      .then((res) => setPhotos(res.items || []))
      .catch(() => setPhotos([]));
  }, [isNew, selectedVin]);

  const groupedTemplates = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const t of templates) {
      const g = t.groupName || 'Hạng mục chung';
      const arr = map.get(g) || [];
      arr.push(t);
      map.set(g, arr);
    }
    return Array.from(map.entries());
  }, [templates]);

  const createSummary = useMemo(() => {
    let pass = 0;
    let fail = 0;
    for (const t of templates) {
      const st = checkStates[t.itemCode]?.result || 'Pass';
      if (st === 'Fail') fail++;
      else pass++;
    }
    return { pass, fail, total: templates.length };
  }, [templates, checkStates]);

  const selectedVehicleObj = useMemo(() => vehicles.find((v) => v.vin === selectedVin) || null, [vehicles, selectedVin]);

  const handleSubmitChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVin) return notify(false, 'Chọn số khung VIN cần kiểm tra PDI.');
    setSaving(true);
    try {
      const items = templates.map((t) => ({
        itemCode: t.itemCode,
        itemName: t.itemName,
        severity: t.severity,
        result: checkStates[t.itemCode]?.result || 'Pass',
        note: checkStates[t.itemCode]?.note || ''
      }));
      const created = await apiFetch(`/api/v1/vehicles/${encodeURIComponent(selectedVin)}/pdi-checklist`, {
        method: 'POST',
        body: {
          templateCode: 'PDI-STD-2026',
          inspectorName: inspectorName.trim() || 'KTV PDI',
          odoKm: Number(odoKm || 0),
          batterySohPct: batterySoh !== '' ? Number(batterySoh) : null,
          items,
          note
        }
      });
      notify(true, `Đã lưu biên bản kiểm tra PDI ${created.recordNo} cho VIN ${selectedVin}`);
      navigate(`/pdi/${created.id}`);
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteRework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!record) return;
    setCompletingRework(true);
    try {
      await apiFetch(`/api/v1/pdi/records/${record.id}/complete-rework`, {
        method: 'POST',
        body: {
          note: reworkNote.trim() || 'Đã khắc phục toàn bộ lỗi và tái kiểm tra KCS đạt 100%',
          inspectorName: reworkInspector.trim() || 'KCS Xưởng PDI'
        }
      });
      notify(true, `Đã ký duyệt KCS & hoàn tất Rework cho phiếu ${record.recordNo}!`);
      setReworkNote('');
      await loadDetailData();
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setCompletingRework(false);
    }
  };

  const handleDeletePhoto = async (photoId: string, ownerId: string) => {
    try {
      await apiFetch(`/api/v1/media/${encodeURIComponent(photoId)}?ownerType=pdi_record&ownerId=${encodeURIComponent(ownerId)}`, {
        method: 'DELETE'
      });
      notify(true, 'Đã xóa ảnh lỗi PDI.');
      if (isNew) {
        const res = await apiFetch(`/api/v1/media?ownerType=pdi_record&ownerId=${encodeURIComponent(selectedVin)}`).catch(() => ({ items: [] }));
        setPhotos(res.items || []);
      } else {
        await loadDetailData();
      }
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  // Parse saved items for detail view
  const parsedDetailGroups = useMemo(() => {
    if (!record?.itemsJson) return [];
    let items: any[] = [];
    try {
      items = JSON.parse(record.itemsJson);
    } catch {
      items = [];
    }
    const tplMap = new Map(templates.map((t) => [t.itemCode, t]));
    const grouped = new Map<string, any[]>();
    for (const it of items) {
      const code = it.ItemCode || it.itemCode || '';
      const tpl = tplMap.get(code);
      const groupName = tpl?.groupName || 'Hạng mục kiểm tra';
      const arr = grouped.get(groupName) || [];
      arr.push({
        itemCode: code,
        itemName: it.ItemName || it.itemName || tpl?.itemName || code,
        severity: it.Severity || it.severity || tpl?.severity || 'Major',
        expectedSpec: tpl?.expectedSpec || 'Đạt chuẩn',
        result: it.Result || it.result || 'Pass',
        note: it.Note || it.note || ''
      });
      grouped.set(groupName, arr);
    }
    return Array.from(grouped.entries());
  }, [record, templates]);

  // ===== CREATE MODE (/pdi/new) =====
  if (isNew) {
    return (
      <div>
        <div className="mv-detail-bar">
          <div className="mv-detail-crumb">
            <button type="button" className="btn outline xs" onClick={() => navigate('/pdi')}>
              <ArrowLeft size={13} /> Quay lại
            </button>
            <Link to="/pdi" style={{ color: 'var(--brand)', fontWeight: 600, textDecoration: 'none' }}>Kiểm tra chất lượng PDI</Link>
            <span>/</span>
            <strong>Phiếu Kiểm tra Tiền giao xe Đa điểm (PDI Checklist)</strong>
          </div>
        </div>

        <form onSubmit={handleSubmitChecklist}>
          <div className="mv-detail-hero">
            <div className="mv-detail-hero-top">
              <div>
                <h1 className="mv-detail-title"><ClipboardCheck size={20} color="var(--brand)" /> Thực hiện Kiểm tra Tiền giao xe (PDI Đa điểm)</h1>
                <div className="mv-detail-sub">
                  Bộ tiêu chí chuẩn <strong className="mono">PDI-STD-2026</strong> · Phân nhóm hạng mục, chụp ảnh vết xước/lỗi và tự động kích hoạt luồng Rework nếu có mục Fail.
                </div>
              </div>
              <div className="mv-detail-actions">
                <span className="badge ok">{createSummary.pass} Đạt</span>
                <span className={`badge ${createSummary.fail > 0 ? 'err' : 'neutral'}`}>{createSummary.fail} Lỗi</span>
                <button type="submit" className="btn" disabled={saving}>
                  <ShieldCheck size={14} /> {saving ? 'Đang lưu...' : 'Ký KCS & Lưu phiếu PDI'}
                </button>
              </div>
            </div>
          </div>

          <div className="mv-card">
            <div className="mv-card-head"><h3 className="mv-card-title">1. Thông tin Xe &amp; Kỹ thuật viên PDI</h3></div>
            <div className="mv-form-grid">
              <div className="mv-field">
                <label>Chọn Số khung VIN *</label>
                <select
                  className="mv-select mono"
                  required
                  value={selectedVin}
                  onChange={(e) => {
                    const v = vehicles.find((x) => x.vin === e.target.value);
                    setSelectedVin(e.target.value);
                    if (v) {
                      setOdoKm(String(Math.max(Number(v.currentOdoKm || 0), 1)));
                      setBatterySoh(v.batterySohPct != null ? String(v.batterySohPct) : '100');
                    }
                  }}
                >
                  {vehicles.map((v) => (
                    <option key={v.vin} value={v.vin}>
                      {v.vin} — {v.model} ({v.pdiStatus} · {v.storageCode || '—'})
                    </option>
                  ))}
                </select>
              </div>
              <div className="mv-field">
                <label>Kỹ thuật viên PDI / KCS *</label>
                <input className="mv-input" required value={inspectorName} onChange={(e) => setInspectorName(e.target.value)} />
              </div>
              <div className="mv-field">
                <label>ODO kiểm tra (km) *</label>
                <input className="mv-input" type="number" required min={selectedVehicleObj?.currentOdoKm || 0} value={odoKm} onChange={(e) => setOdoKm(e.target.value)} />
              </div>
              <div className="mv-field">
                <label>SOH Pin cao áp (%) — cho EV / HEV</label>
                <input className="mv-input" type="number" step="0.1" min={0} max={100} value={batterySoh} onChange={(e) => setBatterySoh(e.target.value)} />
              </div>
            </div>
          </div>

          {/* Grouped Multi-Point Checklist */}
          <div className="mv-card">
            <div className="mv-card-head">
              <h3 className="mv-card-title">2. Danh sách Hạng mục Kiểm tra theo Nhóm ({templates.length} điểm)</h3>
            </div>
            {loading ? (
              <div style={{ padding: 20, textAlign: 'center', color: '#64748b' }}>Đang tải bộ tiêu chí PDI...</div>
            ) : groupedTemplates.map(([groupName, groupItems]) => {
              const groupFail = groupItems.filter((t) => checkStates[t.itemCode]?.result === 'Fail').length;
              return (
                <div key={groupName} className="mv-pdi-group">
                  <div className="mv-pdi-group-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong>{groupName}</strong>
                      <span className="badge neutral">{groupItems.length} mục</span>
                      {groupFail > 0 ? <span className="badge err">{groupFail} Lỗi</span> : <span className="badge ok">100% Đạt</span>}
                    </div>
                    <button
                      type="button"
                      className="btn outline xs"
                      onClick={() => {
                        setCheckStates((prev) => {
                          const next = { ...prev };
                          for (const t of groupItems) next[t.itemCode] = { ...next[t.itemCode], result: 'Pass' };
                          return next;
                        });
                      }}
                    >
                      Đánh dấu cả nhóm Đạt
                    </button>
                  </div>
                  <div className="mv-table-wrap" style={{ border: 0, borderRadius: 0 }}>
                    <table className="mv-table" data-no-row-detail="true">
                      <thead>
                        <tr>
                          <th style={{ width: 90 }}>Mã</th>
                          <th>Hạng mục &amp; Tiêu chuẩn</th>
                          <th style={{ width: 96 }}>Mức độ</th>
                          <th style={{ width: 150 }}>Đánh giá</th>
                          <th>Ghi chú lỗi / Rework</th>
                        </tr>
                      </thead>
                      <tbody>
                        {groupItems.map((t) => {
                          const st = checkStates[t.itemCode] || { result: 'Pass', note: '' };
                          return (
                            <tr key={t.itemCode} style={{ background: st.result === 'Fail' ? '#fef2f2' : undefined }}>
                              <td className="mono">{t.itemCode}</td>
                              <td>
                                <strong>{t.itemName}</strong>
                                <div style={{ fontSize: 11.5, color: '#64748b' }}>Chuẩn: {t.expectedSpec}</div>
                              </td>
                              <td><StatusBadge value={t.severity} /></td>
                              <td>
                                <div className="mv-seg-group">
                                  <button
                                    type="button"
                                    className={`mv-seg-btn ${st.result === 'Pass' ? 'pass-active' : ''}`}
                                    onClick={() => setCheckStates((prev) => ({ ...prev, [t.itemCode]: { ...st, result: 'Pass' } }))}
                                  >
                                    Đạt
                                  </button>
                                  <button
                                    type="button"
                                    className={`mv-seg-btn ${st.result === 'Fail' ? 'fail-active' : ''}`}
                                    onClick={() => setCheckStates((prev) => ({ ...prev, [t.itemCode]: { ...st, result: 'Fail' } }))}
                                  >
                                    Lỗi
                                  </button>
                                </div>
                              </td>
                              <td>
                                <input
                                  className="mv-input"
                                  style={{ width: '100%', padding: '5px 8px', fontSize: 12.5 }}
                                  placeholder={st.result === 'Fail' ? 'Mô tả chi tiết vị trí lỗi cần khắc phục...' : 'Ghi chú thêm (tùy chọn)...'}
                                  value={st.note}
                                  onChange={(e) => setCheckStates((prev) => ({ ...prev, [t.itemCode]: { ...st, note: e.target.value } }))}
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Defect Photo Capture & Overall Conclusion */}
          <div className="mv-card">
            <div className="mv-card-head">
              <h3 className="mv-card-title"><Camera size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />3. Ảnh chụp Ngoại quan / Vết lỗi PDI &amp; Ký kết luận KCS</h3>
            </div>
            {selectedVin && (
              <VinaImageUploader
                label={`Tải ảnh kiểm tra / vết lỗi PDI cho VIN ${selectedVin}`}
                value=""
                onChange={() => {
                  notify(true, 'Đã tải ảnh kiểm tra PDI.');
                  apiFetch(`/api/v1/media?ownerType=pdi_record&ownerId=${encodeURIComponent(selectedVin)}`)
                    .then((res) => setPhotos(res.items || []))
                    .catch(() => {});
                }}
                uploadEndpoint="/api/v1/media/upload"
                ownerType="pdi_record"
                ownerId={selectedVin}
                removable={false}
                headers={{ Authorization: `Bearer ${getAccessToken()}`, 'X-Api-Key': getTenantApiKey() }}
              />
            )}
            {photos.length > 0 && (
              <div className="mv-photo-grid" style={{ marginBottom: 14 }}>
                {photos.map((p: any, idx: number) => (
                  <div key={p.id} className="mv-photo-card">
                    <img src={p.url} alt={`Ảnh PDI #${idx + 1}`} data-zoomable="1" data-zoom-title={`Ảnh PDI ${selectedVin} — #${idx + 1}`} />
                    <div className="mv-photo-meta">
                      <span className="mono">Ảnh #{idx + 1}</span>
                      <button type="button" className="btn outline xs" onClick={() => void handleDeletePhoto(p.id, p.ownerId || selectedVin)}><Trash2 size={12} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mv-field" style={{ marginTop: 12 }}>
              <label>Kết luận tổng hợp của KCS / KTV PDI</label>
              <textarea
                className="mv-textarea"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={createSummary.fail > 0 ? 'Ghi rõ phương án khắc phục Rework trước khi xuất bãi...' : 'Xe đạt 100% tiêu chuẩn tiền giao xe, sẵn sàng phân bổ đại lý...'}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
              <button type="button" className="btn outline" onClick={() => navigate('/pdi')}>Hủy</button>
              <button type="submit" className="btn" disabled={saving}>
                <ClipboardCheck size={14} /> {saving ? 'Đang lưu...' : 'Ký KCS & Lưu kết quả PDI'}
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  // ===== DETAIL MODE (/pdi/:id) =====
  if (loading && !record) {
    return (
      <div className="mv-card" style={{ padding: 32, textAlign: 'center', color: '#64748b' }}>
        Đang tải Biên bản Kiểm tra PDI <strong className="mono">{recordIdParam}</strong>...
      </div>
    );
  }

  if (!record) {
    return (
      <div className="mv-card" style={{ padding: 28 }}>
        <button type="button" className="btn outline xs" onClick={() => navigate('/pdi')} style={{ marginBottom: 12 }}>
          <ArrowLeft size={13} /> Quay lại danh sách PDI
        </button>
        <h3 style={{ margin: 0 }}>Không tìm thấy phiếu kiểm tra PDI {recordIdParam}</h3>
      </div>
    );
  }

  return (
    <div>
      <div className="mv-detail-bar">
        <div className="mv-detail-crumb">
          <button type="button" className="btn outline xs" onClick={() => navigate('/pdi')}>
            <ArrowLeft size={13} /> Quay lại
          </button>
          <Link to="/pdi" style={{ color: 'var(--brand)', fontWeight: 600, textDecoration: 'none' }}>Kiểm tra chất lượng PDI</Link>
          <span>/</span>
          <strong className="mono" style={{ color: 'var(--text)' }}>{record.recordNo}</strong>
        </div>
        <button type="button" className="btn outline xs" onClick={() => void loadDetailData()}>
          <RefreshCw size={12} /> Làm mới
        </button>
      </div>

      {/* Hero Header */}
      <div className="mv-detail-hero">
        <div className="mv-detail-hero-top">
          <div>
            <h1 className="mv-detail-title">
              <span className="mono">{record.recordNo}</span>
              <StatusBadge value={record.overallResult} />
              <StatusBadge value={record.reworkStatus} />
            </h1>
            <div className="mv-detail-sub">
              <span>VIN:</span>
              <Link to={`/vehicles/${encodeURIComponent(record.vin)}`} className="mono" style={{ color: 'var(--brand)', fontWeight: 700, textDecoration: 'none' }}>
                {record.vin}
              </Link>
              {vehicle && <><span>·</span><strong>{vehicle.model}</strong><span>·</span><span>{vehicle.color}</span></>}
              <span>·</span>
              <span>KTV: <strong>{record.inspectorName}</strong></span>
              <span>·</span>
              <span className="mono">{new Date(record.inspectedAt).toLocaleString('vi-VN')}</span>
            </div>
          </div>
          <div className="mv-detail-actions">
            <button type="button" className="btn outline" onClick={() => navigate(`/vehicles/${encodeURIComponent(record.vin)}`)}>
              Mở Hồ sơ VIN
            </button>
            <button type="button" className="btn" onClick={() => navigate(`/pdi/new?vin=${encodeURIComponent(record.vin)}`)}>
              + Kiểm tra PDI mới
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="mv-kpis">
        <div className="mv-kpi">
          <div className="mv-kpi-label">Kết quả Đạt / Lỗi</div>
          <div className="mv-kpi-val" style={{ color: record.failedCount > 0 ? 'var(--err)' : 'var(--ok)' }}>
            {record.passedCount} Đạt / {record.failedCount} Lỗi
          </div>
          <div className="mv-kpi-sub">Mẫu kiểm tra: <span className="mono">{record.templateCode}</span></div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">ODO &amp; Pin EV SOH</div>
          <div className="mv-kpi-val">{Number(record.odoKm || 0).toLocaleString('vi-VN')} km</div>
          <div className="mv-kpi-sub">Pin cao áp SOH: <strong>{record.batterySohPct != null ? `${record.batterySohPct}%` : '—'}</strong></div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Trạng thái Khắc phục (Rework)</div>
          <div className="mv-kpi-val" style={{ fontSize: 19, color: record.reworkStatus === 'Open' ? 'var(--warn)' : 'var(--ok)' }}>{record.reworkStatus}</div>
          <div className="mv-kpi-sub">{record.reworkCompletedAt ? `Hoàn tất: ${new Date(record.reworkCompletedAt).toLocaleString('vi-VN')}` : record.reworkRequired ? 'Đang chờ KCS ký chốt' : 'Không cần Rework'}</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Ảnh chụp Lỗi / KCS</div>
          <div className="mv-kpi-val" style={{ fontSize: 20 }}>{photos.length} ảnh</div>
          <div className="mv-kpi-sub">Bấm ảnh để phóng to Lightbox</div>
        </div>
      </div>

      {/* Rework Log & KCS Sign-Off */}
      <div className="mv-card">
        <div className="mv-card-head">
          <h3 className="mv-card-title"><Wrench size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />Nhật ký Rework &amp; Ký duyệt KCS</h3>
          <StatusBadge value={record.reworkStatus} />
        </div>
        <div style={{ padding: 12, borderRadius: 8, background: '#f8fafc', border: '1px solid var(--border)', fontSize: 13 }}>
          <strong>Ghi chú lỗi &amp; Khắc phục:</strong> {record.reworkNote || 'Không có lỗi phát sinh — Xe đạt tiêu chuẩn xuất kho.'}
        </div>

        {record.reworkStatus === 'Open' && (
          <form onSubmit={handleCompleteRework} className="mv-inline-panel ok">
            <div style={{ fontWeight: 700, marginBottom: 8, color: 'var(--ok)' }}>
              <ShieldCheck size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Ký duyệt KCS hoàn tất Rework &amp; Mở khóa phân bổ xe
            </div>
            <div className="mv-form-grid">
              <div className="mv-field">
                <label>Kỹ sư KCS nghiệm thu *</label>
                <input className="mv-input" required value={reworkInspector} onChange={(e) => setReworkInspector(e.target.value)} />
              </div>
              <div className="mv-field">
                <label>Biên bản nghiệm thu khắc phục *</label>
                <input className="mv-input" required value={reworkNote} onChange={(e) => setReworkNote(e.target.value)} placeholder="Đã xử lý sơn/điện/áp suất đạt chuẩn xuất xưởng 100%..." />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
              <button type="submit" className="btn ok" disabled={completingRework}>
                <CheckCircle2 size={14} /> {completingRework ? 'Đang ký KCS...' : 'Ký KCS & Chốt Rework Đạt'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Grouped Checklist Results */}
      <div className="mv-card">
        <div className="mv-card-head"><h3 className="mv-card-title">Chi tiết Kết quả Kiểm tra PDI Đa điểm theo Nhóm</h3></div>
        {parsedDetailGroups.length === 0 ? (
          <div style={{ color: '#64748b', padding: 14 }}>Phiếu PDI này không có danh sách chi tiết từng điểm.</div>
        ) : parsedDetailGroups.map(([groupName, items]) => (
          <div key={groupName} className="mv-pdi-group">
            <div className="mv-pdi-group-head">
              <strong>{groupName}</strong>
              <span className="badge neutral">{items.length} mục</span>
            </div>
            <div className="mv-table-wrap" style={{ border: 0, borderRadius: 0 }}>
              <table className="mv-table" data-no-row-detail="true">
                <thead><tr><th style={{ width: 90 }}>Mã</th><th>Hạng mục</th><th style={{ width: 96 }}>Mức độ</th><th style={{ width: 100 }}>Kết quả</th><th>Ghi chú</th></tr></thead>
                <tbody>
                  {items.map((it: any) => (
                    <tr key={it.itemCode} style={{ background: String(it.result).toLowerCase() === 'fail' ? '#fef2f2' : undefined }}>
                      <td className="mono">{it.itemCode}</td>
                      <td><strong>{it.itemName}</strong><div style={{ fontSize: 11, color: '#64748b' }}>Chuẩn: {it.expectedSpec}</div></td>
                      <td><StatusBadge value={it.severity} /></td>
                      <td><StatusBadge value={it.result} /></td>
                      <td>{it.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>

      {/* Defect & Rework Proof Photos */}
      <div className="mv-card">
        <div className="mv-card-head">
          <h3 className="mv-card-title"><Camera size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />Ảnh chụp Vết lỗi &amp; Nghiệm thu KCS ({photos.length})</h3>
        </div>
        <VinaImageUploader
          label={`Tải thêm ảnh lỗi / ảnh sau khắc phục Rework (${record.recordNo})`}
          value=""
          onChange={() => {
            notify(true, 'Đã tải ảnh kiểm tra PDI.');
            void loadDetailData();
          }}
          uploadEndpoint="/api/v1/media/upload"
          ownerType="pdi_record"
          ownerId={record.recordNo}
          removable={false}
          headers={{ Authorization: `Bearer ${getAccessToken()}`, 'X-Api-Key': getTenantApiKey() }}
        />
        {photos.length === 0 ? (
          <div style={{ marginTop: 12, padding: 16, borderRadius: 10, border: '1px dashed var(--border-strong)', textAlign: 'center', color: '#64748b' }}>
            Chưa có ảnh chụp lỗi hoặc ảnh nghiệm thu đính kèm cho phiếu <strong className="mono">{record.recordNo}</strong>.
          </div>
        ) : (
          <div className="mv-photo-grid">
            {photos.map((p: any, idx: number) => (
              <div key={p.id} className="mv-photo-card">
                <img
                  src={p.url}
                  alt={`Ảnh PDI #${idx + 1} — ${record.recordNo}`}
                  data-zoomable="1"
                  data-zoom-title={`Ảnh PDI ${record.recordNo} — #${idx + 1}`}
                  data-zoom-subtitle={`VIN ${record.vin} · KTV ${record.inspectorName}`}
                />
                <div className="mv-photo-meta">
                  <span className="mono">Ảnh #{idx + 1}</span>
                  <button type="button" className="btn outline xs" onClick={() => void handleDeletePhoto(p.id, p.ownerId || record.recordNo)}>
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

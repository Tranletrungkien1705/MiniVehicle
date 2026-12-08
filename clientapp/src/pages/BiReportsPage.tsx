import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { apiFetch, downloadExport } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/UiPrimitives';

export function BiReportsPage() {
  const { notify } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiFetch('/api/v1/reports/overview')
      .then(setData)
      .catch((e) => notify(false, e.message))
      .finally(() => setLoading(false));
  }, [notify]);

  const exportBi = async (kind: 'xlsx' | 'pdf') => {
    try {
      await downloadExport(`/api/v1/reports/bi.${kind}`, `bao-cao-bi-minivehicle.${kind}`);
      notify(true, `Đã tải xuống bao-cao-bi-minivehicle.${kind}`);
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  if (loading || !data) {
    return <div className="mv-card">Đang tổng hợp dữ liệu Báo cáo BI đa chiều...</div>;
  }

  const k = data.kpis || {};
  const agingBuckets: any[] = data.agingByBucket || [];
  const maxAgingCount = Math.max(1, ...agingBuckets.map((b) => b.count));
  const warrantyModels: any[] = data.warrantyByModel || [];
  const maxWarrantyCost = Math.max(1, ...warrantyModels.map((w) => w.totalApprovedVnd));

  return (
    <div>
      <div className="mv-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 className="mv-card-title" style={{ fontSize: 16 }}>
            Báo cáo Quản trị BI — Tồn kho (&gt;60d), Chất lượng PDI, Triệu hồi &amp; Chi phí Bảo hành
          </h2>
          <div style={{ fontSize: 12.5, color: '#64748b' }}>
            Phân tích trực tiếp từ DB PostgreSQL / SQLite · Xuất Excel đa sheet &amp; PDF chuẩn tiếng Việt
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn teal" onClick={() => void exportBi('xlsx')}>
            <FileSpreadsheet size={14} /> Xuất Excel BI (.xlsx)
          </button>
          <button type="button" className="btn" onClick={() => void exportBi('pdf')}>
            <FileText size={14} /> In / Tải PDF BI
          </button>
        </div>
      </div>

      <div className="mv-kpis">
        <div className="mv-kpi">
          <div className="mv-kpi-label">Cảnh báo Tồn kho &gt; 60 ngày</div>
          <div className="mv-kpi-val" style={{ color: k.over60DaysCount > 0 ? 'var(--err)' : 'var(--ok)' }}>
            {k.over60DaysCount} xe
          </div>
          <div className="mv-kpi-sub">Vốn đọng chưa giao: {Number(k.capitalLockedVnd || 0).toLocaleString('vi-VN')} đ</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Tỷ lệ Đạt PDI (FPY %)</div>
          <div className="mv-kpi-val" style={{ color: 'var(--teal)' }}>{k.pdiPassRatePct}%</div>
          <div className="mv-kpi-sub">Đạt: {k.pdiPassed} · Lỗi: {k.pdiFailed} · Chờ: {k.pdiPending}</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Tỷ lệ Hoàn tất Triệu hồi</div>
          <div className="mv-kpi-val">{k.recallCompletionPct}%</div>
          <div className="mv-kpi-sub">Đã khắc phục: {k.recallCompletedTotal} / {k.recallAffectedTotal} VIN</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Chi phí Bảo hành đã Duyệt</div>
          <div className="mv-kpi-val">{Number(k.warrantyApprovedVnd || 0).toLocaleString('vi-VN')} đ</div>
          <div className="mv-kpi-sub">Tổng {k.warrantyTotalClaims} hồ sơ bảo hành</div>
        </div>
      </div>

      <div className="mv-grid-2">
        <div className="mv-card">
          <div className="mv-card-head">
            <h3 className="mv-card-title">Tuổi Tồn kho theo Nhóm Ngày (Inventory Aging)</h3>
          </div>
          <svg viewBox="0 0 460 195" style={{ width: '100%', height: 'auto', display: 'block' }}>
            {agingBuckets.map((b, i) => {
              const barH = Math.max(6, (b.count / maxAgingCount) * 125);
              const x = 42 + i * 100;
              const y = 148 - barH;
              const fill = b.bucket === '>60d' ? '#dc2626' : b.bucket === '31-60d' ? '#d97706' : '#0f766e';
              return (
                <g key={b.bucket}>
                  <rect x={x} y={y} width={54} height={barH} rx={6} fill={fill} />
                  <text x={x + 27} y={y - 6} textAnchor="middle" fontSize={12} fontWeight={700} fill="#0f172a">
                    {b.count} xe
                  </text>
                  <text x={x + 27} y={168} textAnchor="middle" fontSize={11} fontWeight={600} fill="#475569">
                    {b.bucket}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="mv-card">
          <div className="mv-card-head">
            <h3 className="mv-card-title">Chi phí Bảo hành theo Dòng xe (VND)</h3>
          </div>
          <svg viewBox="0 0 480 195" style={{ width: '100%', height: 'auto', display: 'block' }}>
            {warrantyModels.slice(0, 6).map((w, i) => {
              const width = Math.max(8, (w.totalApprovedVnd / maxWarrantyCost) * 230);
              const y = 16 + i * 28;
              const lbl = w.model.length > 18 ? w.model.slice(0, 17) + '…' : w.model;
              return (
                <g key={w.model}>
                  <text x={4} y={y + 14} fontSize={10.5} fill="#334155">{lbl}</text>
                  <rect x={145} y={y + 2} width={width} height={16} rx={4} fill="#002c5f" />
                  <text x={152 + width} y={y + 14} fontSize={10.5} fontWeight={700} fill="#0f172a">
                    {Number(w.totalApprovedVnd).toLocaleString('vi-VN')} đ
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="mv-grid-2">
        <div className="mv-card">
          <div className="mv-card-head">
            <h3 className="mv-card-title">Danh sách Xe Tồn kho Cảnh báo &gt; 60 ngày</h3>
          </div>
          <div className="mv-table-wrap">
            <table className="mv-table">
              <thead>
                <tr>
                  <th>VIN</th>
                  <th>Model</th>
                  <th>Kho bãi</th>
                  <th>Tuổi tồn</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {(data.over60Vehicles || []).map((v: any) => (
                  <tr key={v.vin}>
                    <td className="mono"><strong>{v.vin}</strong></td>
                    <td>{v.model}</td>
                    <td>{v.storageCode || '—'}</td>
                    <td><span className="badge err">{v.days} ngày</span></td>
                    <td><StatusBadge value={v.status} /></td>
                  </tr>
                ))}
                {(!data.over60Vehicles || data.over60Vehicles.length === 0) && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: '#64748b' }}>Không có xe tồn quá 60 ngày.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mv-card">
          <div className="mv-card-head">
            <h3 className="mv-card-title">Tiến độ Thực thi Chiến dịch Triệu hồi (Recall %)</h3>
          </div>
          <div className="mv-table-wrap">
            <table className="mv-table">
              <thead>
                <tr>
                  <th>Chiến dịch</th>
                  <th>Mức độ</th>
                  <th>Thông báo / Ảnh hưởng</th>
                  <th>Hoàn tất %</th>
                </tr>
              </thead>
              <tbody>
                {(data.recallProgress || []).map((r: any) => (
                  <tr key={r.code}>
                    <td>
                      <strong className="mono">{r.code}</strong>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>{r.title}</div>
                    </td>
                    <td><StatusBadge value={r.severity} /></td>
                    <td>{r.notified} / {r.affected}</td>
                    <td>
                      <strong>{r.completionPct}%</strong> ({r.completed}/{r.affected})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="mv-card">
        <div className="mv-card-head">
          <h3 className="mv-card-title">Phân tích Tồn kho theo Bãi xe &amp; Chi phí Bảo hành theo Nhóm lỗi</h3>
        </div>
        <div className="mv-grid-2" style={{ marginBottom: 0 }}>
          <div className="mv-table-wrap">
            <table className="mv-table">
              <thead>
                <tr>
                  <th>Kho bãi</th>
                  <th>Tổng xe tồn</th>
                  <th>&gt; 60 ngày</th>
                  <th>TB ngày tồn</th>
                  <th>Giá vốn đọng (VND)</th>
                </tr>
              </thead>
              <tbody>
                {(data.agingByYard || []).map((y: any) => (
                  <tr key={y.storageCode}>
                    <td><strong>{y.storageCode}</strong></td>
                    <td className="tnum">{y.total}</td>
                    <td><span className={`badge ${y.over60 > 0 ? 'err' : 'ok'}`}>{y.over60}</span></td>
                    <td className="tnum">{y.avgDays} d</td>
                    <td className="tnum">{Number(y.capitalVnd || 0).toLocaleString('vi-VN')} đ</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mv-table-wrap">
            <table className="mv-table">
              <thead>
                <tr>
                  <th>Nhóm lỗi / Cụm chi tiết</th>
                  <th>Số lượng Claim</th>
                  <th>Tổng giá trị (VND)</th>
                </tr>
              </thead>
              <tbody>
                {(data.warrantyByFault || []).map((f: any) => (
                  <tr key={f.faultGroup}>
                    <td><strong>{f.faultGroup}</strong></td>
                    <td className="tnum">{f.count}</td>
                    <td className="tnum">{Number(f.totalCostVnd || 0).toLocaleString('vi-VN')} đ</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

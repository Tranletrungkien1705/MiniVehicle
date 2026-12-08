import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { apiFetch, downloadExport } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { StatusBadge } from '../components/UiPrimitives';

type BiTab = 'aging' | 'dealerAr' | 'logistics' | 'compliance' | 'warranty' | 'fleet';

export function BiReportsPage() {
  const { notify } = useAuth();
  const [tab, setTab] = useState<BiTab>('aging');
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
  const agingBuckets: any[] = data.agingDepreciation || data.agingByBucket || [];
  const maxAgingCount = Math.max(1, ...agingBuckets.map((b) => b.count));
  const warrantyModels: any[] = data.warrantyByModel || [];
  const maxWarrantyCost = Math.max(1, ...warrantyModels.map((w) => w.totalApprovedVnd));

  const over60Cols: ColumnDef<any>[] = [
    { key: 'vin', header: 'VIN', render: (r) => <strong className="mono">{r.vin}</strong> },
    { key: 'model', header: 'Dòng xe' },
    { key: 'storageCode', header: 'Kho bãi' },
    { key: 'days', header: 'Tuổi tồn', align: 'right', render: (r) => <span className="badge err">{r.days} ngày</span> },
    { key: 'wholesalePrice', header: 'Vốn sỉ (VND)', align: 'right', render: (r) => `${Number(r.wholesalePrice || 0).toLocaleString('vi-VN')} đ` },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> }
  ];

  const arCols: ColumnDef<any>[] = [
    { key: 'dealerCode', header: 'Mã ĐL', render: (r) => <strong className="mono">{r.dealerCode}</strong> },
    { key: 'dealerName', header: 'Tên Đại lý' },
    { key: 'dealerTier', header: 'Hạng' },
    { key: 'creditLimitVnd', header: 'Hạn mức TD', align: 'right', render: (r) => `${Number(r.creditLimitVnd || 0).toLocaleString('vi-VN')} đ` },
    { key: 'currentArVnd', header: 'Công nợ AR', align: 'right', render: (r) => `${Number(r.currentArVnd || 0).toLocaleString('vi-VN')} đ` },
    { key: 'utilizationPct', header: 'Sử dụng %', align: 'right', render: (r) => <strong className="tnum">{r.utilizationPct}%</strong> },
    { key: 'deliveredCount', header: 'Xe đã giao', align: 'right' },
    { key: 'riskLevel', header: 'Cảnh báo Rủi ro', render: (r) => <StatusBadge value={r.riskLevel} /> }
  ];

  const logisticsCols: ColumnDef<any>[] = [
    { key: 'transporterCode', header: 'Nhà xe', render: (r) => <strong className="mono">{r.transporterCode}</strong> },
    { key: 'totalTrips', header: 'Tổng chuyến', align: 'right' },
    { key: 'completed', header: 'Hoàn tất', align: 'right' },
    { key: 'inTransit', header: 'Đang chạy', align: 'right' },
    { key: 'settledFreightVnd', header: 'Cước đã chốt', align: 'right', render: (r) => `${Number(r.settledFreightVnd || 0).toLocaleString('vi-VN')} đ` },
    { key: 'damageClaimsCount', header: 'Khiếu nại', align: 'right' },
    { key: 'carrierLiabilityVnd', header: 'Nhà xe đền bù', align: 'right', render: (r) => `${Number(r.carrierLiabilityVnd || 0).toLocaleString('vi-VN')} đ` }
  ];

  const complianceCols: ColumnDef<any>[] = [
    { key: 'vin', header: 'VIN', render: (r) => <strong className="mono">{r.vin}</strong> },
    { key: 'model', header: 'Dòng xe' },
    { key: 'plateNo', header: 'Biển định danh', render: (r) => <span className="mono">{r.plateNo || 'Chưa biển'}</span> },
    { key: 'ownerName', header: 'Chủ sở hữu' },
    { key: 'inspectionExpiry', header: 'Hạn Đăng kiểm', render: (r) => r.inspectionExpiry ? new Date(r.inspectionExpiry).toLocaleDateString('vi-VN') : '—' },
    { key: 'minDaysLeft', header: 'Ngày còn lại', align: 'right' },
    { key: 'complianceStatus', header: 'Cảnh báo', render: (r) => <StatusBadge value={r.complianceStatus} /> }
  ];

  const tcoCols: ColumnDef<any>[] = [
    { key: 'vin', header: 'VIN', render: (r) => <strong className="mono">{r.vin}</strong> },
    { key: 'model', header: 'Dòng xe / NL', render: (r) => `${r.model} (${r.fuelType})` },
    { key: 'plateNo', header: 'Biển số', render: (r) => <span className="mono">{r.plateNo || '—'}</span> },
    { key: 'currentOdoKm', header: 'ODO (km)', align: 'right', render: (r) => Number(r.currentOdoKm || 0).toLocaleString('vi-VN') },
    { key: 'batterySohPct', header: 'Pin EV SOH%', align: 'right', render: (r) => r.batterySohPct != null ? `${r.batterySohPct}%` : 'N/A' },
    { key: 'totalOpCostVnd', header: 'Tổng TCO (VND)', align: 'right', render: (r) => `${Number(r.totalOpCostVnd || 0).toLocaleString('vi-VN')} đ` },
    { key: 'costPerKmVnd', header: 'Chi phí / km', align: 'right', render: (r) => `${Number(r.costPerKmVnd || 0).toLocaleString('vi-VN')} đ/km` }
  ];

  return (
    <div>
      <div className="mv-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 className="mv-card-title" style={{ fontSize: 16 }}>
            Hệ thống Báo cáo Quản trị BI 10 Góc nhìn (MiniVehicle Enterprise Analytics)
          </h2>
          <div style={{ fontSize: 12.5, color: '#64748b' }}>
            Aging &amp; Khấu hao · Công nợ AR · Vận tải OTD · Pháp lý VN 2026 · Bảo hành CPU &amp; Recall · TCO/km Đội xe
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
          <div className="mv-kpi-label">Tồn kho &gt; 60 ngày / Vốn đọng</div>
          <div className="mv-kpi-val" style={{ color: k.over60DaysCount > 0 ? 'var(--err)' : 'var(--ok)' }}>{k.over60DaysCount} xe</div>
          <div className="mv-kpi-sub">{Number(k.capitalLockedVnd || 0).toLocaleString('vi-VN')} đ</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">PDI FPY% / Doanh thu DO</div>
          <div className="mv-kpi-val" style={{ color: 'var(--teal)' }}>{k.pdiPassRatePct}%</div>
          <div className="mv-kpi-sub">DO: {Number(k.wholesaleRevenueVnd || 0).toLocaleString('vi-VN')} đ</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Vận tải OTD% / Recall%</div>
          <div className="mv-kpi-val">{k.logisticsOtdPct ?? 100}%</div>
          <div className="mv-kpi-sub">Recall hoàn tất: {k.recallCompletionPct}% · Khiếu nại mở: {k.damageClaimsOpenCount ?? 0}</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Cảnh báo ĐK / Bảo hành</div>
          <div className="mv-kpi-val">{k.complianceAlertsCount ?? 0} xe ĐK</div>
          <div className="mv-kpi-sub">BH duyệt: {Number(k.warrantyApprovedVnd || 0).toLocaleString('vi-VN')} đ · ĐNGT trễ &gt;48h: {k.docSlaBreachedCount ?? 0}</div>
        </div>
      </div>

      <div className="mv-card" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', padding: '10px 14px' }}>
        <button type="button" className={`btn xs ${tab === 'aging' ? '' : 'outline'}`} onClick={() => setTab('aging')}>1. Aging &amp; Khấu hao ({(data.over60Vehicles || []).length})</button>
        <button type="button" className={`btn xs ${tab === 'dealerAr' ? '' : 'outline'}`} onClick={() => setTab('dealerAr')}>2. Công nợ Đại lý AR ({(data.dealerArRisk || []).length})</button>
        <button type="button" className={`btn xs ${tab === 'logistics' ? '' : 'outline'}`} onClick={() => setTab('logistics')}>3. Vận tải &amp; Hư hỏng ({(data.logisticsBi || []).length})</button>
        <button type="button" className={`btn xs ${tab === 'compliance' ? '' : 'outline'}`} onClick={() => setTab('compliance')}>4. Radar ĐK/TT79 ({(data.complianceRadar || []).length})</button>
        <button type="button" className={`btn xs ${tab === 'warranty' ? '' : 'outline'}`} onClick={() => setTab('warranty')}>5. Bảo hành CPU &amp; Recall</button>
        <button type="button" className={`btn xs ${tab === 'fleet' ? '' : 'outline'}`} onClick={() => setTab('fleet')}>6. Đội xe TCO/km &amp; SOH% ({(data.fleetTco || []).length})</button>
      </div>

      {tab === 'aging' && (
        <>
          <div className="mv-grid-2">
            <div className="mv-card">
              <div className="mv-card-head"><h3 className="mv-card-title">Tuổi Tồn kho &amp; Chi phí Lưu kho/Khấu hao 5 Nhóm</h3></div>
              <svg viewBox="0 0 500 200" style={{ width: '100%', height: 'auto', display: 'block' }}>
                {agingBuckets.map((b, i) => {
                  const barH = Math.max(6, (b.count / maxAgingCount) * 120);
                  const x = 24 + i * 94;
                  const y = 148 - barH;
                  const fill = b.bucket.includes('90') || b.bucket === '61-90d' || b.bucket === '>60d' ? '#dc2626' : b.bucket === '31-60d' ? '#d97706' : '#0f766e';
                  return (
                    <g key={b.bucket}>
                      <rect x={x} y={y} width={54} height={barH} rx={6} fill={fill} />
                      <text x={x + 27} y={y - 6} textAnchor="middle" fontSize={12} fontWeight={700} fill="#0f172a">{b.count} xe</text>
                      <text x={x + 27} y={168} textAnchor="middle" fontSize={11} fontWeight={600} fill="#475569">{b.bucket}</text>
                    </g>
                  );
                })}
              </svg>
            </div>
            <div className="mv-card">
              <div className="mv-card-head"><h3 className="mv-card-title">Tồn kho &amp; Chi phí Vốn theo Bãi xe</h3></div>
              <div className="mv-table-wrap">
                <table className="mv-table">
                  <thead><tr><th>Kho bãi</th><th>Tổng</th><th>&gt;60d</th><th>TB ngày</th><th>Vốn đọng (VND)</th></tr></thead>
                  <tbody>
                    {(data.agingByYard || []).map((y: any) => (
                      <tr key={y.storageCode}><td><strong>{y.storageCode}</strong></td><td className="tnum">{y.total}</td><td><span className={`badge ${y.over60 > 0 ? 'err' : 'ok'}`}>{y.over60}</span></td><td className="tnum">{y.avgDays}d</td><td className="tnum">{Number(y.capitalVnd || 0).toLocaleString('vi-VN')} đ</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          <DataTable title="Danh sách Xe Tồn kho Cảnh báo > 60 ngày" rows={data.over60Vehicles || []} columns={over60Cols} searchPlaceholder="Tìm VIN, Model, kho..." />
        </>
      )}

      {tab === 'dealerAr' && (
        <DataTable title="Phân tích Hạn mức Tín dụng Đại lý & Rủi ro Công nợ (Floorplan AR)" rows={data.dealerArRisk || []} columns={arCols} searchPlaceholder="Tìm đại lý..." />
      )}

      {tab === 'logistics' && (
        <DataTable title="Hiệu suất Vận tải Xe lồng OTD%, Cước & Khiếu nại Hư hỏng" rows={data.logisticsBi || []} columns={logisticsCols} searchPlaceholder="Tìm nhà xe..." />
      )}

      {tab === 'compliance' && (
        <DataTable title="Radar Tuân thủ Đăng kiểm (TT47) & Biển Định danh (TT79/2024)" rows={data.complianceRadar || []} columns={complianceCols} searchPlaceholder="Tìm VIN, biển số, chủ xe..." />
      )}

      {tab === 'warranty' && (
        <div className="mv-grid-2">
          <div className="mv-card">
            <div className="mv-card-head"><h3 className="mv-card-title">Chi phí Bảo hành theo Dòng xe (VND)</h3></div>
            <svg viewBox="0 0 480 195" style={{ width: '100%', height: 'auto', display: 'block' }}>
              {warrantyModels.slice(0, 6).map((w, i) => {
                const width = Math.max(8, (w.totalApprovedVnd / maxWarrantyCost) * 230);
                const y = 16 + i * 28;
                const lbl = w.model.length > 18 ? w.model.slice(0, 17) + '…' : w.model;
                return (
                  <g key={w.model}>
                    <text x={4} y={y + 14} fontSize={10.5} fill="#334155">{lbl}</text>
                    <rect x={145} y={y + 2} width={width} height={16} rx={4} fill="#002c5f" />
                    <text x={152 + width} y={y + 14} fontSize={10.5} fontWeight={700} fill="#0f172a">{Number(w.totalApprovedVnd).toLocaleString('vi-VN')} đ</text>
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="mv-card">
            <div className="mv-card-head"><h3 className="mv-card-title">Tiến độ Thực thi Triệu hồi &amp; Bảo hành theo Đại lý</h3></div>
            <div className="mv-table-wrap">
              <table className="mv-table">
                <thead><tr><th>Chiến dịch / ĐL</th><th>Mức độ / Claims</th><th>Hoàn tất</th><th>Chi phí / %</th></tr></thead>
                <tbody>
                  {(data.recallProgress || []).map((r: any) => (
                    <tr key={r.code}><td><strong className="mono">{r.code}</strong></td><td><StatusBadge value={r.severity} /></td><td>{r.completed}/{r.affected}</td><td><strong>{r.completionPct}%</strong></td></tr>
                  ))}
                  {(data.warrantyByDealer || []).map((d: any) => (
                    <tr key={d.dealerCode}><td><strong>ĐL {d.dealerCode}</strong></td><td>{d.claimsCount} claims</td><td>RMA chờ: {d.pendingRma}</td><td className="tnum">CPU {Number(d.cpuVnd || 0).toLocaleString('vi-VN')} đ</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'fleet' && (
        <DataTable title="Phân tích TCO/km Đội xe & Tình trạng Pin Cao áp EV (SOH%)" rows={data.fleetTco || []} columns={tcoCols} searchPlaceholder="Tìm VIN, model, biển số..." />
      )}
    </div>
  );
}
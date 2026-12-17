import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, BarChart3, Car, ClipboardCheck, LogIn, Search, Truck, Wrench } from 'lucide-react';
import { apiFetch, downloadExport } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/UiPrimitives';
import { VinaWorkflowMap, useVinaPageExport } from '../vinacore-ui/index.js';

export function DashboardPage() {
  const { session, startSsoLogin, notify } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useVinaPageExport({
    title: 'Tổng quan Kho xe & Vòng đời VIN',
    onExportExcel: () => downloadExport('/api/v1/export/vehicles.xlsx', 'ho-so-xe-minivehicle.xlsx'),
    onExportPdf: () => downloadExport('/api/v1/export/vehicles.pdf', 'danh-sach-xe-minivehicle.pdf')
  }, []);

  useEffect(() => {
    if (!session?.authenticated) return;
    setLoading(true);
    Promise.all([apiFetch('/api/stats'), apiFetch('/api/events?take=15')])
      .then(([s, ev]) => {
        setStats(s);
        setEvents(ev.items || []);
      })
      .catch((e) => notify(false, e?.message || 'Không tải được dữ liệu tổng quan.'))
      .finally(() => setLoading(false));
  }, [session?.authenticated, notify]);

  const workflowSteps = [
    {
      id: 'B1',
      stepNo: 1,
      phase: 'input',
      title: 'Nhập kho Xe & Danh mục Model/VIN',
      subtitle: 'Đăng ký VIN mới vào bãi, đồng bộ spec/màu & tuổi tồn kho',
      role: 'Kho xe',
      count: stats?.inStock ?? 0,
      countLabel: 'xe tồn',
      status: 'ok',
      route: '/vehicles'
    },
    {
      id: 'B2',
      stepNo: 2,
      phase: 'process',
      title: 'Kiểm định Chất lượng PDI',
      subtitle: 'Kiểm tra checklist 2026 & xử lý Rework cho xe lỗi PDI',
      role: 'KCS',
      pendingCount: (stats?.pdiPending || 0) + (stats?.pdiFailed || 0),
      countLabel: 'chờ/lỗi PDI',
      status: (stats?.pdiFailed || 0) > 0 ? 'danger' : (stats?.pdiPending || 0) > 0 ? 'warn' : 'ok',
      route: '/pdi',
      passLabel: 'Kiểm tra Recall & Phân bổ',
      passRoute: '/recalls',
      failLabel: 'Xử lý Rework PDI 360',
      failRoute: '/pdi-360'
    },
    {
      id: 'B3',
      stepNo: 3,
      phase: 'approve',
      title: 'Kiểm tra Recall / Stop-Sale & Khóa VIN',
      subtitle: 'Chặn xuất kho VIN dính triệu hồi an toàn & khóa kiểm soát',
      role: 'Kiểm soát',
      pendingCount: stats?.stopSaleLocked ?? stats?.openRecalls ?? 0,
      countLabel: 'khóa/Recall',
      status: (stats?.stopSaleLocked || 0) > 0 ? 'danger' : 'ok',
      route: '/recalls',
      passLabel: 'Phát hành Lệnh DO',
      passRoute: '/delivery-orders',
      failLabel: 'Khóa Stop-Sale & Triệu hồi',
      failRoute: '/recalls'
    },
    {
      id: 'B4',
      stepNo: 4,
      phase: 'process',
      title: 'Lệnh Giao xe Sỉ/Lẻ (DO)',
      subtitle: 'Phát hành DO phân bổ đại lý, kiểm tra hạn mức công nợ AR',
      role: 'Điều phối',
      count: stats?.doOpen ?? stats?.deliveryOrders ?? 0,
      countLabel: 'lệnh DO',
      status: (stats?.doOpen || 0) > 0 ? 'warn' : 'ok',
      route: '/delivery-orders',
      passLabel: 'Điều xe Lồng 3PL',
      passRoute: '/transports',
      failLabel: 'Thu hồi / Giữ hồ sơ xe',
      failRoute: '/retrieves'
    },
    {
      id: 'B5',
      stepNo: 5,
      phase: 'process',
      title: 'Điều xe Lồng & Vận tải',
      subtitle: 'Lập chuyến xe lồng 3PL, theo dõi OTD & chứng từ vận chuyển',
      role: 'Logistics',
      count: stats?.openTransports ?? 0,
      countLabel: 'chuyến mở',
      status: (stats?.openTransports || 0) > 0 ? 'warn' : 'ok',
      route: '/transports',
      passLabel: 'Nghiệm thu Bàn giao',
      passRoute: '/minutes',
      failLabel: 'Khiếu nại / Bảo hành',
      failRoute: '/claims'
    },
    {
      id: 'B6',
      stepNo: 6,
      phase: 'finance',
      title: 'Biên bản Bàn giao & Kích hoạt BH',
      subtitle: 'Nghiệm thu giao nhận tại đại lý, kích hoạt bảo hành & đăng kiểm',
      role: 'Đại lý',
      count: stats?.minutesOpen ?? stats?.delivered ?? 0,
      countLabel: 'biên bản',
      status: 'ok',
      route: '/minutes',
      passLabel: 'Báo cáo Tuổi kho & FPY',
      passRoute: '/reports',
      failLabel: 'Tiếp nhận Claim Bảo hành',
      failRoute: '/claims'
    },
    {
      id: 'B7',
      stepNo: 7,
      phase: 'done',
      title: 'Báo cáo Tuổi kho & FPY PDI',
      subtitle: 'Giám sát tồn >60 ngày, FPY PDI% & hiệu suất vận tải/bảo hành',
      role: 'Quản lý',
      count: stats?.pdiFpyPct != null ? `${stats.pdiFpyPct}%` : '—',
      countLabel: `FPY · >60d: ${stats?.agingOver60 ?? 0}`,
      status: (stats?.agingOver60 || 0) > 0 ? 'warn' : 'ok',
      route: '/reports'
    }
  ];

  if (!session?.authenticated) {
    return (
      <div>
        <VinaWorkflowMap
          title="Luồng Quản trị Kho xe, PDI & Logistics (7 Bước Đầu – Cuối)"
          subtitle="Đăng nhập MiniSSO để xem số liệu sống theo thời gian thực hoặc bấm từng bước để điều hướng."
          steps={workflowSteps}
          activeStepId="B1"
          onSelectStep={(step: any) => step?.route && navigate(step.route)}
        />
        <div className="mv-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ margin: '0 0 6px', fontSize: 20, color: 'var(--brand)' }}>
              MiniVehicle — Hệ thống Quản trị Vòng đời Xe VIN, PDI, Triệu hồi &amp; Đội xe
            </h2>
            <p style={{ margin: 0, color: 'var(--text-secondary)', maxWidth: 740 }}>
              Nền tảng 100% React SPA quản lý toàn diện từ Nhập cảng/Nhà máy → PDI Checklist → Phân bổ Đại lý → Lệnh giao xe DO &amp; Xe lồng →
              Đăng ký Biển số &amp; Đăng kiểm VN 2026 → Bảo hành, Triệu hồi &amp; Fleet Telemetry.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={() => startSsoLogin()}>
              <LogIn size={14} /> Đăng nhập MiniSSO
            </button>
            <Link to="/lookup" className="btn outline" style={{ textDecoration: 'none' }}>
              <Search size={14} /> Tra cứu VIN công khai
            </Link>
          </div>
        </div>

        <div className="mv-kpis">
          <div className="mv-kpi">
            <div className="mv-kpi-label">Vòng đời VIN 11 Giai đoạn</div>
            <div className="mv-kpi-val">E2E</div>
            <div className="mv-kpi-sub">FactoryOrder → YardIn → PDI → Dealer → InService</div>
          </div>
          <div className="mv-kpi">
            <div className="mv-kpi-label">Master Data Chuẩn hóa</div>
            <div className="mv-kpi-val">7 Danh mục</div>
            <div className="mv-kpi-sub">Dòng xe, Màu, Kho bãi, Đại lý, Chính sách BH, Nhà xe, PDI</div>
          </div>
          <div className="mv-kpi">
            <div className="mv-kpi-label">Xuất Báo cáo Chuẩn Thực</div>
            <div className="mv-kpi-val">.XLSX &amp; .PDF</div>
            <div className="mv-kpi-sub">Nút xuất Excel / PDF luôn sẵn trên thanh công cụ đầu trang</div>
          </div>
          <div className="mv-kpi">
            <div className="mv-kpi-label">Báo cáo Quản trị BI</div>
            <div className="mv-kpi-val">4+ Chiều</div>
            <div className="mv-kpi-sub">Tuổi tồn kho &gt;60d, Tỷ lệ PDI, Tiến độ Recall, Chi phí BH</div>
          </div>
        </div>
      </div>
    );
  }

  const byModel: { model: string; count: number }[] = stats?.byModel || [];
  const maxModel = Math.max(1, ...byModel.map((m) => m.count));

  const statusSlices = [
    { label: 'Trong kho', value: stats?.inStock || 0, color: '#0284c7' },
    { label: 'Đã phân bổ', value: stats?.allocated || 0, color: '#d97706' },
    { label: 'Đang giao', value: stats?.onDelivery || 0, color: '#7c3aed' },
    { label: 'Đã bàn giao', value: stats?.delivered || 0, color: '#059669' }
  ];
  const totalVehicles = stats?.total || 0;

  return (
    <div>
      <VinaWorkflowMap
        title="Luồng Quản trị Kho xe, PDI & Logistics (7 Bước Đầu – Cuối)"
        subtitle="Theo dõi số liệu sống từ Nhập kho VIN → PDI → Stop-Sale → DO → Xe lồng → Biên bản & FPY PDI."
        steps={workflowSteps}
        activeStepId="B1"
        onSelectStep={(step: any) => step?.route && navigate(step.route)}
      />

      <div className="mv-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 className="mv-card-title" style={{ fontSize: 16 }}>Trung tâm Điều hành Kho xe &amp; Vòng đời VIN</h2>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            Cập nhật theo thời gian thực · Truy cập nhanh các luồng nghiệp vụ trọng yếu
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link to="/vehicles" className="btn" style={{ textDecoration: 'none' }}><Car size={14} /> Quản lý VIN</Link>
          <Link to="/pdi" className="btn outline" style={{ textDecoration: 'none' }}><ClipboardCheck size={14} /> Kiểm tra PDI</Link>
          <Link to="/reports" className="btn outline" style={{ textDecoration: 'none' }}><BarChart3 size={14} /> Báo cáo BI</Link>
        </div>
      </div>

      <div className="mv-kpis">
        <div className="mv-kpi">
          <div className="mv-kpi-label">Tổng số xe (VIN)</div>
          <div className="mv-kpi-val">{loading ? '...' : totalVehicles}</div>
          <div className="mv-kpi-sub">PDI đạt: {stats?.pdiPassed ?? 0} · Chờ PDI: {stats?.pdiPending ?? 0}</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Tồn kho &amp; Phân bổ</div>
          <div className="mv-kpi-val">{(stats?.inStock || 0) + (stats?.allocated || 0)}</div>
          <div className="mv-kpi-sub">Kho: {stats?.inStock ?? 0} · Phân bổ ĐL: {stats?.allocated ?? 0}</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Lệnh giao &amp; Vận tải</div>
          <div className="mv-kpi-val">{stats?.deliveryOrders ?? 0}</div>
          <div className="mv-kpi-sub">Chuyến xe lồng đang mở: {stats?.openTransports ?? 0}</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Bảo hành &amp; Triệu hồi</div>
          <div className="mv-kpi-val">{(stats?.openClaims || 0) + (stats?.openRecalls || 0)}</div>
          <div className="mv-kpi-sub">Claim mở: {stats?.openClaims ?? 0} · Recall mở: {stats?.openRecalls ?? 0}</div>
        </div>
      </div>

      <div className="mv-grid-2">
        <div className="mv-card">
          <div className="mv-card-head">
            <h3 className="mv-card-title">Phân bố Xe theo Dòng xe (Model)</h3>
          </div>
          <svg viewBox="0 0 520 210" style={{ width: '100%', height: 'auto', display: 'block' }}>
            {[0, 0.5, 1].map((t) => {
              const y = 18 + 150 * (1 - t);
              return (
                <g key={t}>
                  <line x1={38} y1={y} x2={508} y2={y} stroke="#e2e8f0" strokeDasharray={t === 0 ? '' : '3 3'} />
                  <text x={32} y={y + 4} textAnchor="end" fontSize={10} fill="#64748b">
                    {Math.round(maxModel * t)}
                  </text>
                </g>
              );
            })}
            {byModel.map((d, i) => {
              const step = 470 / Math.max(1, byModel.length);
              const bw = Math.min(36, step * 0.55);
              const bh = Math.max(4, (d.count / maxModel) * 150);
              const x = 38 + i * step + (step - bw) / 2;
              const y = 18 + 150 - bh;
              const lbl = d.model.length > 10 ? d.model.slice(0, 9) + '…' : d.model;
              return (
                <g key={d.model}>
                  <rect x={x} y={y} width={bw} height={bh} rx={4} fill="#002c5f" />
                  <text x={x + bw / 2} y={y - 4} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#0f172a">
                    {d.count}
                  </text>
                  <text x={x + bw / 2} y={190} textAnchor="middle" fontSize={9.5} fill="#64748b">
                    {lbl}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="mv-card">
          <div className="mv-card-head">
            <h3 className="mv-card-title">Tỷ trọng Trạng thái Vòng đời VIN</h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 22, flexWrap: 'wrap' }}>
            <svg width={160} height={160} viewBox="0 0 160 160">
              <circle cx={80} cy={80} r={54} fill="none" stroke="#f1f5f9" strokeWidth={20} />
              {(() => {
                const c = 2 * Math.PI * 54;
                const denom = Math.max(1, totalVehicles);
                let off = 0;
                return statusSlices.map((s) => {
                  const frac = s.value / denom;
                  const el = (
                    <circle
                      key={s.label}
                      cx={80}
                      cy={80}
                      r={54}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={20}
                      strokeDasharray={`${frac * c} ${c}`}
                      strokeDashoffset={-off}
                      transform="rotate(-90 80 80)"
                    />
                  );
                  off += frac * c;
                  return el;
                });
              })()}
              <text x={80} y={76} textAnchor="middle" fontSize={22} fontWeight={800} fill="#0f172a">
                {totalVehicles}
              </text>
              <text x={80} y={94} textAnchor="middle" fontSize={10} fill="#64748b">
                Tổng VIN
              </text>
            </svg>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
              {statusSlices.map((s) => (
                <div key={s.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 3, background: s.color, display: 'inline-block' }} />
                    {s.label}
                  </span>
                  <strong className="tnum">{s.value} xe</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mv-card">
        <div className="mv-card-head">
          <h3 className="mv-card-title">Nhật ký Vòng đời Xe gần nhất</h3>
          <div style={{ display: 'flex', gap: 8 }}>
            <Link to="/transports" className="btn outline xs" style={{ textDecoration: 'none' }}><Truck size={13} /> Xe lồng</Link>
            <Link to="/claims" className="btn outline xs" style={{ textDecoration: 'none' }}><Wrench size={13} /> Bảo hành</Link>
            <Link to="/recalls" className="btn outline xs" style={{ textDecoration: 'none' }}><AlertTriangle size={13} /> Triệu hồi</Link>
          </div>
        </div>
        <div className="mv-table-wrap">
          <table className="mv-table">
            <thead>
              <tr>
                <th>Thời gian</th>
                <th>Số khung VIN</th>
                <th>Sự kiện</th>
                <th>Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td className="mono">{new Date(ev.at).toLocaleString('vi-VN')}</td>
                  <td className="mono"><strong>{ev.vin}</strong></td>
                  <td><StatusBadge value={ev.kind} /></td>
                  <td>{ev.note || '—'}</td>
                </tr>
              ))}
              {events.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', color: '#64748b', padding: 18 }}>
                    Chưa có sự kiện nào.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch, downloadExport } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/UiPrimitives';
import { VinaScene } from '../scene/VinaScene.jsx';
import { VinaWorkflowMap, useVinaPageExport } from '../vinacore-ui/index.js';

const pct = (v: number) => Number(v).toLocaleString(document.documentElement.lang === 'en' ? 'en-US' : 'vi-VN', { maximumFractionDigits: 1 });
const loadScene = () => import('../scene/parking.js');

/** Mỗi mảng tự tải: hỏng mảng nào báo ở mảng đó. */
function useFeed(url: string, on: boolean) {
  const [feed, setFeed] = useState<{ data: any; error: string }>({ data: null, error: '' });
  const reload = useCallback(() => {
    if (!on) return;
    setFeed((f) => ({ ...f, error: '' }));
    apiFetch(url).then((data: any) => setFeed({ data, error: '' })).catch((e: any) => setFeed((f) => ({ ...f, error: e?.message || 'máy chủ không trả lời' })));
  }, [url, on]);
  useEffect(() => { reload(); }, [reload]);
  return { ...feed, reload };
}
const Retry = ({ feed }: { feed: { error: string; reload: () => void } }) =>
  feed.error ? <p className="bx-err" role="alert">Chưa tải được: {feed.error} <button type="button" onClick={feed.reload}>Thử lại</button></p> : null;
const Num = ({ v }: { v: any }) => (v == null ? <i className="bx-wait" aria-label="Đang tải" /> : <>{v}</>);

export function DashboardPage() {
  const { session, startSsoLogin } = useAuth();
  const navigate = useNavigate();
  const signedIn = Boolean(session?.authenticated);
  const main = useFeed('/api/stats', signedIn);
  const log = useFeed('/api/events?take=8', signedIn);
  const stats = main.data;

  useVinaPageExport({
    title: 'Tổng quan Kho xe & Vòng đời VIN',
    onExportExcel: () => downloadExport('/api/v1/export/vehicles.xlsx', 'ho-so-xe-minivehicle.xlsx'),
    onExportPdf: () => downloadExport('/api/v1/export/vehicles.pdf', 'danh-sach-xe-minivehicle.pdf')
  }, []);

  const decks = [
    { label: 'Chờ kiểm tra', n: stats?.pdiPending, to: '/pdi' },
    { label: 'Trong kho', n: stats?.inStock, to: '/vehicles' },
    { label: 'Đã phân bổ', n: stats?.allocated, to: '/vehicles' },
    { label: 'Đang giao', n: stats?.onDelivery, to: '/delivery-orders' },
    { label: 'Đã bàn giao', n: stats?.delivered, to: '/minutes' }
  ];
  const scene = useMemo(() => (stats ? { floors: [stats.pdiPending, stats.inStock, stats.allocated, stats.onDelivery], gone: stats.delivered } : {}), [stats]);
  const items = decks.map((d) => ({ label: d.label, note: d.n == null ? '' : `${d.n} xe` }));

  const byModel: { model: string; count: number }[] = stats?.byModel || [];
  const maxModel = Math.max(1, ...byModel.map((m) => m.count));
  const todo = (stats ? [
    [stats.stopSaleLocked, 'xe đang khóa bán', '/recalls'],
    [stats.pdiFailed, 'xe chưa đạt kiểm tra', '/pdi'],
    [stats.agingOver60, 'xe nằm kho quá 60 ngày', '/reports'],
    [stats.doOpen, 'lệnh giao chưa xong', '/delivery-orders'],
    [stats.minutesOpen, 'biên bản chờ ký', '/minutes'],
    [stats.openClaims, 'yêu cầu bảo hành mở', '/claims'],
    [stats.openTransports, 'chuyến xe lồng đang chạy', '/transports']
  ] : []).filter(([n]) => (n as number) > 0) as [number, string, string][];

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
      count: stats?.pdiFpyPct != null ? `${pct(stats.pdiFpyPct)}%` : '—',
      countLabel: `FPY · >60d: ${stats?.agingOver60 ?? 0}`,
      status: (stats?.agingOver60 || 0) > 0 ? 'warn' : 'ok',
      route: '/reports'
    }
  ];

  return (
    <div className="bx" data-dash="nen-ban-do">
      <section className="bx-map" aria-label="Bãi xe theo trạng thái">
        <VinaScene load={loadScene} data={scene} items={items} onPick={(i) => navigate(decks[i].to)} label="Số xe ở từng tầng" />
        <aside className="bx-side">
          <h1>Xe trong kho</h1>
          {signedIn ? (
            <>
              <strong className="bx-big"><Num v={stats?.inStock} /></strong>
              <Retry feed={main} />
              <dl>
                <div><dt>Tổng hồ sơ xe</dt><dd><Num v={stats?.total} /></dd></div>
                <div><dt>Đạt kiểm tra ngay lần đầu</dt><dd><Num v={stats && (stats.pdiFpyPct == null ? 'Chưa có' : `${pct(stats.pdiFpyPct)}%`)} /></dd></div>
                <div><dt>Đợt triệu hồi đang mở</dt><dd><Num v={stats?.openRecalls} /></dd></div>
              </dl>
              <button type="button" className="bx-cta" onClick={() => navigate('/vehicles')}>Mở kho xe</button>
              <button type="button" className="bx-link" onClick={() => navigate('/delivery-orders')}>Lập lệnh giao</button>
            </>
          ) : (
            <>
              <p>Đăng nhập để xem số xe ở từng tầng. Tra cứu bảo hành và triệu hồi theo số khung thì không cần tài khoản.</p>
              <button type="button" className="bx-cta" onClick={() => startSsoLogin()}>Đăng nhập</button>
              <button type="button" className="bx-link" onClick={() => navigate('/lookup')}>Tra cứu số khung</button>
            </>
          )}
        </aside>
      </section>

      {signedIn && (
        <>
          <section className="bx-todo" aria-label="Việc cần xử lý">
            <h2>Cần xử lý</h2>
            {stats && !todo.length && <p className="bx-none">Không còn việc tồn.</p>}
            <ul>{todo.map(([n, text, to]) => <li key={text}><button type="button" onClick={() => navigate(to)}><b>{n}</b>{text}</button></li>)}</ul>
          </section>

          <div className="bx-two">
            <section aria-label="Xe theo dòng">
              <h2>Xe theo dòng</h2>
              {stats && !byModel.length && <p className="bx-none">Chưa có xe nào trong hồ sơ.</p>}
              <ol className="bx-bays">
                {byModel.map((m) => (
                  <li key={m.model}><span>{m.model}</span><i style={{ width: `${(m.count / maxModel) * 100}%`, backgroundSize: `${100 / m.count}% 100%` }} /><b>{m.count}</b></li>
                ))}
              </ol>
            </section>
            <section aria-label="Diễn biến gần nhất">
              <h2>Diễn biến gần nhất</h2>
              <Retry feed={log} />
              {log.data && !log.data.items?.length && <p className="bx-none">Chưa có sự kiện nào.</p>}
              <ol className="bx-log">
                {(log.data?.items || []).map((ev: any) => (
                  <li key={ev.id}><button type="button" onClick={() => navigate(`/vehicles/${encodeURIComponent(ev.vin)}`)}>
                    <time dateTime={ev.at}>{new Date(ev.at).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</time>
                    <span><strong>{ev.vin}</strong> <StatusBadge value={ev.kind} />{ev.note && <small>{ev.note}</small>}</span>
                  </button></li>
                ))}
              </ol>
            </section>
          </div>
        </>
      )}

      <div className="bx-flow">
        <VinaWorkflowMap
          title="Quy trình kho xe, 7 bước"
          subtitle="Từ nhập kho đến bàn giao và bảo hành."
          steps={workflowSteps}
          activeStepId="B1"
          onSelectStep={(step: any) => step?.route && navigate(step.route)}
        />
      </div>
    </div>
  );
}

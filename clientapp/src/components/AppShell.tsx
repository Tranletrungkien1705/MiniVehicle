import React, { useEffect, useMemo, useState } from 'react';
import {
  VinaLanguageSwitcher,
  VinaNotifBell,
  VinaRowDetailHost,
  useVinaPageExportContext
} from '../vinacore-ui/index.js';
import { VinaSkyTopbar } from '../vinacore-ui/components/VinaSkyTopbar.jsx';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  CarFront,
  FileSpreadsheet,
  FileText,
  LogIn,
  LogOut,
  Search,
  UserCircle2
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { Modal } from './UiPrimitives';
import { VehicleChrome, VehiclePending } from './vehicleMotion';

interface NavItem {
  to: string;
  label: string;
  group: string;
  groupId: string;
}

const TIER_1 = 'Nhập kho & Kiểm tra';
const TIER_2 = 'Cảnh báo & Giao xe';
const TIER_3 = 'Bàn giao & Bảo hành';
const TIER_4 = 'Danh mục';

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Trang chủ Kho & Vận tải', group: TIER_1, groupId: 'inbound' },
  { to: '/vehicles', label: 'Nhập kho & Hành trình xe (VIN)', group: TIER_1, groupId: 'inbound' },
  { to: '/lookup', label: 'Tra cứu xe theo số VIN', group: TIER_1, groupId: 'inbound' },
  { to: '/pdi', label: 'Kiểm tra chất lượng xe trước giao', group: TIER_1, groupId: 'inbound' },
  { to: '/pdi-360', label: 'PDI 360° & Khóa Giao xe', group: TIER_1, groupId: 'inbound' },

  { to: '/recalls', label: 'Triệu hồi, Dừng bán & Khóa xe', group: TIER_2, groupId: 'dispatch' },
  { to: '/delivery-orders', label: 'Lệnh giao xe (sỉ/lẻ)', group: TIER_2, groupId: 'dispatch' },
  { to: '/transfers', label: 'Điều chuyển Kho / Đại lý', group: TIER_2, groupId: 'dispatch' },
  { to: '/transports', label: 'Điều xe Lồng & Vận tải', group: TIER_2, groupId: 'dispatch' },
  { to: '/docreqs', label: 'Hồ sơ giấy tờ giao xe', group: TIER_2, groupId: 'dispatch' },

  { to: '/minutes', label: 'Biên bản Giao nhận & BH', group: TIER_3, groupId: 'warranty' },
  { to: '/retrieves', label: 'Thu hồi Xe về kho', group: TIER_3, groupId: 'warranty' },
  { to: '/claims', label: 'Thẩm định Bảo hành', group: TIER_3, groupId: 'warranty' },
  { to: '/fleet', label: 'Theo dõi km chạy & Đăng kiểm', group: TIER_3, groupId: 'warranty' },
  { to: '/reports', label: 'Báo cáo tồn kho & chất lượng', group: TIER_3, groupId: 'warranty' },

  { to: '/masters/models', label: 'Dòng xe & Phiên bản', group: TIER_4, groupId: 'masters' },
  { to: '/masters/colors', label: 'Bảng màu Sơn & Nội thất', group: TIER_4, groupId: 'masters' },
  { to: '/masters/storages', label: 'Kho bãi & Bãi xe', group: TIER_4, groupId: 'masters' },
  { to: '/masters/dealers', label: 'Mạng lưới Đại lý', group: TIER_4, groupId: 'masters' },
  { to: '/masters/warranty-policies', label: 'Chính sách Bảo hành', group: TIER_4, groupId: 'masters' },
  { to: '/masters/frt-rates', label: 'Giờ công sửa chuẩn', group: TIER_4, groupId: 'masters' },
  { to: '/masters/transporters', label: 'Nhà xe & Xe lồng', group: TIER_4, groupId: 'masters' },
  { to: '/masters/routes', label: 'Tuyến vận tải & Cước', group: TIER_4, groupId: 'masters' },
  { to: '/masters/pdi-templates', label: 'Bộ tiêu chí kiểm tra xe', group: TIER_4, groupId: 'masters' },
  { to: '/masters/reg-centers', label: 'Cơ quan CSGT & ĐK', group: TIER_4, groupId: 'masters' },
  { to: '/masters/fee-schedules', label: 'Biểu phí Trước bạ', group: TIER_4, groupId: 'masters' },
  { to: '/masters/owners', label: 'Chủ xe & Biển TT79', group: TIER_4, groupId: 'masters' },
  { to: '/masters/fleets', label: 'Nhóm Đội xe DN', group: TIER_4, groupId: 'masters' },
  { to: '/masters/maintenance-plans', label: 'Định mức Bảo dưỡng', group: TIER_4, groupId: 'masters' }
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { session, loading, startSsoLogin, logout, notify } = useAuth();
  const { exportConfig } = useVinaPageExportContext();
  const location = useLocation();
  const navigate = useNavigate();
  const [ssoError, setSsoError] = useState<string>(() => {
    try {
      return new URLSearchParams(window.location.search).get('sso_error') || '';
    } catch {
      return '';
    }
  });
  const checked = !loading;
  const isPublicLookup = location.pathname === '/lookup';

  useEffect(() => {
    if (!ssoError) return;
    const params = new URLSearchParams(window.location.search);
    params.delete('sso_error');
    const clean = `${window.location.pathname}${params.toString() ? `?${params}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', clean);
  }, [ssoError]);

  const ssoRetrying = Boolean(
    ssoError &&
      (() => {
        try {
          return sessionStorage.getItem('vc_sso_retried') !== '1';
        } catch {
          return false;
        }
      })()
  );

  useEffect(() => {
    if (session?.authenticated) {
      try { sessionStorage.removeItem('vc_sso_retried'); } catch (err) { console.warn('[VinaCore]', err instanceof Error ? err.message : err); }
      return;
    }
    if (isPublicLookup || !checked) return;
    if (!ssoError) {
      startSsoLogin();
      return;
    }
    try {
      if (sessionStorage.getItem('vc_sso_retried') !== '1') {
        const t = setTimeout(() => {
          try { sessionStorage.setItem('vc_sso_retried', '1'); } catch (err) { console.warn('[VinaCore]', err instanceof Error ? err.message : err); }
          startSsoLogin();
        }, 1200);
        return () => clearTimeout(t);
      }
    } catch (err) { console.warn('[VinaCore]', err instanceof Error ? err.message : err); }
  }, [isPublicLookup, checked, session?.authenticated, ssoError, startSsoLogin]);

  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [exportBusy, setExportBusy] = useState<'xlsx' | 'pdf' | ''>('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdQuery('');
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setSessionModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const currentItem = useMemo(() => {
    const exact = NAV_ITEMS.find((it) => it.to === location.pathname);
    if (exact) return exact;
    if (location.pathname === '/delivery-minutes' || location.pathname.startsWith('/delivery-minutes/')) {
      return NAV_ITEMS.find((it) => it.to === '/minutes') || NAV_ITEMS[0];
    }
    const prefix = NAV_ITEMS.find((it) => it.to !== '/' && location.pathname.startsWith(`${it.to}/`));
    return prefix || NAV_ITEMS[0];
  }, [location.pathname]);

  const topbarGroups = useMemo(() => {
    const map = new Map<string, { id: string; label: string; items: Array<{ id: string; label: string; to: string; end?: boolean }> }>();
    for (const item of NAV_ITEMS) {
      let g = map.get(item.groupId);
      if (!g) {
        g = { id: item.groupId, label: item.group, items: [] };
        map.set(item.groupId, g);
      }
      g.items.push({
        id: item.to,
        label: item.label,
        to: item.to,
        end: item.to === '/'
      });
    }
    return Array.from(map.values());
  }, []);

  const handleScreenExport = async (kind: 'xlsx' | 'pdf') => {
    if (exportBusy) return;
    const handler = kind === 'xlsx' ? exportConfig?.onExportExcel : exportConfig?.onExportPdf;
    if (!handler) {
      notify(false, `Màn hình "${currentItem.label}" đang tải dữ liệu để xuất ${kind.toUpperCase()}. Vui lòng thử lại sau giây lát.`);
      return;
    }
    setExportBusy(kind);
    try {
      await handler();
      notify(true, `Đã xuất ${kind === 'xlsx' ? 'Excel (.xlsx)' : 'PDF (.pdf)'} cho màn hình: ${exportConfig?.title || currentItem.label}.`);
    } catch (e: any) {
      notify(false, e?.message || 'Xuất tệp thất bại.');
    } finally {
      setExportBusy('');
    }
  };

  const ssoPortalUrl = session?.ssoPortalUrl || 'https://minisso-pw2f.onrender.com/portal';
  const ssoAuthority = session?.ssoAuthority || 'https://minisso-pw2f.onrender.com';
  const ssoRegisterUrl = session?.ssoRegisterUrl || 'https://minisso-pw2f.onrender.com/register';
  const hasExport = !isPublicLookup && Boolean(exportConfig?.onExportExcel || exportConfig?.onExportPdf);

  if (!isPublicLookup && (!checked || (!session?.authenticated && (!ssoError || ssoRetrying)))) {
    return (
      <VehiclePending full scene="session" label="Đang đồng bộ phiên đăng nhập tập trung MiniSSO..." />
    );
  }

  if (!isPublicLookup && !session?.authenticated) {
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: '#0f172a', padding: 16 }}>
        <div className="mv-card" style={{ maxWidth: 480, textAlign: 'center', padding: 28, margin: 0 }}>
          <h2 style={{ margin: '0 0 8px', fontSize: 19, fontWeight: 800 }}>MiniVehicle — Kho xe VIN, PDI, Bảo hành &amp; Đội xe</h2>
          <p style={{ margin: '0 0 18px', color: '#475569', lineHeight: 1.55 }}>
            Đăng nhập tập trung MiniSSO chưa hoàn tất ({ssoError}). Vui lòng thử lại.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={() => { setSsoError(''); startSsoLogin(); }} style={{ minWidth: 220 }}>
              Đăng nhập qua MiniSSO
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <VehicleChrome>
      <VinaRowDetailHost />
      <VinaSkyTopbar
        brandName="MiniVehicle"
        brandSub=""
        brandMark="MV"
        brandIcon={<CarFront size={17} strokeWidth={1.8} aria-hidden="true" />}
        onBrandClick={() => navigate('/')}
        groups={topbarGroups}
        activePath={location.pathname}
        onNavigate={(item: any) => { if (item?.to) navigate(item.to); }}
        showAppSwitcher={true}
        rightSlot={
          <>
            <VinaNotifBell />
            <VinaLanguageSwitcher />
            <button type="button" className="mv-top-btn mv-cmd-btn" data-suite-action="search" aria-label="Tìm nhanh màn hình" onClick={() => { setCmdQuery(''); setCmdOpen(true); }} title="Ctrl+K">
              <Search size={16} aria-hidden="true" /> <span>Ctrl+K</span>
            </button>
            <button
              type="button"
              className="mv-top-btn mv-user-btn" data-suite-action="account" aria-label="Tài khoản MiniSSO"
              onClick={() => (session?.authenticated ? setSessionModalOpen(true) : startSsoLogin())}
            >
              {session?.authenticated
                ? <><UserCircle2 size={16} aria-hidden="true" /><span className="mv-user-text">{`${session.tenant ? `[${session.tenant}] ` : ''}${session.name || session.email || 'Tài khoản'}`}</span></>
                : <><LogIn size={13} /> Đăng nhập MiniSSO</>}
            </button>
            {session?.authenticated && (
              <button type="button" className="mv-top-btn mv-logout-btn" aria-label="Đăng xuất" onClick={() => void logout()}>
                <LogOut size={16} aria-hidden="true" /> <span className="mv-logout-label">Đăng xuất</span>
              </button>
            )}
          </>
        }
      />

      <main className="vsky-main">
        <div className="mv-subbar">
          <div className="mv-breadcrumb">
            <Activity size={15} color="#034d73" />
            <span>{currentItem.group}</span>
            <span>/</span>
            <strong>{currentItem.label}</strong>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {hasExport && session?.authenticated && (
              <>
                <button
                  type="button"
                  className="btn teal xs"
                  data-testid="page-export-excel" data-suite-action="export"
                  disabled={!!exportBusy || !exportConfig?.onExportExcel}
                  onClick={() => void handleScreenExport('xlsx')}
                  title={`Xuất Excel (.xlsx) · ${exportConfig?.title || currentItem.label}`}
                >
                  <FileSpreadsheet size={13} />
                  <span>{exportBusy === 'xlsx' ? 'Đang xuất...' : 'Xuất Excel (.xlsx)'}</span>
                </button>
                <button
                  type="button"
                  className="btn outline xs"
                  data-testid="page-export-pdf" data-suite-action="export"
                  disabled={!!exportBusy || !exportConfig?.onExportPdf}
                  onClick={() => void handleScreenExport('pdf')}
                  title={`In / Tải PDF · ${exportConfig?.title || currentItem.label}`}
                >
                  <FileText size={13} />
                  <span>{exportBusy === 'pdf' ? 'Đang tạo...' : 'In / Tải PDF'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="mv-content">{children}</div>
      </main>

      <Modal open={cmdOpen} title="Chuyển nhanh màn hình (Ctrl+K)" onClose={() => setCmdOpen(false)}>
        <input
          className="mv-input"
          style={{ width: '100%', marginBottom: 12 }}
          placeholder="Gõ tên màn hình (xe, kiểm tra, danh mục, báo cáo, triệu hồi, bảo hành...)"
          value={cmdQuery}
          onChange={(e) => setCmdQuery(e.target.value)}
          autoFocus
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 340, overflowY: 'auto' }}>
          {NAV_ITEMS.filter(
            (it) => !cmdQuery.trim() || `${it.label} ${it.group}`.toLowerCase().includes(cmdQuery.trim().toLowerCase())
          ).map((it) => (
            <button
              key={it.to}
              type="button"
              className="btn outline"
              style={{ justifyContent: 'space-between', width: '100%' }}
              onClick={() => {
                setCmdOpen(false);
                setCmdQuery('');
                navigate(it.to);
              }}
            >
              <span>{it.label}</span>
              <span style={{ fontSize: 11, color: '#64748b' }}>{it.group}</span>
            </button>
          ))}
        </div>
      </Modal>

      <Modal
        open={sessionModalOpen}
        title="Tài khoản & Tổ chức (MiniSSO Tập trung)"
        onClose={() => setSessionModalOpen(false)}
        footer={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end', width: '100%' }}>
            <button
              type="button"
              className="btn err sm"
              onClick={() => {
                setSessionModalOpen(false);
                void logout();
              }}
            >
              Đăng xuất SSO
            </button>
            <a
              href={ssoPortalUrl}
              target="_blank"
              rel="noreferrer"
              className="btn outline sm"
              style={{ textDecoration: 'none' }}
            >
              Cổng ứng dụng
            </a>
            <a
              href={`${ssoAuthority}/privacy-consent`}
              target="_blank"
              rel="noreferrer"
              className="btn outline sm"
              style={{ textDecoration: 'none' }}
            >
              Quản trị tài khoản &amp; NĐ 13
            </a>
            <button type="button" className="btn sm" onClick={() => setSessionModalOpen(false)}>
              Đóng
            </button>
          </div>
        }
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
          <div className="mv-card" style={{ margin: 0, padding: '10px 12px' }}>
            <div style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>Tổ chức (Tenant)</div>
            <div style={{ fontWeight: 700 }}>{session?.tenant || 'VinaCore'}</div>
          </div>
          <div className="mv-card" style={{ margin: 0, padding: '10px 12px' }}>
            <div style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>Người dùng</div>
            <div>{session?.name || '—'}</div>
          </div>
          <div className="mv-card" style={{ margin: 0, padding: '10px 12px' }}>
            <div style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>Email</div>
            <div>{session?.email || '—'}</div>
          </div>
          <div className="mv-card" style={{ margin: 0, padding: '10px 12px' }}>
            <div style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>Vai trò</div>
            <div className="mono">{(session?.roles || []).join(', ') || 'User'}</div>
          </div>
        </div>
      </Modal>
    </VehicleChrome>
  );
}

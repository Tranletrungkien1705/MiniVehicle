import React, { useEffect, useMemo, useState } from 'react';
import {
  VinaAppSwitcherButton,
  VinaLanguageSwitcher,
  VinaNotifBell,
  VinaRowDetailHost,
  useVinaPageExportContext
} from '../vinacore-ui/index.js';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  Car,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Database,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Gauge,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  PackageCheck,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Repeat,
  RotateCcw,
  Search,
  ShieldCheck,
  Truck,
  Warehouse,
  Wrench,
  X
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { Modal } from './UiPrimitives';

interface NavItem {
  to: string;
  label: string;
  group: string;
  icon: React.ReactNode;
}

const TIER_1 = 'Nhập kho & Kiểm tra xe';
const TIER_2 = 'Cảnh báo & Giao xe';
const TIER_3 = 'Bàn giao, Bảo hành & Báo cáo';
const TIER_4 = 'Danh mục dùng chung';

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Trang chủ Kho & Vận tải', group: TIER_1, icon: <LayoutDashboard size={15} /> },
  { to: '/vehicles', label: 'Nhập kho & Hành trình xe (VIN)', group: TIER_1, icon: <Car size={15} /> },
  { to: '/lookup', label: 'Tra cứu xe theo số VIN', group: TIER_1, icon: <Search size={15} /> },
  { to: '/pdi', label: 'Kiểm tra chất lượng xe trước giao', group: TIER_1, icon: <ClipboardCheck size={15} /> },

  { to: '/recalls', label: 'Triệu hồi, Dừng bán & Khóa xe', group: TIER_2, icon: <AlertTriangle size={15} /> },
  { to: '/delivery-orders', label: 'Lệnh giao xe (sỉ/lẻ)', group: TIER_2, icon: <PackageCheck size={15} /> },
  { to: '/transfers', label: 'Điều chuyển Kho / Đại lý', group: TIER_2, icon: <Repeat size={15} /> },
  { to: '/transports', label: 'Điều xe Lồng & Vận tải', group: TIER_2, icon: <Truck size={15} /> },
  { to: '/docreqs', label: 'Hồ sơ giấy tờ giao xe', group: TIER_2, icon: <FolderKanban size={15} /> },

  { to: '/minutes', label: 'Biên bản Giao nhận & BH', group: TIER_3, icon: <FileCheck2 size={15} /> },
  { to: '/retrieves', label: 'Thu hồi Xe về kho', group: TIER_3, icon: <RotateCcw size={15} /> },
  { to: '/claims', label: 'Thẩm định Bảo hành', group: TIER_3, icon: <Wrench size={15} /> },
  { to: '/fleet', label: 'Theo dõi km chạy & Đăng kiểm', group: TIER_3, icon: <Gauge size={15} /> },
  { to: '/reports', label: 'Báo cáo tồn kho & chất lượng', group: TIER_3, icon: <BarChart3 size={15} /> },

  { to: '/masters/models', label: 'Dòng xe & Phiên bản', group: TIER_4, icon: <Car size={15} /> },
  { to: '/masters/colors', label: 'Bảng màu Sơn & Nội thất', group: TIER_4, icon: <Palette size={15} /> },
  { to: '/masters/storages', label: 'Kho bãi & Bãi xe', group: TIER_4, icon: <Warehouse size={15} /> },
  { to: '/masters/dealers', label: 'Mạng lưới Đại lý', group: TIER_4, icon: <Building2 size={15} /> },
  { to: '/masters/warranty-policies', label: 'Chính sách Bảo hành', group: TIER_4, icon: <ShieldCheck size={15} /> },
  { to: '/masters/frt-rates', label: 'Giờ công sửa chuẩn', group: TIER_4, icon: <Wrench size={15} /> },
  { to: '/masters/transporters', label: 'Nhà xe & Xe lồng', group: TIER_4, icon: <Truck size={15} /> },
  { to: '/masters/routes', label: 'Tuyến vận tải & Cước', group: TIER_4, icon: <Repeat size={15} /> },
  { to: '/masters/pdi-templates', label: 'Bộ tiêu chí kiểm tra xe', group: TIER_4, icon: <Database size={15} /> },
  { to: '/masters/reg-centers', label: 'Cơ quan CSGT & ĐK', group: TIER_4, icon: <Building2 size={15} /> },
  { to: '/masters/fee-schedules', label: 'Biểu phí Trước bạ', group: TIER_4, icon: <FileText size={15} /> },
  { to: '/masters/owners', label: 'Chủ xe & Biển TT79', group: TIER_4, icon: <Search size={15} /> },
  { to: '/masters/fleets', label: 'Nhóm Đội xe DN', group: TIER_4, icon: <FolderKanban size={15} /> },
  { to: '/masters/maintenance-plans', label: 'Định mức Bảo dưỡng', group: TIER_4, icon: <ClipboardCheck size={15} /> }
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { session, loading, startSsoLogin, logout, notify } = useAuth();
  const { exportConfig } = useVinaPageExportContext();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const [ssoError, setSsoError] = useState<string>(() => {
    try {
      return new URLSearchParams(window.location.search).get('sso_error') || '';
    } catch {
      return '';
    }
  });
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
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
      try { sessionStorage.removeItem('vc_sso_retried'); } catch {}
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
          try { sessionStorage.setItem('vc_sso_retried', '1'); } catch {}
          startSsoLogin();
        }, 1200);
        return () => clearTimeout(t);
      }
    } catch {}
  }, [isPublicLookup, checked, session?.authenticated, ssoError, startSsoLogin]);

  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [exportBusy, setExportBusy] = useState<'xlsx' | 'pdf' | ''>('');

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdQuery('');
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setSessionModalOpen(false);
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const currentItem = useMemo(() => {
    const exact = NAV_ITEMS.find((it) => it.to === location.pathname);
    if (exact) return exact;
    const prefix = NAV_ITEMS.find((it) => it.to !== '/' && location.pathname.startsWith(`${it.to}/`));
    return prefix || NAV_ITEMS[0];
  }, [location.pathname]);

  const filteredNav = useMemo(() => {
    const kw = navSearch.trim().toLowerCase();
    return NAV_ITEMS.filter((it) => !kw || `${it.label} ${it.group}`.toLowerCase().includes(kw));
  }, [navSearch]);

  const groupedNav = useMemo(() => {
    const map = new Map<string, NavItem[]>();
    for (const item of filteredNav) {
      const list = map.get(item.group) || [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [filteredNav]);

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
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: '#0f172a', color: '#e2e8f0', fontSize: 15 }}>
        Đang đồng bộ phiên đăng nhập tập trung MiniSSO...
      </div>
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
    <div className={`mv-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <VinaRowDetailHost />
      <header className="mv-topbar">
        <div className="mv-brand-wrap">
          <button
            type="button"
            className="vc-hamburger-btn mv-hamburger"
            onClick={() => setMobileNavOpen((v) => !v)}
            aria-label="Mở menu"
            aria-expanded={mobileNavOpen}
          >
            <Menu size={18} strokeWidth={1.85} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="mv-sidebar-toggle-btn mv-desktop-collapse"
            onClick={() => setSidebarCollapsed((v) => !v)}
            aria-label={sidebarCollapsed ? 'Mở rộng menu trái' : 'Thu gọn menu trái'}
            title={sidebarCollapsed ? 'Mở rộng menu trái' : 'Thu gọn menu trái'}
          >
            {sidebarCollapsed
              ? <PanelLeftOpen size={18} strokeWidth={1.85} aria-hidden="true" />
              : <PanelLeftClose size={18} strokeWidth={1.85} aria-hidden="true" />}
          </button>
          <VinaAppSwitcherButton />
          <div className="mv-brand" onClick={() => navigate('/')}>
            <div className="mv-brand-mark">MV</div>
            <div>
              <div className="mv-brand-name">MiniVehicle</div>
              <div className="mv-brand-sub">Kho xe · Kiểm tra · Bảo hành · Đội xe</div>
            </div>
          </div>
        </div>

        <div className="mv-top-context">
          <span className="mv-top-crumb-group">{currentItem.group}</span>
          <span className="mv-top-crumb-sep">/</span>
          <strong className="mv-top-crumb-label">{currentItem.label}</strong>
        </div>

        <div className="mv-top-right">
          <VinaNotifBell />
          <VinaLanguageSwitcher />
          <button type="button" className="mv-top-btn mv-cmd-btn" onClick={() => { setCmdQuery(''); setCmdOpen(true); }} title="Ctrl+K">
            <Search size={13} /> <span>Ctrl+K</span>
          </button>
          <button
            type="button"
            className="mv-top-btn mv-user-btn"
            onClick={() => (session?.authenticated ? setSessionModalOpen(true) : startSsoLogin())}
          >
            {session?.authenticated
              ? `${session.tenant ? `[${session.tenant}] ` : ''}${session.name || session.email || 'Tài khoản'}`
              : <><LogIn size={13} /> Đăng nhập MiniSSO</>}
          </button>
          {session?.authenticated && (
            <button type="button" className="mv-top-btn mv-logout-btn" onClick={() => void logout()}>
              <LogOut size={13} /> <span className="mv-logout-label">Đăng xuất</span>
            </button>
          )}
        </div>
      </header>

      <div className="mv-body">
        {mobileNavOpen && (
          <div
            className="vc-mobile-backdrop mobile-nav-backdrop"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
        )}
        <aside className={`mv-sidebar ${sidebarCollapsed ? 'collapsed' : ''} ${mobileNavOpen ? 'mobile-open' : ''}`}>
          <div className="mv-sidebar-head">
            <span className="mv-sidebar-title">Menu</span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                type="button"
                className="btn outline xs mv-mobile-close"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Đóng menu"
              >
                <X size={15} strokeWidth={1.85} aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="mv-sidebar-search">
            <input
              placeholder="Tìm màn hình..."
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
            />
          </div>
          <nav className="mv-subnav">
            {groupedNav.map(([group, items]) => {
              const isOpen = Boolean(navSearch.trim()) || Boolean(openGroups[group]);
              return (
                <div key={group} className="mv-nav-group">
                  <button
                    type="button"
                    className="mv-nav-group-label mv-nav-group-btn"
                    aria-expanded={isOpen}
                    onClick={() => setOpenGroups((prev) => ({ ...prev, [group]: !prev[group] }))}
                  >
                    <span className="mv-nav-group-text">{group}</span>
                    <span className="mv-nav-group-chev" aria-hidden="true">
                      {isOpen ? <ChevronDown size={15} strokeWidth={1.85} /> : <ChevronRight size={15} strokeWidth={1.85} />}
                    </span>
                  </button>
                  {isOpen && items.map((it) => (
                    <NavLink
                      key={it.to}
                      to={it.to}
                      end={it.to === '/'}
                      onClick={() => setMobileNavOpen(false)}
                      className={({ isActive }) => `mv-sublink ${isActive ? 'active' : ''}`}
                    >
                      {it.icon}
                      <span>{it.label}</span>
                    </NavLink>
                  ))}
                </div>
              );
            })}
          </nav>
          <div className="mv-sidebar-foot">
            <a href={ssoPortalUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--brand)', fontWeight: 600, textDecoration: 'none' }}>
              ← Cổng 39 App
            </a>
            <a href="/swagger" target="_blank" rel="noreferrer" style={{ color: 'var(--brand)', fontWeight: 600, textDecoration: 'none' }}>
              API Docs
            </a>
          </div>
        </aside>

        <main className="mv-main">
          <div className="mv-subbar">
            <div className="mv-breadcrumb">
              <Activity size={15} color="#00703c" />
              <span>{currentItem.group}</span>
              <span>/</span>
              <strong>{currentItem.label}</strong>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {hasExport && session?.authenticated && (
                <>
                  <button
                    type="button"
                    className="btn teal xs"
                    data-testid="page-export-excel"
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
                    data-testid="page-export-pdf"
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
      </div>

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
    </div>
  );
}

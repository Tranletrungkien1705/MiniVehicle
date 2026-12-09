import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  Car,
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
  Repeat,
  RotateCcw,
  Search,
  ShieldCheck,
  Truck,
  Warehouse,
  Wrench
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { Modal } from './UiPrimitives';
import { useVinaPageExportContext } from '../vinacore-ui/index.js';

interface NavItem {
  to: string;
  label: string;
  group: string;
  icon: React.ReactNode;
}

const TIER_1 = '1. Nhập kho & Kiểm định (B1–B2)';
const TIER_2 = '2. Stop-Sale & Lệnh Giao (B3–B5)';
const TIER_3 = '3. Bàn giao, BH & Tuổi kho (B6–B7)';
const TIER_4 = '4. Danh mục Master Data (14)';

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard Kho & Vận tải', group: TIER_1, icon: <LayoutDashboard size={15} /> },
  { to: '/vehicles', label: 'B1 · Nhập kho & Vòng đời VIN', group: TIER_1, icon: <Car size={15} /> },
  { to: '/lookup', label: 'B1 · Tra cứu VIN Công khai', group: TIER_1, icon: <Search size={15} /> },
  { to: '/pdi', label: 'B2 · Kiểm định Chất lượng PDI', group: TIER_1, icon: <ClipboardCheck size={15} /> },

  { to: '/recalls', label: 'B3 · Recall, Stop-Sale & Khóa VIN', group: TIER_2, icon: <AlertTriangle size={15} /> },
  { to: '/delivery-orders', label: 'B4 · Lệnh Giao xe Sỉ/Lẻ (DO)', group: TIER_2, icon: <PackageCheck size={15} /> },
  { to: '/transfers', label: 'B4 · Điều chuyển Kho / Đại lý', group: TIER_2, icon: <Repeat size={15} /> },
  { to: '/transports', label: 'B5 · Điều xe Lồng & Vận tải', group: TIER_2, icon: <Truck size={15} /> },
  { to: '/docreqs', label: 'B5 · Hồ sơ Tài liệu (ĐNGT)', group: TIER_2, icon: <FolderKanban size={15} /> },

  { to: '/minutes', label: 'B6 · Biên bản Giao nhận & BH', group: TIER_3, icon: <FileCheck2 size={15} /> },
  { to: '/retrieves', label: 'B6 · Thu hồi Xe về kho', group: TIER_3, icon: <RotateCcw size={15} /> },
  { to: '/claims', label: 'B6 · Thẩm định Bảo hành', group: TIER_3, icon: <Wrench size={15} /> },
  { to: '/fleet', label: 'B6 · Telemetry & Đăng kiểm 2026', group: TIER_3, icon: <Gauge size={15} /> },
  { to: '/reports', label: 'B7 · Tuổi kho & FPY PDI (BI)', group: TIER_3, icon: <BarChart3 size={15} /> },

  { to: '/masters/models', label: 'Dòng xe & Phiên bản', group: TIER_4, icon: <Car size={15} /> },
  { to: '/masters/colors', label: 'Bảng màu Sơn & Nội thất', group: TIER_4, icon: <Palette size={15} /> },
  { to: '/masters/storages', label: 'Kho bãi & Bãi xe', group: TIER_4, icon: <Warehouse size={15} /> },
  { to: '/masters/dealers', label: 'Mạng lưới Đại lý', group: TIER_4, icon: <Building2 size={15} /> },
  { to: '/masters/warranty-policies', label: 'Chính sách Bảo hành', group: TIER_4, icon: <ShieldCheck size={15} /> },
  { to: '/masters/frt-rates', label: 'Giờ công chuẩn FRT', group: TIER_4, icon: <Wrench size={15} /> },
  { to: '/masters/transporters', label: 'Nhà xe & Xe lồng', group: TIER_4, icon: <Truck size={15} /> },
  { to: '/masters/routes', label: 'Tuyến vận tải & Cước', group: TIER_4, icon: <Repeat size={15} /> },
  { to: '/masters/pdi-templates', label: 'Bộ Tiêu chí PDI', group: TIER_4, icon: <Database size={15} /> },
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
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const [masterExpanded, setMasterExpanded] = useState(false);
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
    return NAV_ITEMS.find((it) => it.to === location.pathname) || NAV_ITEMS[0];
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

  const ssoPortalUrl = session?.ssoPortalUrl || 'https://minisso.onrender.com/portal';
  const ssoAuthority = session?.ssoAuthority || 'https://minisso.onrender.com';
  const ssoRegisterUrl = session?.ssoRegisterUrl || 'https://minisso.onrender.com/register';
  const isPublicLookup = location.pathname === '/lookup';
  const showAuthGate = !loading && !session?.authenticated && !isPublicLookup;

  return (
    <div className="mv-shell">
      <header className="mv-topbar">
        <div className="mv-brand-wrap">
          <button
            type="button"
            className="vc-hamburger-btn mv-hamburger"
            onClick={() => setMobileNavOpen((v) => !v)}
            aria-label="Mở menu"
            aria-expanded={mobileNavOpen}
          >
            ☰
          </button>
          <div className="mv-brand" onClick={() => navigate('/')}>
            <div className="mv-brand-mark">MV</div>
            <div>
              <div className="mv-brand-name">MiniVehicle</div>
              <div className="mv-brand-sub">VIN Lifecycle · PDI · Warranty · Fleet</div>
            </div>
          </div>
        </div>

        <div className="mv-top-context">
          <span className="mv-top-crumb-group">{currentItem.group}</span>
          <span className="mv-top-crumb-sep">/</span>
          <strong className="mv-top-crumb-label">{currentItem.label}</strong>
        </div>

        <div className="mv-top-right">
          {session?.authenticated && (
            <>
              <button
                type="button"
                className="mv-top-btn excel"
                data-testid="topbar-export-excel"
                disabled={!!exportBusy || !exportConfig?.onExportExcel}
                onClick={() => void handleScreenExport('xlsx')}
                title={`Xuất Excel (.xlsx) · ${exportConfig?.title || currentItem.label}`}
              >
                <FileSpreadsheet size={14} />
                <span>{exportBusy === 'xlsx' ? 'Đang xuất...' : 'Xuất Excel (.xlsx)'}</span>
              </button>
              <button
                type="button"
                className="mv-top-btn pdf"
                data-testid="topbar-export-pdf"
                disabled={!!exportBusy || !exportConfig?.onExportPdf}
                onClick={() => void handleScreenExport('pdf')}
                title={`In / Tải PDF · ${exportConfig?.title || currentItem.label}`}
              >
                <FileText size={14} />
                <span>{exportBusy === 'pdf' ? 'Đang tạo...' : 'In / Tải PDF'}</span>
              </button>
            </>
          )}
          <button type="button" className="mv-top-btn" onClick={() => { setCmdQuery(''); setCmdOpen(true); }} title="Ctrl+K">
            <Search size={13} /> Ctrl+K
          </button>
          <button
            type="button"
            className="mv-top-btn"
            onClick={() => (session?.authenticated ? setSessionModalOpen(true) : startSsoLogin())}
          >
            {session?.authenticated
              ? `${session.tenant ? `[${session.tenant}] ` : ''}${session.name || session.email || 'Tài khoản'}`
              : <><LogIn size={13} /> Đăng nhập MiniSSO</>}
          </button>
          {session?.authenticated && (
            <button type="button" className="mv-top-btn" onClick={() => void logout()}>
              <LogOut size={13} /> Đăng xuất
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
        <aside className={`mv-sidebar ${collapsed ? 'collapsed' : ''} ${mobileNavOpen ? 'mobile-open' : ''}`}>
          <div className="mv-sidebar-head">
            <span className="mv-sidebar-title">Điều hướng Hệ thống</span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                type="button"
                className="btn outline xs mv-desktop-collapse"
                style={{ padding: '4px 6px' }}
                onClick={() => setCollapsed((v) => !v)}
                title="Thu gọn / Mở rộng"
              >
                <Menu size={14} />
              </button>
              <button
                type="button"
                className="btn outline xs mv-mobile-close"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Đóng menu"
              >
                ✕
              </button>
            </div>
          </div>
          <div className="mv-sidebar-search">
            <input
              placeholder="Lọc màn hình / Master..."
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
            />
          </div>
          <nav className="mv-subnav">
            {groupedNav.map(([group, items]) => {
              const isTier4 = group === TIER_4;
              const isExpanded = !isTier4 || masterExpanded || Boolean(navSearch.trim()) || location.pathname.startsWith('/masters');
              return (
                <div key={group}>
                  {isTier4 ? (
                    <button
                      type="button"
                      className="mv-nav-group-label"
                      style={{ width: '100%', textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingRight: 8 }}
                      onClick={() => setMasterExpanded((v) => !v)}
                    >
                      <span>{group}</span>
                      <span>{isExpanded ? '▾' : '▸'}</span>
                    </button>
                  ) : (
                    <div className="mv-nav-group-label">{group}</div>
                  )}
                  {isExpanded && items.map((it) => (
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
              <Activity size={15} color="#002c5f" />
              <span>{currentItem.group}</span>
              <span>/</span>
              <strong>{currentItem.label}</strong>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {!session?.authenticated ? (
                <button type="button" className="btn xs" onClick={startSsoLogin}>
                  <LogIn size={12} /> Đăng nhập MiniSSO
                </button>
              ) : (
                <span style={{ fontSize: 12, color: '#64748b' }}>
                  Hệ sinh thái Quản trị Xe 100% React SPA
                </span>
              )}
            </div>
          </div>

          <div className="mv-content">
            {loading && !isPublicLookup ? (
              <div className="mv-card" style={{ color: '#64748b' }}>
                Đang đồng bộ phiên định danh tập trung MiniSSO...
              </div>
            ) : showAuthGate ? (
              <div className="mv-card" style={{ maxWidth: 540, margin: '36px auto', textAlign: 'center', padding: 28 }}>
                <div className="mv-brand-mark" style={{ margin: '0 auto 14px', width: 46, height: 46, background: 'var(--brand)', color: '#fff', fontSize: 17 }}>
                  MV
                </div>
                <h2 style={{ margin: '0 0 8px', fontSize: 19, fontWeight: 800 }}>
                  MiniVehicle — Kho xe VIN, PDI, Bảo hành &amp; Đội xe
                </h2>
                <p style={{ margin: '0 0 20px', color: '#475569', lineHeight: 1.55 }}>
                  Hệ thống sử dụng <strong>MiniSSO Tập trung</strong> để quản trị Tài khoản &amp; Tổ chức dùng chung cho toàn bộ hệ sinh thái VinaCore. Nếu bạn đã đăng nhập trên MiniSSO, hệ thống sẽ tự động kết nối trong 1 lần bấm.
                </p>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                  <button type="button" className="btn" onClick={startSsoLogin} style={{ minWidth: 220 }}>
                    Đăng nhập tập trung qua MiniSSO
                  </button>
                  <a href={ssoRegisterUrl} className="btn outline" style={{ textDecoration: 'none' }}>
                    Đăng ký tài khoản mới (Lần đầu)
                  </a>
                  <Link to="/lookup" className="btn outline" style={{ textDecoration: 'none' }}>
                    Tra cứu VIN công khai
                  </Link>
                </div>
                <div style={{ marginTop: 14, fontSize: 12.5 }}>
                  <a href={ssoPortalUrl} style={{ color: '#64748b', textDecoration: 'underline' }}>
                    ← Quay lại Cổng 39 Ứng dụng VinaCore
                  </a>
                </div>
              </div>
            ) : (
              children
            )}
          </div>
        </main>
      </div>

      <Modal open={cmdOpen} title="Chuyển nhanh màn hình (Ctrl+K)" onClose={() => setCmdOpen(false)}>
        <input
          className="mv-input"
          style={{ width: '100%', marginBottom: 12 }}
          placeholder="Gõ tên màn hình (VIN, PDI, Master, BI, Recall, Bảo hành...)"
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

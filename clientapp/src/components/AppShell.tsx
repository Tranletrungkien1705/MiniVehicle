import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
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
import { downloadExport } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Modal } from './UiPrimitives';

interface NavItem {
  to: string;
  label: string;
  group: string;
  icon: React.ReactNode;
}

interface ModuleTab {
  key: string;
  label: string;
  defaultPath: string;
  matchPrefixes: string[];
}

const MODULE_TABS: ModuleTab[] = [
  { key: 'overview', label: 'Tổng quan', defaultPath: '/', matchPrefixes: ['/', '/lookup'] },
  { key: 'inventory', label: 'Kho xe & VIN', defaultPath: '/vehicles', matchPrefixes: ['/vehicles', '/pdi', '/delivery-orders', '/transfers'] },
  { key: 'logistics', label: 'Vận tải & Bàn giao', defaultPath: '/transports', matchPrefixes: ['/transports', '/minutes', '/retrieves'] },
  { key: 'aftersales', label: 'Bảo hành & Recall', defaultPath: '/claims', matchPrefixes: ['/claims', '/recalls', '/docreqs'] },
  { key: 'fleet', label: 'Đội xe & Đăng kiểm', defaultPath: '/fleet', matchPrefixes: ['/fleet'] },
  { key: 'reports', label: 'Báo cáo BI', defaultPath: '/reports', matchPrefixes: ['/reports'] },
  { key: 'masters', label: 'Danh mục Master', defaultPath: '/masters/models', matchPrefixes: ['/masters'] }
];

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard Điều hành', group: 'Tổng quan & Tra cứu', icon: <LayoutDashboard size={15} /> },
  { to: '/lookup', label: 'Tra cứu VIN công khai', group: 'Tổng quan & Tra cứu', icon: <Search size={15} /> },

  { to: '/vehicles', label: 'Hồ sơ Xe & Vòng đời VIN', group: 'Kho xe & Vòng đời VIN', icon: <Car size={15} /> },
  { to: '/pdi', label: 'Kiểm tra PDI Checklist', group: 'Kho xe & Vòng đời VIN', icon: <ClipboardCheck size={15} /> },
  { to: '/delivery-orders', label: 'Lệnh giao xe (DO)', group: 'Kho xe & Vòng đời VIN', icon: <PackageCheck size={15} /> },
  { to: '/transfers', label: 'Điều chuyển kho / ĐL', group: 'Kho xe & Vòng đời VIN', icon: <Repeat size={15} /> },

  { to: '/transports', label: 'Điều phối Xe lồng', group: 'Vận tải & Giao nhận', icon: <Truck size={15} /> },
  { to: '/minutes', label: 'Biên bản Giao nhận', group: 'Vận tải & Giao nhận', icon: <FileCheck2 size={15} /> },
  { to: '/retrieves', label: 'Thu hồi xe về kho', group: 'Vận tải & Giao nhận', icon: <RotateCcw size={15} /> },

  { to: '/claims', label: 'Thẩm định Bảo hành', group: 'Bảo hành & Triệu hồi', icon: <Wrench size={15} /> },
  { to: '/recalls', label: 'Chiến dịch Triệu hồi', group: 'Bảo hành & Triệu hồi', icon: <AlertTriangle size={15} /> },
  { to: '/docreqs', label: 'Hồ sơ Tài liệu (ĐNGT)', group: 'Bảo hành & Triệu hồi', icon: <FolderKanban size={15} /> },

  { to: '/fleet', label: 'Telemetry, Bảo dưỡng & ĐK', group: 'Đội xe & Pháp lý 2026', icon: <Gauge size={15} /> },
  { to: '/reports', label: 'Báo cáo BI & Phân tích', group: 'Báo cáo Quản trị BI', icon: <BarChart3 size={15} /> },

  { to: '/masters/models', label: 'Dòng xe & Phiên bản', group: 'Danh mục Master Data', icon: <Car size={15} /> },
  { to: '/masters/colors', label: 'Bảng màu Sơn & Nội thất', group: 'Danh mục Master Data', icon: <Palette size={15} /> },
  { to: '/masters/storages', label: 'Kho bãi & Bãi xe', group: 'Danh mục Master Data', icon: <Warehouse size={15} /> },
  { to: '/masters/dealers', label: 'Mạng lưới Đại lý', group: 'Danh mục Master Data', icon: <Building2 size={15} /> },
  { to: '/masters/warranty-policies', label: 'Chính sách Bảo hành', group: 'Danh mục Master Data', icon: <ShieldCheck size={15} /> },
  { to: '/masters/frt-rates', label: 'Giờ công chuẩn FRT', group: 'Danh mục Master Data', icon: <Wrench size={15} /> },
  { to: '/masters/transporters', label: 'Nhà xe & Xe lồng', group: 'Danh mục Master Data', icon: <Truck size={15} /> },
  { to: '/masters/routes', label: 'Tuyến vận tải & Cước', group: 'Danh mục Master Data', icon: <Repeat size={15} /> },
  { to: '/masters/pdi-templates', label: 'Bộ Tiêu chí PDI', group: 'Danh mục Master Data', icon: <Database size={15} /> },
  { to: '/masters/reg-centers', label: 'Cơ quan CSGT & ĐK', group: 'Danh mục Master Data', icon: <Building2 size={15} /> },
  { to: '/masters/fee-schedules', label: 'Biểu phí Trước bạ', group: 'Danh mục Master Data', icon: <FileText size={15} /> },
  { to: '/masters/owners', label: 'Chủ xe & Biển TT79', group: 'Danh mục Master Data', icon: <Search size={15} /> },
  { to: '/masters/fleets', label: 'Nhóm Đội xe DN', group: 'Danh mục Master Data', icon: <FolderKanban size={15} /> },
  { to: '/masters/maintenance-plans', label: 'Định mức Bảo dưỡng', group: 'Danh mục Master Data', icon: <ClipboardCheck size={15} /> }
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { session, openLogin, openPrivacy, logout, notify } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const currentItem = useMemo(() => {
    return NAV_ITEMS.find((it) => it.to === location.pathname) || NAV_ITEMS[0];
  }, [location.pathname]);

  const activeModule = useMemo(() => {
    if (location.pathname === '/' || location.pathname === '/lookup') return 'overview';
    return (
      MODULE_TABS.find((m) => m.key !== 'overview' && m.matchPrefixes.some((p) => location.pathname.startsWith(p)))?.key ||
      'overview'
    );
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

  const handleTopExport = async (kind: 'xlsx' | 'pdf') => {
    try {
      const url = kind === 'xlsx' ? '/api/v1/export/vehicles.xlsx' : '/api/v1/export/vehicles.pdf';
      const filename = kind === 'xlsx' ? 'ho-so-xe-minivehicle.xlsx' : 'danh-sach-xe-minivehicle.pdf';
      await downloadExport(url, filename);
      notify(true, `Đã tải xuống ${filename}`);
    } catch (e: any) {
      notify(false, e?.message || 'Xuất tệp thất bại.');
    }
  };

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

        <nav className="mv-top-tabs">
          {MODULE_TABS.map((m) => (
            <button
              key={m.key}
              type="button"
              className={`mv-top-tab ${activeModule === m.key ? 'active' : ''}`}
              onClick={() => navigate(m.defaultPath)}
            >
              {m.label}
            </button>
          ))}
        </nav>

        <div className="mv-top-right">
          <button
            type="button"
            className="mv-top-btn excel"
            data-testid="topbar-export-excel"
            onClick={() => void handleTopExport('xlsx')}
          >
            <FileSpreadsheet size={14} /> Xuất Excel (.xlsx)
          </button>
          <button
            type="button"
            className="mv-top-btn pdf"
            data-testid="topbar-export-pdf"
            onClick={() => void handleTopExport('pdf')}
          >
            <FileText size={14} /> In / Tải PDF
          </button>
          <button type="button" className="mv-top-btn" onClick={() => setCmdOpen(true)} title="Ctrl+K">
            <Search size={13} /> Ctrl+K
          </button>
          <button type="button" className="mv-top-btn" onClick={() => openPrivacy()} title="Chính sách Bảo vệ Dữ liệu NĐ 13/2023">
            <ShieldCheck size={13} /> NĐ 13/2023
          </button>
          {session?.authenticated ? (
            <>
              <span className="badge info" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', borderColor: 'rgba(255,255,255,0.28)' }}>
                {session.name || session.email}
              </span>
              <button type="button" className="mv-top-btn" onClick={() => void logout()}>
                <LogOut size={13} /> Đăng xuất
              </button>
            </>
          ) : (
            <button type="button" className="mv-top-btn" onClick={() => openLogin()}>
              <LogIn size={13} /> Đăng nhập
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
            {groupedNav.map(([group, items]) => (
              <div key={group}>
                <div className="mv-nav-group-label">{group}</div>
                {items.map((it) => (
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
            ))}
          </nav>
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
              <span style={{ fontSize: 12, color: '#64748b' }}>
                Hệ sinh thái Quản trị Xe 100% React SPA
              </span>
            </div>
          </div>

          <div className="mv-content">{children}</div>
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
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                {it.icon} {it.label}
              </span>
              <span style={{ fontSize: 11.5, color: '#64748b' }}>{it.group}</span>
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
}

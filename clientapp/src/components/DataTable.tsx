import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { downloadExport, slugifyVietnamese } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { useVinaPageExportContext } from '../vinacore-ui/index.js';

export interface ColumnDef<T> {
  key: string;
  header: string;
  render?: (row: T) => React.ReactNode;
  exportValue?: (row: T) => string;
  align?: 'left' | 'right';
}

export function DataTable<T extends Record<string, any>>({
  title,
  rows,
  columns,
  loading,
  searchPlaceholder = 'Tìm kiếm...',
  extraFilters,
  onCreate,
  createLabel = '+ Thêm mới',
  excelUrl,
  pdfUrl,
  exportTitle,
  disablePageExport = false,
  onRowClick,
  onRowDoubleClick,
  disableFallbackRowDetail = false,
  rowKey = (r, i) => String(r.id ?? r.vin ?? r.code ?? i),
  serverPagination
}: {
  title: string;
  rows: T[];
  columns: ColumnDef<T>[];
  loading?: boolean;
  searchPlaceholder?: string;
  extraFilters?: React.ReactNode;
  onCreate?: () => void;
  createLabel?: string;
  excelUrl?: string;
  pdfUrl?: string;
  exportTitle?: string;
  disablePageExport?: boolean;
  onRowClick?: (row: T) => void;
  onRowDoubleClick?: (row: T) => void;
  disableFallbackRowDetail?: boolean;
  rowKey?: (row: T, index: number) => string;
  serverPagination?: {
    page: number;
    pageSize: number;
    total: number;
    search: string;
    onSearchChange: (v: string) => void;
    onPageChange: (p: number) => void;
    onPageSizeChange: (ps: number) => void;
  };
}) {
  const { notify } = useAuth();
  const { setExportConfig } = useVinaPageExportContext();
  const [localSearch, setLocalSearch] = useState('');
  const [localPage, setLocalPage] = useState(1);
  const [localPageSize, setLocalPageSize] = useState(15);

  const search = serverPagination ? serverPagination.search : localSearch;
  const pageSize = serverPagination ? serverPagination.pageSize : localPageSize;

  const filtered = useMemo(() => {
    if (serverPagination) return rows;
    const kw = localSearch.trim().toLowerCase();
    if (!kw) return rows;
    return rows.filter((r) =>
      columns.some((c) => {
        const val = c.exportValue ? c.exportValue(r) : r[c.key];
        return String(val ?? '').toLowerCase().includes(kw);
      })
    );
  }, [rows, columns, localSearch, serverPagination]);

  const total = serverPagination ? serverPagination.total : filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = serverPagination ? serverPagination.page : Math.min(localPage, totalPages);

  const visibleRows = useMemo(() => {
    if (serverPagination) return rows;
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, rows, page, pageSize, serverPagination]);

  const handleExport = useCallback(async (kind: 'xlsx' | 'pdf') => {
    const labelTitle = exportTitle || title;
    const slug = slugifyVietnamese(labelTitle, 'du-lieu-minivehicle');
    const targetUrl = kind === 'xlsx' ? excelUrl : pdfUrl;
    if (targetUrl) {
      await downloadExport(targetUrl, `${slug}.${kind}`);
      return;
    }
    const cols = columns.filter((c) => c.key !== '_actions').map((c) => c.header);
    const bodyRows = filtered.map((r) =>
      columns
        .filter((c) => c.key !== '_actions')
        .map((c) => (c.exportValue ? c.exportValue(r) : String(r[c.key] ?? '')))
    );
    await downloadExport(
      `/api/v1/export/table.${kind}`,
      `${slug}.${kind}`,
      { method: 'POST', body: { title: labelTitle, columns: cols, rows: bodyRows } }
    );
  }, [exportTitle, title, excelUrl, pdfUrl, columns, filtered]);

  useEffect(() => {
    if (disablePageExport) return undefined;
    setExportConfig({
      title: exportTitle || title,
      onExportExcel: () => handleExport('xlsx'),
      onExportPdf: () => handleExport('pdf')
    });
    return () => setExportConfig(null);
  }, [disablePageExport, exportTitle, title, handleExport, setExportConfig]);

  return (
    <div className="mv-card">
      <div className="mv-toolbar">
        <div className="mv-filters">
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: 9, top: 10, color: '#64748b' }} />
            <input
              className="mv-input"
              style={{ paddingLeft: 28, minWidth: 230 }}
              placeholder={searchPlaceholder}
              value={search}
              onChange={(e) => {
                if (serverPagination) serverPagination.onSearchChange(e.target.value);
                else {
                  setLocalSearch(e.target.value);
                  setLocalPage(1);
                }
              }}
            />
          </div>
          {extraFilters}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {onCreate && (
            <button type="button" className="btn" onClick={onCreate}>
              {createLabel}
            </button>
          )}
        </div>
      </div>

      <div className="mv-table-wrap">
        <table className="mv-table" data-no-row-detail={onRowClick || onRowDoubleClick || disableFallbackRowDetail ? 'true' : undefined}>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} style={{ textAlign: c.align || 'left' }}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={columns.length} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                  Đang tải dữ liệu...
                </td>
              </tr>
            ) : visibleRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                  Không có bản ghi phù hợp.
                </td>
              </tr>
            ) : (
              visibleRows.map((row, idx) => (
                <tr
                  key={rowKey(row, idx)}
                  className={onRowClick || onRowDoubleClick ? 'mv-row-clickable' : undefined}
                  title={onRowClick ? 'Nhấp để mở không gian chi tiết toàn trang' : onRowDoubleClick ? 'Nhấp đúp để mở không gian chi tiết toàn trang' : undefined}
                  onClick={
                    onRowClick
                      ? (e) => {
                          const target = e.target as HTMLElement | null;
                          if (target?.closest('button, a, input, select, textarea, label')) return;
                          onRowClick(row);
                        }
                      : undefined
                  }
                  onDoubleClick={
                    onRowDoubleClick
                      ? (e) => {
                          const target = e.target as HTMLElement | null;
                          if (target?.closest('button, a, input, select, textarea, label')) return;
                          onRowDoubleClick(row);
                        }
                      : undefined
                  }
                >
                  {columns.map((c) => (
                    <td key={c.key} style={{ textAlign: c.align || 'left' }}>
                      {c.render ? c.render(row) : String(row[c.key] ?? '—')}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mv-pagination">
        <div>
          Trang <strong>{page}</strong> / <strong>{totalPages}</strong> · Tổng <strong>{total}</strong> bản ghi
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <label style={{ fontSize: 12 }}>Số dòng:</label>
          <select
            className="mv-select"
            style={{ padding: '4px 8px', fontSize: 12 }}
            value={pageSize}
            onChange={(e) => {
              const val = Number(e.target.value);
              if (serverPagination) {
                serverPagination.onPageSizeChange(val);
              } else {
                setLocalPageSize(val);
                setLocalPage(1);
              }
            }}
          >
            <option value={15}>15 / trang</option>
            <option value={25}>25 / trang</option>
            <option value={50}>50 / trang</option>
          </select>
          <button
            type="button"
            className="btn outline xs"
            disabled={page <= 1}
            onClick={() => (serverPagination ? serverPagination.onPageChange(page - 1) : setLocalPage(page - 1))}
          >
            Trước
          </button>
          <button
            type="button"
            className="btn outline xs"
            disabled={page >= totalPages}
            onClick={() => (serverPagination ? serverPagination.onPageChange(page + 1) : setLocalPage(page + 1))}
          >
            Sau
          </button>
        </div>
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { apiFetch, downloadExport, slugifyVietnamese } from '../api/client';
import { StatusBadge } from '../components/UiPrimitives';
import { useVinaPageExport } from '../vinacore-ui/index.js';
import { VehicleMediaAttachmentsView, VehicleThumbnail } from '../utils/mediaUtils';

export function PublicLookupPage() {
  const [vin, setVin] = useState('KMHCT41DBRU000005');
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useVinaPageExport(
    result
      ? {
          title: `Tra cứu VIN ${result.vin}`,
          onExportExcel: () =>
            downloadExport('/api/v1/export/table.xlsx', `${slugifyVietnamese(`tra-cuu-vin-${result.vin}`)}.xlsx`, {
              method: 'POST',
              body: {
                title: `Kết quả Tra cứu VIN ${result.vin}`,
                columns: ['VIN', 'Dòng xe', 'Màu', 'Năm SX', 'Trạng thái', 'Bảo hành', 'Cảnh báo Recall'],
                rows: [[
                  result.vin,
                  result.model || '',
                  result.color || '',
                  result.modelYear || '',
                  result.status || '',
                  result.warrantyActive ? `Còn hạn (${result.daysLeft} ngày)` : 'Chưa kích hoạt / Hết hạn',
                  result.hasOpenRecall ? `${result.openRecalls.length} chiến dịch mở` : 'An toàn'
                ]]
              }
            }),
          onExportPdf: () =>
            downloadExport('/api/v1/export/table.pdf', `${slugifyVietnamese(`tra-cuu-vin-${result.vin}`)}.pdf`, {
              method: 'POST',
              body: {
                title: `KẾT QUẢ TRA CỨU VIN ${result.vin}`,
                columns: ['VIN', 'Dòng xe', 'Màu / Năm', 'Trạng thái', 'Bảo hành', 'Recall'],
                rows: [[
                  result.vin,
                  result.model || '',
                  `${result.color || '—'} · ${result.modelYear || '—'}`,
                  result.status || '',
                  result.warrantyActive ? `Còn ${result.daysLeft} ngày` : 'Chưa kích hoạt',
                  result.hasOpenRecall ? `${result.openRecalls.length} chiến dịch` : 'An toàn'
                ]]
              }
            })
        }
      : null,
    [result]
  );

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vin.trim()) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const data = await apiFetch(`/api/lookup?vin=${encodeURIComponent(vin.trim())}`, { isPublic: true });
      setResult(data);
    } catch (err: any) {
      setError(err?.message || 'Không tìm thấy thông tin số khung VIN.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="mv-card">
        <div className="mv-card-head">
          <h2 className="mv-card-title">Tra cứu VIN công khai — Bảo hành &amp; Cảnh báo Triệu hồi</h2>
        </div>
        <form onSubmit={handleLookup} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            className="mv-input mono"
            style={{ flex: '1 1 240px', minWidth: 0, maxWidth: '100%' }}
            placeholder="Nhập số khung VIN (VD: KMHCT41DBRU000005)"
            value={vin}
            onChange={(e) => setVin(e.target.value)}
          />
          <button type="submit" className="btn" disabled={loading}>
            <Search size={14} /> {loading ? 'Đang tra cứu...' : 'Tra cứu ngay'}
          </button>
          <button type="button" className="btn outline xs" onClick={() => setVin('KMHCT41DBRU000003')}>
            Mẫu vướng Recall
          </button>
          <button type="button" className="btn outline xs" onClick={() => setVin('KMHCT41DBRU000021')}>
            Mẫu IONIQ 5 EV
          </button>
        </form>
        {error && <div className="badge err" style={{ marginTop: 12, padding: '8px 12px', borderRadius: 8 }}>{error}</div>}
      </div>

      {result && (
        <div className="mv-card">
          <div className="mv-card-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <VehicleThumbnail
                src={result.imageUrl}
                model={result.model}
                color={result.color}
                vin={result.vin}
                width={76}
                height={52}
              />
              <h3 className="mv-card-title" style={{ margin: 0 }}>Kết quả Tra cứu: <span className="mono">{result.vin}</span></h3>
            </div>
            <StatusBadge value={result.status} />
          </div>
          <div className="mv-kpis">
            <div className="mv-kpi">
              <div className="mv-kpi-label">Dòng xe / Năm SX</div>
              <div className="mv-kpi-val" style={{ fontSize: 17 }}>{result.model}</div>
              <div className="mv-kpi-sub">Màu: {result.color || '—'} · Năm {result.modelYear || '—'}</div>
            </div>
            <div className="mv-kpi">
              <div className="mv-kpi-label">Tình trạng Bảo hành</div>
              <div className="mv-kpi-val" style={{ fontSize: 17, color: result.warrantyActive ? 'var(--ok)' : 'var(--warn)' }}>
                {result.warrantyActive ? `Còn hạn (${result.daysLeft} ngày)` : 'Chưa kích hoạt / Hết hạn'}
              </div>
              <div className="mv-kpi-sub">Hết hạn: {result.warrantyEnd || '—'}</div>
            </div>
            <div className="mv-kpi">
              <div className="mv-kpi-label">Cảnh báo Triệu hồi (Recall)</div>
              <div className="mv-kpi-val" style={{ fontSize: 17, color: result.hasOpenRecall ? 'var(--err)' : 'var(--ok)' }}>
                {result.hasOpenRecall ? `${result.openRecalls.length} chiến dịch mở` : 'An toàn (0 cảnh báo)'}
              </div>
              <div className="mv-kpi-sub">Kiểm tra theo dữ liệu Cục ĐK &amp; Hãng</div>
            </div>
          </div>

          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
            <VehicleMediaAttachmentsView
              imageUrl={result.imageUrl}
              videoUrl={result.videoUrl}
              pdfUrl={result.pdfUrl}
              model={result.model}
              color={result.color}
              vin={result.vin}
            />
          </div>

          {result.openRecalls?.length > 0 && (
            <div className="mv-table-wrap">
              <table className="mv-table">
                <thead>
                  <tr>
                    <th>Mã Chiến dịch</th>
                    <th>Nội dung Triệu hồi</th>
                    <th>Biện pháp Khắc phục</th>
                  </tr>
                </thead>
                <tbody>
                  {result.openRecalls.map((r: any) => (
                    <tr key={r.code}>
                      <td className="mono"><strong>{r.code}</strong></td>
                      <td>{r.title}</td>
                      <td>{r.remedy || 'Liên hệ đại lý ủy quyền gần nhất'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

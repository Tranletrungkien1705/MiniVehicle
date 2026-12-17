import React, { useState } from 'react';
import { FileText, Film, Image as ImageIcon, Upload } from 'lucide-react';
import { getAccessToken, getTenantApiKey } from '../api/client';
import { openVinaPdfPreview } from '../vinacore-ui/index.js';

export const MEDIA_URL_SPLIT_RE = /(?:\r?\n|;\s*(?=https?:|data:|\/)|,\s*(?=https?:|data:|\/))/i;

export function splitMediaList(raw?: string | null): string[] {
  const s = String(raw || '').trim();
  if (!s) return [];
  if (s.startsWith('[')) {
    try {
      const arr = JSON.parse(s);
      if (Array.isArray(arr)) {
        return arr.map((x) => String(x || '').trim()).filter(Boolean);
      }
    } catch (err) {
      console.warn('Không phân tích được danh sách media JSON, chuyển sang tách chuỗi:', err);
    }
  }
  return s.split(MEDIA_URL_SPLIT_RE).map((x) => x.trim()).filter(Boolean);
}

export function appendMediaUrl(existing: string, nextUrl: string): string {
  const list = splitMediaList(existing);
  const clean = String(nextUrl || '').trim();
  if (!clean) return existing;
  if (!list.includes(clean)) list.push(clean);
  return list.join('\n');
}

function escapeXml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function pickBodyFill(color?: string | null): string {
  const c = String(color || '').toLowerCase();
  if (c.includes('đen') || c.includes('black')) return '#1f2937';
  if (c.includes('đỏ') || c.includes('red')) return '#b91c1c';
  if (c.includes('xanh') || c.includes('blue')) return '#1d4ed8';
  if (c.includes('bạc') || c.includes('xám') || c.includes('silver') || c.includes('gray')) return '#94a3b8';
  if (c.includes('vàng') || c.includes('gold')) return '#ca8a04';
  return '#0f766e';
}

export function buildVehicleSvgDataUrl(model?: string | null, color?: string | null, vin?: string | null): string {
  const rawLabel = (model || vin || 'MiniVehicle').trim();
  const label = escapeXml(rawLabel.length > 22 ? `${rawLabel.slice(0, 21)}…` : rawLabel);
  const fill = pickBodyFill(color);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 100'><rect width='160' height='100' rx='10' fill='#f1f5f9'/><path d='M18 62 L30 44 Q34 38 42 38 L108 38 Q116 38 122 46 L140 56 Q146 58 146 66 L146 70 L18 70 Z' fill='${fill}' stroke='#334155' stroke-width='2'/><path d='M44 42 L58 42 L58 54 L36 54 Z M64 42 L104 42 L116 54 L64 54 Z' fill='#cbd5e1'/><circle cx='44' cy='72' r='11' fill='#0f172a'/><circle cx='122' cy='72' r='11' fill='#0f172a'/><circle cx='44' cy='72' r='5' fill='#94a3b8'/><circle cx='122' cy='72' r='5' fill='#94a3b8'/><text x='80' y='94' font-size='9' text-anchor='middle' fill='#475569' font-family='sans-serif'>${label}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function resolveVehicleThumb(
  imageUrl?: string | null,
  model?: string | null,
  color?: string | null,
  vin?: string | null
): string {
  const first = splitMediaList(imageUrl)[0];
  if (first) return first;
  return buildVehicleSvgDataUrl(model, color, vin);
}

export function VehicleThumbnail({
  src,
  model,
  color,
  vin,
  width = 56,
  height = 38,
  style,
  className = '',
  onClick
}: {
  src?: string | null;
  model?: string | null;
  color?: string | null;
  vin?: string | null;
  width?: number;
  height?: number;
  style?: React.CSSProperties;
  className?: string;
  onClick?: () => void;
}) {
  const fallback = buildVehicleSvgDataUrl(model, color, vin);
  const initial = resolveVehicleThumb(src, model, color, vin);
  return (
    <img
      src={initial}
      alt={model || vin || 'Xe VIN'}
      width={width}
      height={height}
      className={className}
      onClick={onClick}
      onError={(e) => {
        const img = e.currentTarget;
        if (img.dataset.fallbackApplied === '1') return;
        img.dataset.fallbackApplied = '1';
        img.src = fallback;
      }}
      style={{
        width,
        height,
        objectFit: 'cover',
        borderRadius: 6,
        border: '1px solid #cbd5e1',
        background: '#f8fafc',
        display: 'block',
        flexShrink: 0,
        cursor: onClick ? 'pointer' : undefined,
        ...style
      }}
    />
  );
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không đọc được tệp đã chọn.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadVehicleMediaFile(
  file: File,
  kind: 'image' | 'video' | 'pdf',
  ownerId = ''
): Promise<string> {
  const token = getAccessToken();
  const headers: Record<string, string> = { 'X-Api-Key': getTenantApiKey() };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  if (kind === 'image') {
    const dataUrl = await fileToDataUrl(file);
    try {
      const res = await fetch('/api/v1/media/upload', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ ownerType: 'vin_vehicle', ownerId, fileName: file.name, dataUrl })
      });
      if (res.ok) {
        const j = await res.json();
        if (j?.url) return j.url;
      }
    } catch (err) {
      console.warn('Tải ảnh lên /api/v1/media/upload thất bại, chuyển sang VinaMediaVault:', err);
    }
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('title', file.name);
      const res = await fetch('/api/v1/vina-media/upload', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: fd
      });
      if (res.ok) {
        const j = await res.json();
        if (j?.url) return j.url;
      }
    } catch (err) {
      console.warn('Tải ảnh lên /api/v1/vina-media/upload thất bại, dùng inline data URL:', err);
    }
    return dataUrl;
  }

  // Video or PDF: upload via VinaMediaVault (/api/v1/vina-media/upload)
  const fd = new FormData();
  fd.append('file', file);
  fd.append('title', ownerId ? `${ownerId} - ${file.name}` : file.name);
  const res = await fetch('/api/v1/vina-media/upload', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: fd
  });
  if (res.ok) {
    const j = await res.json();
    if (j?.url) return j.url;
  }
  return await fileToDataUrl(file);
}

export function VehicleMediaAttachmentsView({
  imageUrl,
  videoUrl,
  pdfUrl,
  model,
  color,
  vin
}: {
  imageUrl?: string | null;
  videoUrl?: string | null;
  pdfUrl?: string | null;
  model?: string | null;
  color?: string | null;
  vin?: string | null;
}) {
  const images = splitMediaList(imageUrl);
  const videos = splitMediaList(videoUrl);
  const pdfs = splitMediaList(pdfUrl);
  const fallback = buildVehicleSvgDataUrl(model, color, vin);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div>
        <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
          <ImageIcon size={14} /> Hình ảnh Xe ({images.length > 0 ? images.length : 1})
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {(images.length > 0 ? images : [fallback]).map((src, idx) => (
            <a key={`${idx}-${src.slice(0, 24)}`} href={src} target="_blank" rel="noreferrer" title="Mở ảnh xe">
              <img
                src={src}
                alt={`${model || vin || 'Xe'} #${idx + 1}`}
                onError={(e) => {
                  const img = e.currentTarget;
                  if (img.dataset.fallbackApplied === '1') return;
                  img.dataset.fallbackApplied = '1';
                  img.src = fallback;
                }}
                style={{ width: 128, height: 86, objectFit: 'cover', borderRadius: 8, border: '1px solid #cbd5e1', background: '#f8fafc', display: 'block' }}
              />
            </a>
          ))}
        </div>
      </div>

      {videos.length > 0 && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Film size={14} /> Video kiểm tra / giới thiệu ({videos.length})
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
            {videos.map((vUrl, idx) => (
              <div key={`${idx}-${vUrl.slice(0, 24)}`} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 8, background: '#f8fafc' }}>
                <video
                  controls
                  preload="metadata"
                  src={vUrl}
                  style={{ width: '100%', maxHeight: 200, borderRadius: 6, background: '#0f172a', display: 'block' }}
                />
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 4, overflowWrap: 'anywhere' }}>{vUrl}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {pdfs.length > 0 && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
            <FileText size={14} /> Tài liệu PDF đính kèm ({pdfs.length})
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {pdfs.map((pUrl, idx) => (
              <button
                key={`${idx}-${pUrl.slice(0, 24)}`}
                type="button"
                className="btn outline xs"
                onClick={() => {
                  const opened = openVinaPdfPreview(pUrl, `Tài liệu PDF #${idx + 1}`, `tai-lieu-${vin || 'xe'}-${idx + 1}.pdf`);
                  if (!opened) window.open(pUrl, '_blank', 'noopener,noreferrer');
                }}
              >
                <FileText size={12} /> Xem PDF #{idx + 1}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function VehicleMediaInputs({
  imageUrl,
  videoUrl,
  pdfUrl,
  ownerId = '',
  model,
  color,
  onChangeImage,
  onChangeVideo,
  onChangePdf
}: {
  imageUrl: string;
  videoUrl: string;
  pdfUrl: string;
  ownerId?: string;
  model?: string;
  color?: string;
  onChangeImage: (val: string) => void;
  onChangeVideo: (val: string) => void;
  onChangePdf: (val: string) => void;
}) {
  const [busyKind, setBusyKind] = useState<string>('');
  const [err, setErr] = useState('');

  const handleUpload = async (file: File | undefined, kind: 'image' | 'video' | 'pdf') => {
    if (!file) return;
    setErr('');
    setBusyKind(kind);
    try {
      const uploadedUrl = await uploadVehicleMediaFile(file, kind, ownerId);
      if (kind === 'image') onChangeImage(appendMediaUrl(imageUrl, uploadedUrl));
      else if (kind === 'video') onChangeVideo(appendMediaUrl(videoUrl, uploadedUrl));
      else onChangePdf(appendMediaUrl(pdfUrl, uploadedUrl));
    } catch (e: any) {
      setErr(e?.message || 'Tải tệp lên thất bại.');
    } finally {
      setBusyKind('');
    }
  };

  const imgList = splitMediaList(imageUrl);
  const vidList = splitMediaList(videoUrl);
  const pdfList = splitMediaList(pdfUrl);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 10, border: '1px solid #e2e8f0', borderRadius: 8, background: '#f8fafc' }}>
      {err && <div style={{ fontSize: 12, color: '#b91c1c' }}>{err}</div>}

      <div>
        <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
          Ảnh xe (URL hoặc tải tệp ảnh PNG/JPG/WebP/SVG)
        </label>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            className="mv-input"
            style={{ flex: '1 1 240px' }}
            value={imageUrl}
            onChange={(e) => onChangeImage(e.target.value)}
            placeholder="https://... hoặc /api/v1/media/... (nhiều link cách nhau bằng xuống dòng)"
          />
          <label className="btn outline xs" style={{ cursor: 'pointer', margin: 0 }}>
            <Upload size={12} /> {busyKind === 'image' ? 'Đang tải...' : 'Chọn tệp Ảnh'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              style={{ display: 'none' }}
              disabled={busyKind !== ''}
              onChange={(e) => {
                void handleUpload(e.target.files?.[0], 'image');
                e.target.value = '';
              }}
            />
          </label>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
          {(imgList.length > 0 ? imgList : [buildVehicleSvgDataUrl(model, color, ownerId)]).map((src, i) => (
            <img
              key={`${i}-${src.slice(0, 20)}`}
              src={src}
              alt={`Preview ${i + 1}`}
              onError={(e) => {
                const img = e.currentTarget;
                if (img.dataset.fallbackApplied === '1') return;
                img.dataset.fallbackApplied = '1';
                img.src = buildVehicleSvgDataUrl(model, color, ownerId);
              }}
              style={{ width: 72, height: 50, objectFit: 'cover', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff' }}
            />
          ))}
        </div>
      </div>

      <div>
        <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
          Video kiểm tra / giao xe (URL hoặc tải MP4/WebM)
        </label>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            className="mv-input"
            style={{ flex: '1 1 240px' }}
            value={videoUrl}
            onChange={(e) => onChangeVideo(e.target.value)}
            placeholder="https://... hoặc /api/v1/vina-media/file/... (.mp4, .webm)"
          />
          <label className="btn outline xs" style={{ cursor: 'pointer', margin: 0 }}>
            <Upload size={12} /> {busyKind === 'video' ? 'Đang tải...' : 'Chọn tệp Video'}
            <input
              type="file"
              accept="video/mp4,video/webm,video/*"
              style={{ display: 'none' }}
              disabled={busyKind !== ''}
              onChange={(e) => {
                void handleUpload(e.target.files?.[0], 'video');
                e.target.value = '';
              }}
            />
          </label>
        </div>
        {vidList.length > 0 && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
            {vidList.map((v, i) => (
              <video
                key={`${i}-${v.slice(0, 20)}`}
                controls
                preload="metadata"
                src={v}
                style={{ width: 200, maxHeight: 120, borderRadius: 6, background: '#0f172a' }}
              />
            ))}
          </div>
        )}
      </div>

      <div>
        <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
          Tài liệu PDF thông số / COC / Kiểm định (URL hoặc tải tệp PDF)
        </label>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            className="mv-input"
            style={{ flex: '1 1 240px' }}
            value={pdfUrl}
            onChange={(e) => onChangePdf(e.target.value)}
            placeholder="https://... hoặc /api/v1/vina-media/file/... (.pdf)"
          />
          <label className="btn outline xs" style={{ cursor: 'pointer', margin: 0 }}>
            <Upload size={12} /> {busyKind === 'pdf' ? 'Đang tải...' : 'Chọn tệp PDF'}
            <input
              type="file"
              accept="application/pdf,.pdf"
              style={{ display: 'none' }}
              disabled={busyKind !== ''}
              onChange={(e) => {
                void handleUpload(e.target.files?.[0], 'pdf');
                e.target.value = '';
              }}
            />
          </label>
        </div>
        {pdfList.length > 0 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            {pdfList.map((p, i) => (
              <a key={`${i}-${p.slice(0, 20)}`} href={p} target="_blank" rel="noreferrer" className="btn outline xs" style={{ textDecoration: 'none' }}>
                <FileText size={12} /> PDF #{i + 1}
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Code2, Eye, Send } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { Modal, StatusBadge } from '../components/UiPrimitives';

export function DeliveryOrdersPage() {
  const { notify } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'do' | 'reservations' | 'invoices'>('do');
  const [rows, setRows] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [dealers, setDealers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [resOpen, setResOpen] = useState(false);
  const [resForm, setResForm] = useState({ vin: '', dealerCode: 'VN001', customerName: '', customerPhone: '', depositVnd: '20000000', holdDays: '3', note: '' });
  const [xmlModal, setXmlModal] = useState<any>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [oRes, dRes, rRes, invRes] = await Promise.all([
        apiFetch('/api/delivery-orders'),
        apiFetch('/api/v1/masters/dealers?pageSize=50').catch(() => ({ items: [] })),
        apiFetch('/api/v1/reservations').catch(() => ({ items: [] })),
        apiFetch('/api/v1/invoices/tt78').catch(() => ({ items: [] }))
      ]);
      setRows(oRes.items || []);
      setDealers(dRes.items || []);
      setReservations(rRes.items || []);
      setInvoices(invRes.items || []);
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openDoDetail = (doNo: string) => {
    navigate(`/delivery-orders/${encodeURIComponent(doNo)}`);
  };

  const generateInvoiceXml = async (refType: string, refNo: string) => {
    try {
      const res = await apiFetch('/api/v1/invoices/tt78/generate', { method: 'POST', body: { refType, refNo } });
      setXmlModal(res);
      notify(true, `Đã lập hóa đơn TT78 ${res.invoiceNo}`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const sendHilo = async (invoiceNo: string) => {
    try {
      const res = await apiFetch(`/api/v1/invoices/tt78/${encodeURIComponent(invoiceNo)}/submit-hilo`, { method: 'POST', body: {} });
      setXmlModal(res);
      notify(true, `Đã phát hành hóa đơn ${invoiceNo} qua CQT Hilo (${res.cqtCode})`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleCreateReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/reservations', {
        method: 'POST',
        body: {
          vin: resForm.vin,
          dealerCode: resForm.dealerCode,
          customerName: resForm.customerName,
          customerPhone: resForm.customerPhone || null,
          depositVnd: Number(resForm.depositVnd || 0),
          holdDays: Number(resForm.holdDays || 3),
          note: resForm.note || null
        }
      });
      notify(true, 'Đã tạo phiếu giữ chỗ VIN thành công.');
      setResOpen(false);
      setResForm({ vin: '', dealerCode: 'VN001', customerName: '', customerPhone: '', depositVnd: '20000000', holdDays: '3', note: '' });
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const releaseReservation = async (resNo: string) => {
    try {
      await apiFetch(`/api/v1/reservations/${encodeURIComponent(resNo)}/release`, { method: 'POST', body: {} });
      notify(true, `Đã giải phóng giữ chỗ ${resNo}`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const doColumns: ColumnDef<any>[] = [
    {
      key: 'doNo',
      header: 'Số Lệnh giao (DO)',
      render: (r) => (
        <div>
          <button type="button" className="mv-code-link mono" onClick={() => openDoDetail(r.doNo)}>
            {r.doNo}
          </button>
          <div style={{ fontSize: 11, color: '#64748b' }}>{r.orderType || 'Wholesale'}</div>
        </div>
      ),
      exportValue: (r) => `${r.doNo} (${r.orderType || 'Wholesale'})`
    },
    { key: 'dealerCode', header: 'Đại lý' },
    { key: 'count', header: 'Số xe', align: 'right' },
    { key: 'totalValueVnd', header: 'Giá trị DO', align: 'right', render: (r) => <span className="tnum">{Number(r.totalValueVnd || 0).toLocaleString('vi-VN')} đ</span> },
    { key: 'vins', header: 'Danh sách VIN', render: (r) => <span className="mono">{(r.vins || []).join(', ')}</span>, exportValue: (r) => (r.vins || []).join(', ') },
    { key: 'status', header: 'Trạng thái', render: (r) => <div><StatusBadge value={r.status} />{r.creditOverrideApproved && <div style={{ fontSize: 10.5, color: '#d97706' }}>Credit Override</div>}</div>, exportValue: (r) => r.status },
    {
      key: '_actions',
      header: 'Thao tác',
      render: (r) => (
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          <button type="button" className="btn xs" onClick={() => openDoDetail(r.doNo)}>
            <Eye size={12} /> Xem chi tiết
          </button>
          {r.status !== 'Cancelled' && (
            <button type="button" className="btn outline xs" onClick={() => void generateInvoiceXml('DeliveryOrder', r.doNo)}>
              <Code2 size={12} /> TT78 XML
            </button>
          )}
        </div>
      )
    }
  ];

  const resColumns: ColumnDef<any>[] = [
    { key: 'reservationNo', header: 'Mã Giữ chỗ', render: (r) => <strong className="mono">{r.reservationNo}</strong> },
    {
      key: 'vin',
      header: 'Số khung VIN',
      render: (r) => (
        <button type="button" className="mv-code-link mono" onClick={() => navigate(`/vehicles/${encodeURIComponent(r.vin)}`)}>
          {r.vin}
        </button>
      )
    },
    { key: 'dealerCode', header: 'Đại lý' },
    { key: 'customerName', header: 'Khách hàng / SĐT', render: (r) => `${r.customerName} · ${r.customerPhone || '—'}` },
    { key: 'depositVnd', header: 'Tiền cọc', align: 'right', render: (r) => `${Number(r.depositVnd || 0).toLocaleString('vi-VN')} đ` },
    { key: 'expiresAt', header: 'Hết hạn TTL', render: (r) => new Date(r.expiresAt).toLocaleDateString('vi-VN'), exportValue: (r) => new Date(r.expiresAt).toLocaleDateString('vi-VN') },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: '_actions',
      header: 'Thao tác',
      render: (r) => r.status === 'Active' ? (
        <button type="button" className="btn danger xs" onClick={() => void releaseReservation(r.reservationNo)}>Giải phóng VIN</button>
      ) : null
    }
  ];

  const invColumns: ColumnDef<any>[] = [
    { key: 'invoiceNo', header: 'Số HĐĐT', render: (r) => <strong className="mono">{r.invoiceNo}</strong> },
    { key: 'refNo', header: 'Chứng từ gốc', render: (r) => `${r.refType} · ${r.refNo}` },
    { key: 'buyerName', header: 'Bên mua (NMua)', render: (r) => <div>{r.buyerName}<div className="mono" style={{ fontSize: 11, color: '#64748b' }}>MST: {r.buyerTaxCode}</div></div>, exportValue: (r) => `${r.buyerName} (${r.buyerTaxCode})` },
    { key: 'totalAmountVnd', header: 'Tổng thanh toán', align: 'right', render: (r) => <strong className="tnum">{Number(r.totalAmountVnd || 0).toLocaleString('vi-VN')} đ</strong> },
    { key: 'hiloStatus', header: 'Hilo / CQT', render: (r) => <div><StatusBadge value={r.hiloStatus} />{r.cqtCode && <div className="mono" style={{ fontSize: 10.5 }}>{r.cqtCode}</div>}</div>, exportValue: (r) => `${r.hiloStatus} ${r.cqtCode || ''}` },
    {
      key: '_actions',
      header: 'XML / CQT',
      render: (r) => (
        <div style={{ display: 'flex', gap: 5 }}>
          <button type="button" className="btn outline xs" onClick={() => setXmlModal(r)}><Code2 size={12} /> Xem XML</button>
          {r.hiloStatus !== 'AcceptedCqt' && (
            <button type="button" className="btn teal xs" onClick={() => void sendHilo(r.invoiceNo)}><Send size={12} /> Gửi Hilo</button>
          )}
        </div>
      )
    }
  ];

  return (
    <div>
      <div className="mv-card" style={{ display: 'flex', gap: 8, padding: '10px 14px', flexWrap: 'wrap' }}>
        <button type="button" className={`btn ${tab === 'do' ? '' : 'outline'}`} onClick={() => setTab('do')}>Lệnh giao xe DO ({rows.length})</button>
        <button type="button" className={`btn ${tab === 'reservations' ? '' : 'outline'}`} onClick={() => setTab('reservations')}>Giữ chỗ VIP &amp; Đặt cọc ({reservations.length})</button>
        <button type="button" className={`btn ${tab === 'invoices' ? '' : 'outline'}`} onClick={() => setTab('invoices')}>Hóa đơn TT78 &amp; Hilo CQT ({invoices.length})</button>
      </div>

      {tab === 'do' && (
        <DataTable
          title="Quản lý Lệnh giao xe Sỉ/Lẻ (Delivery Orders & Credit Gate)"
          rows={rows}
          columns={doColumns}
          loading={loading}
          searchPlaceholder="Tìm số DO, VIN, đại lý..."
          onCreate={() => navigate('/delivery-orders/new')}
          createLabel="+ Lập lệnh giao xe (DO)"
          rowKey={(r, i) => String(r.doNo ?? i)}
          onRowDoubleClick={(r) => openDoDetail(r.doNo)}
        />
      )}

      {tab === 'reservations' && (
        <DataTable
          title="Phiếu giữ chỗ Phân bổ VIN có thời hạn (Reservations TTL)"
          rows={reservations}
          columns={resColumns}
          loading={loading}
          searchPlaceholder="Tìm mã giữ chỗ, VIN, khách hàng..."
          onCreate={() => setResOpen(true)}
          createLabel="+ Giữ chỗ VIN VIP"
          rowKey={(r, i) => String(r.reservationNo ?? i)}
        />
      )}

      {tab === 'invoices' && (
        <DataTable
          title="Hóa đơn Điện tử TT78 2.1.0 & Cổng Thuế Hilo CQT"
          rows={invoices}
          columns={invColumns}
          loading={loading}
          searchPlaceholder="Tìm số hóa đơn, chứng từ, đại lý..."
          rowKey={(r, i) => String(r.invoiceNo ?? i)}
        />
      )}

      <Modal open={resOpen} title="Tạo Phiếu Giữ chỗ VIN (Reservation TTL)" onClose={() => setResOpen(false)}>
        <form onSubmit={handleCreateReservation} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="mv-field"><label>Số khung VIN (đang InStock) *</label><input className="mv-input mono" required value={resForm.vin} onChange={(e) => setResForm({ ...resForm, vin: e.target.value })} placeholder="KMHCT41DBRU000008" /></div>
          <div className="mv-field">
            <label>Đại lý giữ xe *</label>
            <select className="mv-select" value={resForm.dealerCode} onChange={(e) => setResForm({ ...resForm, dealerCode: e.target.value })}>
              {dealers.length > 0 ? dealers.map((d) => <option key={d.dealerCode} value={d.dealerCode}>{d.dealerCode} — {d.dealerName}</option>) : <option value="VN001">VN001</option>}
            </select>
          </div>
          <div className="mv-field"><label>Tên khách hàng đặt cọc *</label><input className="mv-input" required value={resForm.customerName} onChange={(e) => setResForm({ ...resForm, customerName: e.target.value })} /></div>
          <div className="mv-field"><label>Số ĐT / Tiền cọc (VND)</label><div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}><input className="mv-input" placeholder="09..." value={resForm.customerPhone} onChange={(e) => setResForm({ ...resForm, customerPhone: e.target.value })} /><input className="mv-input" type="number" value={resForm.depositVnd} onChange={(e) => setResForm({ ...resForm, depositVnd: e.target.value })} /></div></div>
          <div className="mv-field"><label>Số ngày giữ chỗ (TTL)</label><input className="mv-input" type="number" min={1} max={30} value={resForm.holdDays} onChange={(e) => setResForm({ ...resForm, holdDays: e.target.value })} /></div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setResOpen(false)}>Hủy</button>
            <button type="submit" className="btn">Lưu giữ chỗ</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!xmlModal} wide title={`XML Hóa đơn TT78 2.1.0 — ${xmlModal?.invoiceNo || ''}`} onClose={() => setXmlModal(null)}>
        {xmlModal && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div><strong>Người mua (&lt;NMua&gt;):</strong> {xmlModal.buyerName} · MST: <span className="mono">{xmlModal.buyerTaxCode}</span></div>
            <div><strong>Tổng thanh toán:</strong> {Number(xmlModal.totalAmountVnd || 0).toLocaleString('vi-VN')} đ — <em>{xmlModal.amountInWordsVi}</em></div>
            <div><strong>Trạng thái Hilo / CQT:</strong> <StatusBadge value={xmlModal.hiloStatus} /> {xmlModal.cqtCode && <span className="mono">({xmlModal.cqtCode})</span>}</div>
            <pre style={{ background: '#0f172a', color: '#e2e8f0', padding: 12, borderRadius: 8, overflowX: 'auto', fontSize: 11.5 }}>{xmlModal.xmlPayload}</pre>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              {xmlModal.hiloStatus !== 'AcceptedCqt' && (
                <button type="button" className="btn teal" onClick={() => void sendHilo(xmlModal.invoiceNo)}>
                  <Send size={13} /> Đẩy cổng Hilo CQT
                </button>
              )}
              <button type="button" className="btn outline" onClick={() => setXmlModal(null)}>Đóng</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

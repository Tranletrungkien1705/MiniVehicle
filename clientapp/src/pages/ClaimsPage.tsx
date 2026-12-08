import React, { useCallback, useEffect, useState } from 'react';
import { Code2, Send } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { Modal, StatusBadge } from '../components/UiPrimitives';

export function ClaimsPage() {
  const { notify } = useAuth();
  const [tab, setTab] = useState<'claims' | 'batches'>('claims');
  const [rows, setRows] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [totalApprovedValue, setTotalApprovedValue] = useState(0);
  const [dealers, setDealers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    vin: '',
    dealerCode: 'VN001',
    issue: '',
    partsCost: '1500000',
    laborCost: '450000',
    odoKm: '5000',
    opCode: 'EL-TPMS-01',
    componentGroup: 'Basic',
    saveAsDraft: false
  });

  const [batchOpen, setBatchOpen] = useState(false);
  const [batchForm, setBatchForm] = useState({ dealerCode: 'VN001', periodMonth: new Date().toISOString().slice(0, 7) });
  const [xmlModal, setXmlModal] = useState<any>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, dRes, bRes] = await Promise.all([
        apiFetch('/api/claims'),
        apiFetch('/api/v1/masters/dealers?pageSize=50').catch(() => ({ items: [] })),
        apiFetch('/api/v1/claims/settlement-batches').catch(() => ({ items: [] }))
      ]);
      setRows(cRes.items || []);
      setTotalApprovedValue(cRes.totalApprovedValue || 0);
      setDealers(dRes.items || []);
      setBatches(bRes.items || []);
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/claims', {
        method: 'POST',
        body: {
          vin: form.vin,
          dealerCode: form.dealerCode,
          issue: form.issue,
          partsCost: Number(form.partsCost || 0),
          laborCost: Number(form.laborCost || 0),
          odoKm: Number(form.odoKm || 0),
          opCode: form.opCode,
          componentGroup: form.componentGroup,
          saveAsDraft: form.saveAsDraft
        }
      });
      notify(true, 'Đã tạo hồ sơ bảo hành.');
      setOpen(false);
      setForm((p) => ({ ...p, vin: '', issue: '' }));
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/v1/claims/settlement-batches', { method: 'POST', body: batchForm });
      notify(true, `Đã lập bảng kê quyết toán ${res.batchNo} (${res.claimCount} claim)`);
      setBatchOpen(false);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const settleBatch = async (batchNo: string) => {
    try {
      await apiFetch(`/api/v1/claims/settlement-batches/${encodeURIComponent(batchNo)}/settle`, { method: 'POST', body: {} });
      notify(true, `Đã chốt quyết toán bảng kê ${batchNo}`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const generateBatchXml = async (batchNo: string) => {
    try {
      const res = await apiFetch('/api/v1/invoices/tt78/generate', { method: 'POST', body: { refType: 'WarrantySettlement', refNo: batchNo } });
      setXmlModal(res);
      notify(true, `Đã phát hành hóa đơn TT78 ${res.invoiceNo} cho bảng kê ${batchNo}`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const sendHilo = async (invoiceNo: string) => {
    try {
      const res = await apiFetch(`/api/v1/invoices/tt78/${encodeURIComponent(invoiceNo)}/submit-hilo`, { method: 'POST', body: {} });
      setXmlModal(res);
      notify(true, `Đã đẩy CQT Hilo (${res.cqtCode})`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const stepAction = async (claimNo: string, url: string, body?: any) => {
    try {
      await apiFetch(url, { method: 'POST', body });
      notify(true, `Đã cập nhật Claim ${claimNo}`);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const columns: ColumnDef<any>[] = [
    { key: 'claimNo', header: 'Số Claim', render: (r) => <strong className="mono">{r.claimNo}</strong> },
    { key: 'vin', header: 'Số khung VIN', render: (r) => <span className="mono">{r.vin}</span> },
    { key: 'dealerCode', header: 'Đại lý' },
    { key: 'componentGroup', header: 'Nhóm cụm / ODO', render: (r) => <div><span>{r.componentGroup || 'Basic'}</span><div style={{ fontSize: 11, color: '#64748b' }}>{Number(r.odoKm || 0).toLocaleString('vi-VN')} km</div></div>, exportValue: (r) => `${r.componentGroup || 'Basic'} ${r.odoKm || 0}km` },
    { key: 'issue', header: 'Mô tả lỗi kỹ thuật' },
    { key: 'total', header: 'Tổng chi phí (đ)', align: 'right', render: (r) => <strong className="tnum">{Number(r.total || 0).toLocaleString('vi-VN')} đ</strong>, exportValue: (r) => String(r.total || 0) },
    { key: 'rmaStatus', header: 'RMA Phụ tùng', render: (r) => r.requiresRma ? <StatusBadge value={r.rmaStatus} /> : <span style={{ color: '#94a3b8' }}>Không cần</span> },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: '_actions',
      header: 'Thẩm định & Quyết toán',
      render: (r) => (
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {r.status === 'Draft' && (
            <button type="button" className="btn xs" onClick={() => void stepAction(r.claimNo, `/api/v1/claims/${encodeURIComponent(r.claimNo)}/submit`)}>Gửi duyệt</button>
          )}
          {r.status === 'Submitted' && (
            <button type="button" className="btn xs" onClick={() => void stepAction(r.claimNo, `/api/v1/claims/${encodeURIComponent(r.claimNo)}/inspect`, { inspectorName: 'Giám định viên OEM', note: 'Đã đối chiếu ảnh lỗi & ODO hợp lệ' })}>Giám định</button>
          )}
          {(r.status === 'Submitted' || r.status === 'Inspected') && (
            <>
              <button type="button" className="btn ok xs" onClick={() => void stepAction(r.claimNo, `/api/claims/${encodeURIComponent(r.claimNo)}/approve`, { note: 'Đạt tiêu chuẩn bảo hành' })}>Duyệt</button>
              <button type="button" className="btn danger xs" onClick={() => { const reason = window.prompt('Lý do từ chối:', 'Không thuộc phạm vi bảo hành'); if (reason) void stepAction(r.claimNo, `/api/claims/${encodeURIComponent(r.claimNo)}/reject`, { note: reason }); }}>Từ chối</button>
            </>
          )}
          {r.status === 'Approved' && r.requiresRma && r.rmaStatus === 'PendingReturn' && (
            <button type="button" className="btn warn xs" onClick={() => void stepAction(r.claimNo, `/api/v1/claims/${encodeURIComponent(r.claimNo)}/rma-receive`, { note: 'Kho OEM đã nhận phụ tùng lỗi' })}>Nhận RMA</button>
          )}
          {r.status === 'Approved' && (!r.requiresRma || r.rmaStatus === 'ReceivedAtOem') && (
            <button type="button" className="btn ok xs" onClick={() => void stepAction(r.claimNo, `/api/claims/${encodeURIComponent(r.claimNo)}/settle`)}>Quyết toán</button>
          )}
        </div>
      )
    }
  ];

  const batchColumns: ColumnDef<any>[] = [
    { key: 'batchNo', header: 'Mã Bảng kê', render: (r) => <strong className="mono">{r.batchNo}</strong> },
    { key: 'dealerCode', header: 'Đại lý' },
    { key: 'periodMonth', header: 'Kỳ quyết toán' },
    { key: 'claimCount', header: 'Số Claim', align: 'right' },
    { key: 'totalPartsVnd', header: 'Tiền phụ tùng', align: 'right', render: (r) => `${Number(r.totalPartsVnd || 0).toLocaleString('vi-VN')} đ` },
    { key: 'totalLaborVnd', header: 'Tiền công FRT', align: 'right', render: (r) => `${Number(r.totalLaborVnd || 0).toLocaleString('vi-VN')} đ` },
    { key: 'totalApprovedVnd', header: 'Tổng duyệt', align: 'right', render: (r) => <strong className="tnum">{Number(r.totalApprovedVnd || 0).toLocaleString('vi-VN')} đ</strong> },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: '_actions',
      header: 'Thao tác',
      render: (r) => (
        <div style={{ display: 'flex', gap: 4 }}>
          {r.status !== 'Settled' && (
            <button type="button" className="btn ok xs" onClick={() => void settleBatch(r.batchNo)}>Chốt Quyết toán</button>
          )}
          <button type="button" className="btn outline xs" onClick={() => void generateBatchXml(r.batchNo)}>
            <Code2 size={12} /> TT78 XML
          </button>
        </div>
      )
    }
  ];

  return (
    <div>
      <div className="mv-kpis">
        <div className="mv-kpi">
          <div className="mv-kpi-label">Tổng số Yêu cầu Bảo hành</div>
          <div className="mv-kpi-val">{rows.length}</div>
          <div className="mv-kpi-sub">Luồng Draft → Submitted → Inspected → Approved → Settled</div>
        </div>
        <div className="mv-kpi">
          <div className="mv-kpi-label">Tổng giá trị đã Duyệt / Quyết toán</div>
          <div className="mv-kpi-val" style={{ color: 'var(--teal)' }}>{Number(totalApprovedValue).toLocaleString('vi-VN')} đ</div>
          <div className="mv-kpi-sub">Tự động yêu cầu RMA với Claim &gt; 15 triệu đ · Hỗ trợ Bảng kê TT78</div>
        </div>
      </div>

      <div className="mv-card" style={{ display: 'flex', gap: 8, padding: '10px 14px' }}>
        <button type="button" className={`btn ${tab === 'claims' ? '' : 'outline'}`} onClick={() => setTab('claims')}>Yêu cầu Bảo hành ({rows.length})</button>
        <button type="button" className={`btn ${tab === 'batches' ? '' : 'outline'}`} onClick={() => setTab('batches')}>Bảng kê Quyết toán Đại lý ({batches.length})</button>
      </div>

      {tab === 'claims' ? (
        <DataTable
          title="Thẩm định & Quyết toán Bảo hành (Warranty Claims)"
          rows={rows}
          columns={columns}
          loading={loading}
          searchPlaceholder="Tìm số Claim, VIN, đại lý, lỗi kỹ thuật..."
          onCreate={() => setOpen(true)}
          createLabel="+ Tạo yêu cầu Bảo hành"
        />
      ) : (
        <DataTable
          title="Bảng kê Quyết toán Bảo hành & Credit Memo Đại lý"
          rows={batches}
          columns={batchColumns}
          loading={loading}
          searchPlaceholder="Tìm mã bảng kê, đại lý, kỳ..."
          onCreate={() => setBatchOpen(true)}
          createLabel="+ Gom Bảng kê Quyết toán"
        />
      )}

      <Modal open={open} wide title="Tạo Yêu cầu Bảo hành (Warranty Claim)" onClose={() => setOpen(false)}>
        <form onSubmit={handleCreate} className="mv-form-grid">
          <div className="mv-field"><label>Số khung VIN (xe đã giao) *</label><input className="mv-input mono" required value={form.vin} onChange={(e) => setForm({ ...form, vin: e.target.value })} placeholder="KMHCT41DBRU000005" /></div>
          <div className="mv-field">
            <label>Đại lý thực hiện *</label>
            <select className="mv-select" value={form.dealerCode} onChange={(e) => setForm({ ...form, dealerCode: e.target.value })}>
              {dealers.length > 0 ? dealers.map((d) => <option key={d.dealerCode} value={d.dealerCode}>{d.dealerCode} — {d.dealerName}</option>) : <option value="VN001">VN001</option>}
            </select>
          </div>
          <div className="mv-field"><label>ODO tại thời điểm sửa (km) *</label><input className="mv-input" type="number" required value={form.odoKm} onChange={(e) => setForm({ ...form, odoKm: e.target.value })} /></div>
          <div className="mv-field">
            <label>Nhóm cụm chi tiết</label>
            <select className="mv-select" value={form.componentGroup} onChange={(e) => setForm({ ...form, componentGroup: e.target.value })}>
              <option value="Basic">Basic (Cơ bản)</option>
              <option value="Powertrain">Powertrain (Động cơ / Hộp số)</option>
              <option value="EvBattery">EvBattery (Pin cao áp EV)</option>
              <option value="Paint">Paint (Sơn / Thân vỏ)</option>
              <option value="Consumable">Consumable (Vật tư tiêu hao)</option>
            </select>
          </div>
          <div className="mv-field"><label>Chi phí phụ tùng (VND)</label><input className="mv-input" type="number" value={form.partsCost} onChange={(e) => setForm({ ...form, partsCost: e.target.value })} /></div>
          <div className="mv-field"><label>Chi phí nhân công FRT (VND)</label><input className="mv-input" type="number" value={form.laborCost} onChange={(e) => setForm({ ...form, laborCost: e.target.value })} /></div>
          <div className="mv-field" style={{ gridColumn: '1 / -1' }}><label>Mô tả hiện tượng / Lỗi kỹ thuật *</label><input className="mv-input" required value={form.issue} onChange={(e) => setForm({ ...form, issue: e.target.value })} placeholder="Mô tả chi tiết triệu chứng và mã lỗi DTC..." /></div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label style={{ fontSize: 13 }}><input type="checkbox" checked={form.saveAsDraft} onChange={(e) => setForm({ ...form, saveAsDraft: e.target.checked })} /> Lưu dạng nháp (Draft)</label>
            <div style={{ display: 'flex', gap: 8 }}><button type="button" className="btn outline" onClick={() => setOpen(false)}>Hủy</button><button type="submit" className="btn">Lưu hồ sơ Claim</button></div>
          </div>
        </form>
      </Modal>

      <Modal open={batchOpen} title="Gom Bảng kê Quyết toán Bảo hành (Claims Approved)" onClose={() => setBatchOpen(false)}>
        <form onSubmit={handleCreateBatch} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="mv-field">
            <label>Đại lý quyết toán *</label>
            <select className="mv-select" value={batchForm.dealerCode} onChange={(e) => setBatchForm({ ...batchForm, dealerCode: e.target.value })}>
              {dealers.length > 0 ? dealers.map((d) => <option key={d.dealerCode} value={d.dealerCode}>{d.dealerCode} — {d.dealerName}</option>) : <option value="VN001">VN001</option>}
            </select>
          </div>
          <div className="mv-field"><label>Kỳ hạch toán (YYYY-MM)</label><input className="mv-input mono" value={batchForm.periodMonth} onChange={(e) => setBatchForm({ ...batchForm, periodMonth: e.target.value })} /></div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn outline" onClick={() => setBatchOpen(false)}>Hủy</button>
            <button type="submit" className="btn">Tạo Bảng kê</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!xmlModal} wide title={`XML Hóa đơn Quyết toán TT78 — ${xmlModal?.invoiceNo || ''}`} onClose={() => setXmlModal(null)}>
        {xmlModal && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div><strong>Bên mua:</strong> {xmlModal.buyerName} · MST: <span className="mono">{xmlModal.buyerTaxCode}</span></div>
            <div><strong>Tổng thanh toán:</strong> {Number(xmlModal.totalAmountVnd || 0).toLocaleString('vi-VN')} đ ({xmlModal.amountInWordsVi})</div>
            <pre style={{ background: '#0f172a', color: '#e2e8f0', padding: 12, borderRadius: 8, overflowX: 'auto', fontSize: 11.5 }}>{xmlModal.xmlPayload}</pre>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              {xmlModal.hiloStatus !== 'AcceptedCqt' && (
                <button type="button" className="btn teal" onClick={() => void sendHilo(xmlModal.invoiceNo)}><Send size={13} /> Đẩy CQT Hilo</button>
              )}
              <button type="button" className="btn outline" onClick={() => setXmlModal(null)}>Đóng</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
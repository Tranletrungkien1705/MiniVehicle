import React, { useRef } from 'react';
import { X } from 'lucide-react';

const STATUS_VI: Record<string, string> = {
  Passed: 'Đạt', Pass: 'Đạt', Approved: 'Đã duyệt', Settled: 'Đã quyết toán', Open: 'Đang mở',
  Pending: 'Đang chờ', InTransit: 'Đang chuyển', Rejected: 'Từ chối', Active: 'Đang dùng', Delivered: 'Đã giao',
  Received: 'Đã nhận', Completed: 'Hoàn tất', Requested: 'Đã yêu cầu', Confirmed: 'Đã xác nhận', Critical: 'Nghiêm trọng',
  Inspected: 'Đã giám định', DueSoon: 'Sắp đến hạn', Cancelled: 'Đã hủy', SafetyStopSale: 'Dừng bán vì an toàn', Major: 'Nặng',
  Minor: 'Nhẹ', Submitted: 'Đã gửi', Released: 'Đã mở khóa', Closed: 'Đã đóng', WarrantySettled: 'Quyết toán bảo hành',
  Service5kKm: 'Bảo dưỡng 5.000 km', Service10kKm: 'Bảo dưỡng 10.000 km', Service20kKm: 'Bảo dưỡng 20.000 km', Shipped: 'Đã gửi hàng', Overdue: 'Quá hạn',
  Normal: 'Bình thường', None: 'Không', Draft: 'Nháp', Done: 'Đã xong', Converted: 'Đã chuyển đơn',
  AcceptedCqt: 'Thuế đã nhận', Transferred: 'Đã sang tên', PDI: 'Kiểm tra trước giao', PDI_Check: 'Đang kiểm tra', Created: 'Nhập kho',
  Signed: 'Đã ký', Scheduled: 'Đã hẹn', RevokedHeld5Years: 'Thu hồi, lưu 5 năm', ReceivedAtOem: 'Hãng đã nhận', ReadyForRelease: 'Chờ mở khóa',
  PendingReturn: 'Chờ trả', Notified: 'Đã báo khách', InProgress: 'Đang làm', Failed: 'Chưa đạt', Fail: 'Chưa đạt',
  Blocked: 'Bị chặn', AuctionTransferred: 'Đã bán đấu giá', ServiceAction: 'Cần bảo dưỡng', WarrantyRmaReceived: 'Đã nhận phụ tùng lỗi', WarrantyClaimSubmitted: 'Gửi yêu cầu bảo hành',
  WarrantyClaimInspected: 'Giám định bảo hành', WarrantyClaimApproved: 'Duyệt bảo hành', TransitDamage: 'Hư hại khi chở', Reserved: 'Đã giữ xe', ReservationReleased: 'Bỏ giữ xe',
  RecallNotified: 'Báo triệu hồi', RecallDone: 'Xong triệu hồi', Recall: 'Triệu hồi', PdiReworkCompleted: 'Sửa xong lỗi kiểm tra', PdiChecklist: 'Phiếu kiểm tra',
  OwnershipTransferTT79: 'Sang tên', MaintenanceCompleted: 'Bảo dưỡng xong', FleetAssigned: 'Giao đội xe', DeliveryOrder: 'Lệnh giao xe', ComplianceUpdated: 'Cập nhật hồ sơ',
  Allocated: 'Đã phân bổ', AllocatedToDealer: 'Đã phân bổ', OnDelivery: 'Đang giao', InService: 'Đang sử dụng', Registered: 'Đã đăng ký',
  YardIn: 'Vào bãi', CustomsCleared: 'Đã thông quan', InTransitPort: 'Đang về cảng', FactoryOrder: 'Đặt nhà máy',
};

export function StatusBadge({ value }: { value?: string | null }) {
  const s = (value || '—').trim();
  let cls = 'neutral';
  if (
    /^(Passed|Pass|Confirmed|Delivered|Settled|Received|Completed|Done|Normal|Active|Hoạt động|InService|Registered|Approved|ReceivedAtOem)$/i.test(
      s
    )
  ) {
    cls = 'ok';
  } else if (/^(Failed|Fail|Rejected|Cancelled|Overdue|SafetyStopSale|Đang khóa)$/i.test(s)) {
    cls = 'err';
  } else if (/^(Pending|Requested|Draft|DueSoon|PDI_Check|PendingReturn|Open|Notified)$/i.test(s)) {
    cls = 'warn';
  } else if (/^(Allocated|AllocatedToDealer|OnDelivery|InTransit|Inspected|Shipped|YardIn|CustomsCleared|InTransitPort|FactoryOrder|ServiceAction)$/i.test(s)) {
    cls = 'info';
  }
  return <span className={`badge ${cls}`} title={s}>{s.split(':').map((k) => STATUS_VI[k] ?? k).join(': ')}</span>;
}

export function Modal({
  open,
  title,
  wide,
  onClose,
  children,
  footer
}: {
  open: boolean;
  title: string;
  wide?: boolean;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const downOnBackdrop = useRef(false);
  if (!open) return null;
  return (
    <div
      className="mv-modal-bg"
      onMouseDown={(e) => { downOnBackdrop.current = e.target === e.currentTarget; }}
      onClick={(e) => {
        if (downOnBackdrop.current && e.target === e.currentTarget) onClose();
        downOnBackdrop.current = false;
      }}
    >
      <div className={`mv-modal ${wide ? 'wide' : ''}`}>
        <div className="mv-modal-head">
          <strong>{title}</strong>
          <button type="button" className="btn outline xs" onClick={onClose}>
            <X size={14} /> Đóng
          </button>
        </div>
        <div className="mv-modal-body">{children}</div>
        {footer && <div className="mv-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export const LIFECYCLE_STAGES = [
  { key: 'FactoryOrder', label: 'Đặt NM' },
  { key: 'InTransitPort', label: 'Về cảng' },
  { key: 'CustomsCleared', label: 'Thông quan' },
  { key: 'YardIn', label: 'Nhập kho' },
  { key: 'PDI_Check', label: 'Kiểm tra PDI' },
  { key: 'AllocatedToDealer', label: 'Phân bổ ĐL' },
  { key: 'OnDelivery', label: 'Đang giao' },
  { key: 'Delivered', label: 'Đã bàn giao' },
  { key: 'Registered', label: 'Đã ra biển' },
  { key: 'InService', label: 'Lưu hành/BH' },
  { key: 'Recalled', label: 'Triệu hồi' },
  { key: 'Closed', label: 'Đóng' }
];

export function LifecycleStepper({ stage }: { stage?: string | null }) {
  const curIdx = LIFECYCLE_STAGES.findIndex((s) => s.key.toLowerCase() === (stage || 'YardIn').toLowerCase());
  return (
    <div className="mv-stepper">
      {LIFECYCLE_STAGES.map((st, idx) => {
        const cls = idx === curIdx ? 'current' : idx < curIdx ? 'done' : '';
        return (
          <span key={st.key} className={`mv-step ${cls}`} title={st.key}>
            {idx + 1}. {st.label}
          </span>
        );
      })}
    </div>
  );
}

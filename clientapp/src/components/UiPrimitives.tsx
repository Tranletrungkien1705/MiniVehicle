import React, { useRef } from 'react';
import { X } from 'lucide-react';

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
  return <span className={`badge ${cls}`}>{s}</span>;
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

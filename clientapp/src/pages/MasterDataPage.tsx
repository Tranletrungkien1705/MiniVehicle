import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ColumnDef, DataTable } from '../components/DataTable';
import { Modal, StatusBadge } from '../components/UiPrimitives';

export type MasterKind =
  | 'models'
  | 'colors'
  | 'storages'
  | 'dealers'
  | 'warranty-policies'
  | 'transporters'
  | 'pdi-templates'
  | 'routes'
  | 'frt-rates'
  | 'reg-centers'
  | 'fee-schedules'
  | 'owners'
  | 'fleets'
  | 'maintenance-plans';

interface FieldSpec {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'select' | 'boolean';
  options?: string[];
  required?: boolean;
  defaultValue?: any;
}

interface MasterConfig {
  title: string;
  endpoint: string;
  searchPlaceholder: string;
  columns: ColumnDef<any>[];
  fields: FieldSpec[];
}

const MASTER_CONFIGS: Record<MasterKind, MasterConfig> = {
  models: {
    title: 'Danh mục Dòng xe & Phiên bản (Vehicle Models & Specs)',
    endpoint: '/api/v1/masters/models',
    searchPlaceholder: 'Tìm mã dòng, mã phiên bản, tên xe...',
    columns: [
      { key: 'modelCode', header: 'Mã Dòng', render: (r) => <strong className="mono">{r.modelCode}</strong> },
      { key: 'modelName', header: 'Tên Dòng xe' },
      { key: 'specCode', header: 'Mã Phiên bản', render: (r) => <span className="mono">{r.specCode}</span> },
      { key: 'specName', header: 'Tên Phiên bản' },
      { key: 'segment', header: 'Phân khúc' },
      { key: 'fuelType', header: 'Nhiên liệu', render: (r) => <StatusBadge value={r.fuelType} /> },
      { key: 'warrantyMonths', header: 'BH (Tháng / km)', render: (r) => `${r.warrantyMonths}T / ${Number(r.warrantyKm || 0).toLocaleString('vi-VN')}` },
      { key: 'wholesalePrice', header: 'Giá sỉ (VND)', align: 'right', render: (r) => `${Number(r.wholesalePrice || 0).toLocaleString('vi-VN')} đ` },
      { key: 'msrpPrice', header: 'Giá niêm yết', align: 'right', render: (r) => `${Number(r.msrpPrice || 0).toLocaleString('vi-VN')} đ` },
      { key: 'active', header: 'Trạng thái', render: (r) => <StatusBadge value={r.active ? 'Active' : 'Inactive'} /> }
    ],
    fields: [
      { name: 'modelCode', label: 'Mã Dòng xe', required: true, defaultValue: 'NEWMODEL' },
      { name: 'modelName', label: 'Tên Dòng xe', required: true, defaultValue: '' },
      { name: 'specCode', label: 'Mã Phiên bản (Unique)', required: true, defaultValue: '' },
      { name: 'specName', label: 'Tên Phiên bản', required: true, defaultValue: '' },
      { name: 'segment', label: 'Phân khúc', type: 'select', options: ['Sedan', 'SUV', 'MPV', 'EV', 'Hatchback'], defaultValue: 'SUV' },
      { name: 'fuelType', label: 'Nhiên liệu', type: 'select', options: ['ICE', 'HEV', 'BEV'], defaultValue: 'ICE' },
      { name: 'engineCc', label: 'Dung tích (cc)', type: 'number', defaultValue: 1497 },
      { name: 'batteryKwh', label: 'Dung lượng Pin (kWh)', type: 'number', defaultValue: 0 },
      { name: 'warrantyMonths', label: 'Tháng bảo hành', type: 'number', defaultValue: 36 },
      { name: 'warrantyKm', label: 'Giới hạn km BH', type: 'number', defaultValue: 100000 },
      { name: 'wholesalePrice', label: 'Giá bán sỉ (VND)', type: 'number', defaultValue: 500000000 },
      { name: 'msrpPrice', label: 'Giá niêm yết MSRP (VND)', type: 'number', defaultValue: 575000000 },
      { name: 'active', label: 'Đang hoạt động', type: 'boolean', defaultValue: true }
    ]
  },
  colors: {
    title: 'Danh mục Màu Sơn & Nội thất (Colors & Trims)',
    endpoint: '/api/v1/masters/colors',
    searchPlaceholder: 'Tìm mã màu, tên màu, loại sơn...',
    columns: [
      { key: 'colorCode', header: 'Mã Màu', render: (r) => <strong className="mono">{r.colorCode}</strong> },
      {
        key: 'colorNameVi',
        header: 'Tên Màu sắc',
        render: (r) => (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 14, height: 14, borderRadius: 4, background: r.colorHex, border: '1px solid #cbd5e1', display: 'inline-block' }} />
            {r.colorNameVi}
          </span>
        )
      },
      { key: 'colorHex', header: 'Mã Hex', render: (r) => <span className="mono">{r.colorHex}</span> },
      { key: 'paintType', header: 'Loại Sơn' },
      { key: 'interiorTrimCode', header: 'Mã Nội thất' },
      { key: 'surchargeVnd', header: 'Phụ thu (VND)', align: 'right', render: (r) => `${Number(r.surchargeVnd || 0).toLocaleString('vi-VN')} đ` },
      { key: 'active', header: 'Trạng thái', render: (r) => <StatusBadge value={r.active ? 'Active' : 'Inactive'} /> }
    ],
    fields: [
      { name: 'colorCode', label: 'Mã Màu', required: true, defaultValue: '' },
      { name: 'colorNameVi', label: 'Tên Màu (Tiếng Việt)', required: true, defaultValue: '' },
      { name: 'colorHex', label: 'Mã Hex', defaultValue: '#FFFFFF' },
      { name: 'paintType', label: 'Loại sơn', type: 'select', options: ['Solid', 'Metallic', 'Pearl', 'Matte'], defaultValue: 'Metallic' },
      { name: 'interiorTrimCode', label: 'Mã nội thất', defaultValue: 'BLK-LTH' },
      { name: 'surchargeVnd', label: 'Phụ thu màu đặc biệt (VND)', type: 'number', defaultValue: 0 },
      { name: 'active', label: 'Đang hoạt động', type: 'boolean', defaultValue: true }
    ]
  },
  storages: {
    title: 'Danh mục Kho bãi & Bãi xe (Storage Yards)',
    endpoint: '/api/v1/masters/storages',
    searchPlaceholder: 'Tìm mã kho, tên kho, khu vực, tỉnh...',
    columns: [
      { key: 'storageCode', header: 'Mã Kho', render: (r) => <strong className="mono">{r.storageCode}</strong> },
      { key: 'storageName', header: 'Tên Kho / Bãi xe' },
      { key: 'yardType', header: 'Loại bãi' },
      { key: 'region', header: 'Khu vực / Tỉnh', render: (r) => `${r.region} · ${r.provinceCode}` },
      { key: 'occupiedSlots', header: 'Đỗ / Sức chứa', align: 'right', render: (r) => `${r.occupiedSlots} / ${r.TotalSlots ?? r.totalSlots}` },
      { key: 'hasPdiBay', header: 'PDI Bay', render: (r) => r.hasPdiBay ? 'Có' : 'Không' },
      { key: 'hasEvCharger', header: 'Trụ sạc EV', render: (r) => r.hasEvCharger ? 'Có' : 'Không' },
      { key: 'managerName', header: 'Thủ kho / SĐT', render: (r) => `${r.managerName || '—'} · ${r.managerPhone || ''}` },
      { key: 'active', header: 'Trạng thái', render: (r) => <StatusBadge value={r.active ? 'Active' : 'Inactive'} /> }
    ],
    fields: [
      { name: 'storageCode', label: 'Mã Kho (Unique)', required: true, defaultValue: '' },
      { name: 'storageName', label: 'Tên Kho bãi', required: true, defaultValue: '' },
      { name: 'yardType', label: 'Loại kho', type: 'select', options: ['Port', 'Plant', 'RegionalHub', 'DealerYard'], defaultValue: 'RegionalHub' },
      { name: 'region', label: 'Miền', type: 'select', options: ['North', 'Central', 'South'], defaultValue: 'North' },
      { name: 'provinceCode', label: 'Mã Tỉnh/TP', defaultValue: 'HN' },
      { name: 'address', label: 'Địa chỉ', defaultValue: '' },
      { name: 'totalSlots', label: 'Tổng sức chứa (xe)', type: 'number', defaultValue: 200 },
      { name: 'occupiedSlots', label: 'Đang đỗ', type: 'number', defaultValue: 0 },
      { name: 'hasPdiBay', label: 'Có xưởng PDI', type: 'boolean', defaultValue: true },
      { name: 'hasEvCharger', label: 'Có trạm sạc EV', type: 'boolean', defaultValue: false },
      { name: 'managerName', label: 'Tên thủ kho', defaultValue: '' },
      { name: 'managerPhone', label: 'SĐT thủ kho', defaultValue: '' },
      { name: 'active', label: 'Đang hoạt động', type: 'boolean', defaultValue: true }
    ]
  },
  dealers: {
    title: 'Mạng lưới Đại lý & Hạn mức Công nợ (Dealers)',
    endpoint: '/api/v1/masters/dealers',
    searchPlaceholder: 'Tìm mã đại lý, tên đại lý, MST, tỉnh...',
    columns: [
      { key: 'dealerCode', header: 'Mã ĐL', render: (r) => <strong className="mono">{r.dealerCode}</strong> },
      { key: 'dealerName', header: 'Tên Đại lý' },
      { key: 'dealerTier', header: 'Hạng' },
      { key: 'taxCode', header: 'Mã số thuế', render: (r) => <span className="mono">{r.taxCode}</span> },
      { key: 'region', header: 'Khu vực / Kho mặc định', render: (r) => `${r.region} (${r.defaultStorageCode})` },
      { key: 'creditLimitVnd', header: 'Hạn mức TD', align: 'right', render: (r) => `${Number(r.creditLimitVnd || 0).toLocaleString('vi-VN')} đ` },
      { key: 'currentArVnd', header: 'Công nợ hiện tại', align: 'right', render: (r) => `${Number(r.currentArVnd || 0).toLocaleString('vi-VN')} đ` },
      { key: 'isDeliveryBlocked', header: 'Trạng thái Giao xe', render: (r) => <StatusBadge value={r.isDeliveryBlocked ? 'Đang khóa' : 'Active'} /> }
    ],
    fields: [
      { name: 'dealerCode', label: 'Mã Đại lý (Unique)', required: true, defaultValue: '' },
      { name: 'dealerName', label: 'Tên Đại lý', required: true, defaultValue: '' },
      { name: 'dealerTier', label: 'Hạng Đại lý', type: 'select', options: ['3S', '2S', '1S'], defaultValue: '3S' },
      { name: 'taxCode', label: 'Mã số thuế', defaultValue: '' },
      { name: 'region', label: 'Khu vực', type: 'select', options: ['North', 'Central', 'South'], defaultValue: 'North' },
      { name: 'provinceCode', label: 'Mã Tỉnh', defaultValue: 'HN' },
      { name: 'address', label: 'Địa chỉ', defaultValue: '' },
      { name: 'defaultStorageCode', label: 'Kho xuất mặc định', defaultValue: 'KHO-NB01' },
      { name: 'creditLimitVnd', label: 'Hạn mức tín dụng (VND)', type: 'number', defaultValue: 30000000000 },
      { name: 'currentArVnd', label: 'Công nợ hiện tại (VND)', type: 'number', defaultValue: 0 },
      { name: 'contactPerson', label: 'Người liên hệ', defaultValue: '' },
      { name: 'phone', label: 'Số điện thoại', defaultValue: '' },
      { name: 'email', label: 'Email', defaultValue: '' },
      { name: 'isDeliveryBlocked', label: 'Khóa xuất kho DO', type: 'boolean', defaultValue: false },
      { name: 'active', label: 'Đang hoạt động', type: 'boolean', defaultValue: true }
    ]
  },
  'warranty-policies': {
    title: 'Chính sách Bảo hành & Định mức FRT (Warranty Policies)',
    endpoint: '/api/v1/masters/warranty-policies',
    searchPlaceholder: 'Tìm mã chính sách, tên, dòng xe...',
    columns: [
      { key: 'policyCode', header: 'Mã CS', render: (r) => <strong className="mono">{r.policyCode}</strong> },
      { key: 'policyName', header: 'Tên Chính sách Bảo hành' },
      { key: 'modelCode', header: 'Áp dụng Dòng xe' },
      { key: 'componentGroup', header: 'Nhóm Cụm', render: (r) => <StatusBadge value={r.componentGroup} /> },
      { key: 'durationMonths', header: 'Thời hạn', render: (r) => `${r.durationMonths} tháng / ${Number(r.mileageLimitKm || 0).toLocaleString('vi-VN')} km` },
      { key: 'autoApproveLimitVnd', header: 'Ngưỡng duyệt nhanh', align: 'right', render: (r) => `${Number(r.autoApproveLimitVnd || 0).toLocaleString('vi-VN')} đ` },
      { key: 'requireRmaAboveVnd', header: 'Ngưỡng RMA', align: 'right', render: (r) => `${Number(r.requireRmaAboveVnd || 0).toLocaleString('vi-VN')} đ` },
      { key: 'hourlyRateVnd', header: 'Đơn giá công/giờ', align: 'right', render: (r) => `${Number(r.hourlyRateVnd || 0).toLocaleString('vi-VN')} đ` },
      { key: 'active', header: 'Trạng thái', render: (r) => <StatusBadge value={r.active ? 'Active' : 'Inactive'} /> }
    ],
    fields: [
      { name: 'policyCode', label: 'Mã Chính sách (Unique)', required: true, defaultValue: '' },
      { name: 'policyName', label: 'Tên Chính sách', required: true, defaultValue: '' },
      { name: 'modelCode', label: 'Dòng xe áp dụng', defaultValue: 'ALL' },
      { name: 'componentGroup', label: 'Nhóm cụm chi tiết', type: 'select', options: ['Basic', 'Powertrain', 'EvBattery', 'Paint', 'Consumable'], defaultValue: 'Basic' },
      { name: 'durationMonths', label: 'Số tháng bảo hành', type: 'number', defaultValue: 36 },
      { name: 'mileageLimitKm', label: 'Giới hạn km', type: 'number', defaultValue: 100000 },
      { name: 'autoApproveLimitVnd', label: 'Ngưỡng duyệt nhanh (VND)', type: 'number', defaultValue: 5000000 },
      { name: 'requireRmaAboveVnd', label: 'Bắt buộc RMA trên mức (VND)', type: 'number', defaultValue: 15000000 },
      { name: 'hourlyRateVnd', label: 'Đơn giá nhân công FRT/giờ (VND)', type: 'number', defaultValue: 450000 },
      { name: 'active', label: 'Đang hoạt động', type: 'boolean', defaultValue: true }
    ]
  },
  transporters: {
    title: 'Đơn vị Vận tải, Xe lồng & Tài xế (Transporters)',
    endpoint: '/api/v1/masters/transporters',
    searchPlaceholder: 'Tìm mã nhà xe, tên công ty, biển xe lồng...',
    columns: [
      { key: 'transporterCode', header: 'Mã NVT', render: (r) => <strong className="mono">{r.transporterCode}</strong> },
      { key: 'companyName', header: 'Đơn vị Vận tải' },
      { key: 'contractNo', header: 'Số Hợp đồng', render: (r) => <span className="mono">{r.contractNo}</span> },
      { key: 'truckPlateNo', header: 'Biển Xe lồng', render: (r) => <span className="mono">{r.truckPlateNo}</span> },
      { key: 'trailerCapacity', header: 'Sức chở', align: 'right', render: (r) => `${r.trailerCapacity} xe` },
      { key: 'driverName', header: 'Tài xế / SĐT', render: (r) => `${r.driverName} · ${r.driverPhone}` },
      { key: 'ratePerVehicleVnd', header: 'Cước / Xe (VND)', align: 'right', render: (r) => `${Number(r.ratePerVehicleVnd || 0).toLocaleString('vi-VN')} đ` },
      { key: 'active', header: 'Trạng thái', render: (r) => <StatusBadge value={r.active ? 'Active' : 'Inactive'} /> }
    ],
    fields: [
      { name: 'transporterCode', label: 'Mã Nhà xe (Unique)', required: true, defaultValue: '' },
      { name: 'companyName', label: 'Tên Công ty Vận tải', required: true, defaultValue: '' },
      { name: 'taxCode', label: 'Mã số thuế', defaultValue: '' },
      { name: 'contractNo', label: 'Số hợp đồng', defaultValue: 'HDVC-2026' },
      { name: 'truckPlateNo', label: 'Biển số xe lồng', defaultValue: '' },
      { name: 'trailerCapacity', label: 'Sức chở tối đa (xe)', type: 'number', defaultValue: 6 },
      { name: 'driverName', label: 'Tên lái xe', defaultValue: '' },
      { name: 'driverPhone', label: 'SĐT lái xe', defaultValue: '' },
      { name: 'slaOnTimeTargetPct', label: 'Mục tiêu OTD (%)', type: 'number', defaultValue: 95 },
      { name: 'ratePerVehicleVnd', label: 'Đơn giá cước/xe (VND)', type: 'number', defaultValue: 4500000 },
      { name: 'active', label: 'Đang hoạt động', type: 'boolean', defaultValue: true }
    ]
  },
  'pdi-templates': {
    title: 'Bộ Tiêu chí Kiểm tra PDI (PDI Checklist Templates)',
    endpoint: '/api/v1/masters/pdi-templates',
    searchPlaceholder: 'Tìm mã hạng mục, tên hạng mục, nhóm...',
    columns: [
      { key: 'templateCode', header: 'Mã Mẫu', render: (r) => <span className="mono">{r.templateCode}</span> },
      { key: 'itemCode', header: 'Mã Mục', render: (r) => <strong className="mono">{r.itemCode}</strong> },
      { key: 'groupName', header: 'Nhóm Kiểm tra' },
      { key: 'itemName', header: 'Nội dung Tiêu chí' },
      { key: 'fuelTypeScope', header: 'Động cơ', render: (r) => <StatusBadge value={r.fuelTypeScope} /> },
      { key: 'severity', header: 'Mức độ', render: (r) => <StatusBadge value={r.severity} /> },
      { key: 'expectedSpec', header: 'Tiêu chuẩn Đạt' },
      { key: 'sortOrder', header: 'Thứ tự', align: 'right' }
    ],
    fields: [
      { name: 'templateCode', label: 'Mã Mẫu PDI', required: true, defaultValue: 'PDI-STD-2026' },
      { name: 'itemCode', label: 'Mã Hạng mục (Unique)', required: true, defaultValue: '' },
      { name: 'groupName', label: 'Nhóm hạng mục', required: true, defaultValue: 'Ngoại thất' },
      { name: 'itemName', label: 'Tên hạng mục kiểm tra', required: true, defaultValue: '' },
      { name: 'fuelTypeScope', label: 'Phạm vi động cơ', type: 'select', options: ['ALL', 'ICE', 'BEV'], defaultValue: 'ALL' },
      { name: 'severity', label: 'Mức độ lỗi', type: 'select', options: ['Critical', 'Major', 'Minor'], defaultValue: 'Major' },
      { name: 'expectedSpec', label: 'Tiêu chuẩn đạt', defaultValue: 'Đạt 100%' },
      { name: 'sortOrder', label: 'Thứ tự sắp xếp', type: 'number', defaultValue: 10 },
      { name: 'active', label: 'Đang hoạt động', type: 'boolean', defaultValue: true }
    ]
  },
  routes: {
    title: 'Tuyến vận tải Xe lồng & Biểu cước (Transport Routes)',
    endpoint: '/api/v1/masters/routes',
    searchPlaceholder: 'Tìm mã tuyến, kho xuất, kho nhận...',
    columns: [
      { key: 'routeCode', header: 'Mã tuyến', render: (r) => <strong className="mono">{r.routeCode}</strong> },
      { key: 'routeName', header: 'Tên tuyến vận tải' },
      { key: 'fromStorageCode', header: 'Kho đi → Kho đến', render: (r) => `${r.fromStorageCode} → ${r.toStorageCode}` },
      { key: 'distanceKm', header: 'Cự ly', align: 'right', render: (r) => `${r.distanceKm} km` },
      { key: 'standardSlaHours', header: 'SLA chuẩn', align: 'right', render: (r) => `${r.standardSlaHours}h` },
      { key: 'ratePerVehicleVnd', header: 'Cước / Xe', align: 'right', render: (r) => `${Number(r.ratePerVehicleVnd || 0).toLocaleString('vi-VN')} đ` },
      { key: 'tollFeeVnd', header: 'Cầu đường', align: 'right', render: (r) => `${Number(r.tollFeeVnd || 0).toLocaleString('vi-VN')} đ` },
      { key: 'active', header: 'Trạng thái', render: (r) => <StatusBadge value={r.active ? 'Active' : 'Inactive'} /> }
    ],
    fields: [
      { name: 'routeCode', label: 'Mã tuyến (Unique)', required: true, defaultValue: '' },
      { name: 'routeName', label: 'Tên tuyến', required: true, defaultValue: '' },
      { name: 'fromStorageCode', label: 'Kho xuất phát', defaultValue: 'KHO-NB01' },
      { name: 'toStorageCode', label: 'Kho / Đại lý đích', defaultValue: 'DL-VN001' },
      { name: 'distanceKm', label: 'Quãng đường (km)', type: 'number', defaultValue: 120 },
      { name: 'standardSlaHours', label: 'SLA chuẩn (giờ)', type: 'number', defaultValue: 24 },
      { name: 'ratePerVehicleVnd', label: 'Cước / Xe (VND)', type: 'number', defaultValue: 3800000 },
      { name: 'fullTruckRateVnd', label: 'Cước nguyên chuyến (VND)', type: 'number', defaultValue: 19500000 },
      { name: 'tollFeeVnd', label: 'Phí cầu đường BOT (VND)', type: 'number', defaultValue: 350000 },
      { name: 'active', label: 'Đang hoạt động', type: 'boolean', defaultValue: true }
    ]
  },
  'frt-rates': {
    title: 'Bảng Giờ công Chuẩn Bảo hành (FRT Labor Rates)',
    endpoint: '/api/v1/masters/frt-rates',
    searchPlaceholder: 'Tìm OpCode, thao tác sửa chữa, nhóm cụm...',
    columns: [
      { key: 'opCode', header: 'Mã OpCode', render: (r) => <strong className="mono">{r.opCode}</strong> },
      { key: 'opName', header: 'Tên thao tác kỹ thuật FRT' },
      { key: 'componentGroup', header: 'Nhóm cụm', render: (r) => <StatusBadge value={r.componentGroup} /> },
      { key: 'standardHours', header: 'Giờ chuẩn', align: 'right', render: (r) => `${r.standardHours} h` },
      { key: 'hourlyRateTier1Vnd', header: 'Đơn giá Tier 1', align: 'right', render: (r) => `${Number(r.hourlyRateTier1Vnd || 0).toLocaleString('vi-VN')} đ` },
      { key: 'hourlyRateTier2Vnd', header: 'Đơn giá Tier 2', align: 'right', render: (r) => `${Number(r.hourlyRateTier2Vnd || 0).toLocaleString('vi-VN')} đ` },
      { key: 'active', header: 'Trạng thái', render: (r) => <StatusBadge value={r.active ? 'Active' : 'Inactive'} /> }
    ],
    fields: [
      { name: 'opCode', label: 'Mã thao tác OpCode (Unique)', required: true, defaultValue: '' },
      { name: 'opName', label: 'Mô tả thao tác', required: true, defaultValue: '' },
      { name: 'componentGroup', label: 'Nhóm cụm', type: 'select', options: ['Basic', 'Powertrain', 'EvBattery', 'Paint', 'Consumable'], defaultValue: 'Basic' },
      { name: 'standardHours', label: 'Số giờ chuẩn FRT', type: 'number', defaultValue: 1.0 },
      { name: 'hourlyRateTier1Vnd', label: 'Đơn giá Tier 1 (VND/h)', type: 'number', defaultValue: 450000 },
      { name: 'hourlyRateTier2Vnd', label: 'Đơn giá Tier 2 (VND/h)', type: 'number', defaultValue: 520000 },
      { name: 'active', label: 'Đang áp dụng', type: 'boolean', defaultValue: true }
    ]
  },
  'reg-centers': {
    title: 'Cơ quan CSGT, Trung tâm Đăng kiểm & Thuế eTax',
    endpoint: '/api/v1/masters/reg-centers',
    searchPlaceholder: 'Tìm mã đơn vị, tên cơ quan, tỉnh...',
    columns: [
      { key: 'centerCode', header: 'Mã đơn vị', render: (r) => <strong className="mono">{r.centerCode}</strong> },
      { key: 'centerName', header: 'Tên Cơ quan / Trung tâm' },
      { key: 'centerType', header: 'Loại', render: (r) => <StatusBadge value={r.centerType} /> },
      { key: 'provinceCode', header: 'Tỉnh/TP' },
      { key: 'address', header: 'Địa chỉ' },
      { key: 'phone', header: 'Điện thoại', render: (r) => <span className="mono">{r.phone}</span> },
      { key: 'active', header: 'Trạng thái', render: (r) => <StatusBadge value={r.active ? 'Active' : 'Inactive'} /> }
    ],
    fields: [
      { name: 'centerCode', label: 'Mã đơn vị (Unique)', required: true, defaultValue: '' },
      { name: 'centerName', label: 'Tên cơ quan / trung tâm', required: true, defaultValue: '' },
      { name: 'centerType', label: 'Loại cơ quan', type: 'select', options: ['CSGT', 'DangKiem', 'ThueETax'], defaultValue: 'DangKiem' },
      { name: 'provinceCode', label: 'Mã Tỉnh/TP', defaultValue: 'HN' },
      { name: 'address', label: 'Địa chỉ', defaultValue: '' },
      { name: 'phone', label: 'Số điện thoại', defaultValue: '' },
      { name: 'active', label: 'Đang hoạt động', type: 'boolean', defaultValue: true }
    ]
  },
  'fee-schedules': {
    title: 'Biểu Lệ phí Trước bạ, Biển số & Đăng kiểm 2026',
    endpoint: '/api/v1/masters/fee-schedules',
    searchPlaceholder: 'Tìm mã biểu phí, tỉnh, loại xe...',
    columns: [
      { key: 'scheduleCode', header: 'Mã biểu', render: (r) => <strong className="mono">{r.scheduleCode}</strong> },
      { key: 'provinceCode', header: 'Tỉnh/TP' },
      { key: 'vehicleType', header: 'Loại xe' },
      { key: 'fuelType', header: 'Nhiên liệu', render: (r) => <StatusBadge value={r.fuelType} /> },
      { key: 'registrationTaxPct', header: 'Trước bạ', align: 'right', render: (r) => `${r.registrationTaxPct}%` },
      { key: 'plateFeeVnd', header: 'Phí biển số', align: 'right', render: (r) => `${Number(r.plateFeeVnd || 0).toLocaleString('vi-VN')} đ` },
      { key: 'inspectionFeeVnd', header: 'Phí ĐK', align: 'right', render: (r) => `${Number(r.inspectionFeeVnd || 0).toLocaleString('vi-VN')} đ` },
      { key: 'roadFeeMonthlyVnd', header: 'Đường bộ/T', align: 'right', render: (r) => `${Number(r.roadFeeMonthlyVnd || 0).toLocaleString('vi-VN')} đ` },
      { key: 'active', header: 'Trạng thái', render: (r) => <StatusBadge value={r.active ? 'Active' : 'Inactive'} /> }
    ],
    fields: [
      { name: 'scheduleCode', label: 'Mã biểu phí (Unique)', required: true, defaultValue: '' },
      { name: 'provinceCode', label: 'Mã Tỉnh/TP', defaultValue: 'HN' },
      { name: 'vehicleType', label: 'Nhóm phương tiện', defaultValue: 'Sedan/SUV <=9C' },
      { name: 'fuelType', label: 'Nhiên liệu', type: 'select', options: ['ICE', 'HEV', 'BEV'], defaultValue: 'ICE' },
      { name: 'registrationTaxPct', label: 'Thuế trước bạ (%)', type: 'number', defaultValue: 12 },
      { name: 'plateFeeVnd', label: 'Lệ phí cấp biển số (VND)', type: 'number', defaultValue: 20000000 },
      { name: 'inspectionFeeVnd', label: 'Phí kiểm định + tem (VND)', type: 'number', defaultValue: 350000 },
      { name: 'roadFeeMonthlyVnd', label: 'Phí bảo trì ĐB/tháng (VND)', type: 'number', defaultValue: 130000 },
      { name: 'active', label: 'Đang áp dụng', type: 'boolean', defaultValue: true }
    ]
  },
  owners: {
    title: 'Danh mục Chủ xe & Biển Định danh 5 năm (TT79/2024)',
    endpoint: '/api/v1/masters/owners',
    searchPlaceholder: 'Tìm mã chủ xe, họ tên, CCCD/MST, SĐT...',
    columns: [
      { key: 'ownerCode', header: 'Mã chủ xe', render: (r) => <strong className="mono">{r.ownerCode}</strong> },
      { key: 'fullName', header: 'Họ và tên / Pháp nhân' },
      { key: 'ownerType', header: 'Phân loại' },
      { key: 'identityOrTaxNo', header: 'CCCD / MST', render: (r) => <span className="mono">{r.identityOrTaxNo}</span> },
      { key: 'phone', header: 'SĐT / Tỉnh', render: (r) => `${r.phone} · ${r.provinceCode}` },
      { key: 'plateRetentionCount', header: 'Biển lưu giữ 5 năm', align: 'right' },
      { key: 'active', header: 'Trạng thái', render: (r) => <StatusBadge value={r.active ? 'Active' : 'Inactive'} /> }
    ],
    fields: [
      { name: 'ownerCode', label: 'Mã chủ xe (Unique)', required: true, defaultValue: '' },
      { name: 'ownerType', label: 'Loại chủ sở hữu', type: 'select', options: ['Personal', 'Corporate', 'RentalFleet'], defaultValue: 'Personal' },
      { name: 'fullName', label: 'Họ tên / Tên công ty', required: true, defaultValue: '' },
      { name: 'identityOrTaxNo', label: 'Số CCCD / MST', defaultValue: '' },
      { name: 'phone', label: 'Số điện thoại', defaultValue: '' },
      { name: 'email', label: 'Email', defaultValue: '' },
      { name: 'provinceCode', label: 'Tỉnh/TP', defaultValue: 'HN' },
      { name: 'address', label: 'Địa chỉ thường trú/trụ sở', defaultValue: '' },
      { name: 'plateRetentionCount', label: 'Số biển định danh đang bảo lưu', type: 'number', defaultValue: 0 },
      { name: 'active', label: 'Đang hoạt động', type: 'boolean', defaultValue: true }
    ]
  },
  fleets: {
    title: 'Danh mục Nhóm Đội xe Doanh nghiệp (Fleet Groups)',
    endpoint: '/api/v1/masters/fleets',
    searchPlaceholder: 'Tìm mã đội xe, tên đội xe, quản lý...',
    columns: [
      { key: 'fleetCode', header: 'Mã đội xe', render: (r) => <strong className="mono">{r.fleetCode}</strong> },
      { key: 'fleetName', header: 'Tên Đội xe Doanh nghiệp' },
      { key: 'taxCode', header: 'MST', render: (r) => <span className="mono">{r.taxCode}</span> },
      { key: 'managerName', header: 'Quản lý đội / SĐT', render: (r) => `${r.managerName} · ${r.managerPhone}` },
      { key: 'region', header: 'Khu vực' },
      { key: 'vehicleQuota', header: 'Định biên xe', align: 'right', render: (r) => `${r.vehicleQuota} xe` },
      { key: 'active', header: 'Trạng thái', render: (r) => <StatusBadge value={r.active ? 'Active' : 'Inactive'} /> }
    ],
    fields: [
      { name: 'fleetCode', label: 'Mã đội xe (Unique)', required: true, defaultValue: '' },
      { name: 'fleetName', label: 'Tên đội xe', required: true, defaultValue: '' },
      { name: 'taxCode', label: 'Mã số thuế', defaultValue: '' },
      { name: 'managerName', label: 'Người phụ trách', defaultValue: '' },
      { name: 'managerPhone', label: 'Số điện thoại', defaultValue: '' },
      { name: 'region', label: 'Khu vực', type: 'select', options: ['North', 'Central', 'South'], defaultValue: 'North' },
      { name: 'vehicleQuota', label: 'Định biên số xe', type: 'number', defaultValue: 20 },
      { name: 'active', label: 'Đang hoạt động', type: 'boolean', defaultValue: true }
    ]
  },
  'maintenance-plans': {
    title: 'Định mức Bảo dưỡng Định kỳ (Maintenance Plans)',
    endpoint: '/api/v1/masters/maintenance-plans',
    searchPlaceholder: 'Tìm mã gói, dòng xe, mô tả bảo dưỡng...',
    columns: [
      { key: 'planCode', header: 'Mã gói BD', render: (r) => <strong className="mono">{r.planCode}</strong> },
      { key: 'modelCode', header: 'Dòng xe' },
      { key: 'fuelType', header: 'Nhiên liệu', render: (r) => <StatusBadge value={r.fuelType} /> },
      { key: 'intervalKm', header: 'Chu kỳ km / tháng', render: (r) => `${Number(r.intervalKm || 0).toLocaleString('vi-VN')} km / ${r.intervalMonths}T` },
      { key: 'servicePackageName', header: 'Nội dung gói bảo dưỡng' },
      { key: 'estimatedCostVnd', header: 'Dự toán chi phí', align: 'right', render: (r) => `${Number(r.estimatedCostVnd || 0).toLocaleString('vi-VN')} đ` },
      { key: 'active', header: 'Trạng thái', render: (r) => <StatusBadge value={r.active ? 'Active' : 'Inactive'} /> }
    ],
    fields: [
      { name: 'planCode', label: 'Mã gói BD (Unique)', required: true, defaultValue: '' },
      { name: 'modelCode', label: 'Dòng xe áp dụng', defaultValue: 'ALL' },
      { name: 'fuelType', label: 'Nhiên liệu', type: 'select', options: ['ICE', 'HEV', 'BEV'], defaultValue: 'ICE' },
      { name: 'intervalKm', label: 'Chu kỳ (km)', type: 'number', defaultValue: 5000 },
      { name: 'intervalMonths', label: 'Chu kỳ (tháng)', type: 'number', defaultValue: 6 },
      { name: 'servicePackageName', label: 'Tên gói dịch vụ bảo dưỡng', required: true, defaultValue: '' },
      { name: 'estimatedLaborHours', label: 'Giờ công dự kiến', type: 'number', defaultValue: 1.5 },
      { name: 'estimatedCostVnd', label: 'Dự toán chi phí (VND)', type: 'number', defaultValue: 1800000 },
      { name: 'active', label: 'Đang áp dụng', type: 'boolean', defaultValue: true }
    ]
  }
};

export function MasterDataPage({ kind }: { kind: MasterKind }) {
  const cfg = MASTER_CONFIGS[kind];
  const { notify } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [total, setTotal] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formState, setFormState] = useState<Record<string, any>>({});

  useEffect(() => {
    setSearch('');
    setPage(1);
  }, [kind]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize)
      });
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiFetch(`${cfg.endpoint}?${qs.toString()}`);
      setRows(res.items || []);
      setTotal(res.total ?? (res.items?.length || 0));
    } catch (e: any) {
      notify(false, e.message);
    } finally {
      setLoading(false);
    }
  }, [cfg.endpoint, page, pageSize, search, notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    const init: Record<string, any> = {};
    for (const f of cfg.fields) init[f.name] = f.defaultValue ?? '';
    setEditingId(null);
    setFormState(init);
    setModalOpen(true);
  };

  const openEdit = (row: any) => {
    const init: Record<string, any> = {};
    for (const f of cfg.fields) init[f.name] = row[f.name] ?? f.defaultValue ?? '';
    setEditingId(row.id);
    setFormState(init);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: Record<string, any> = {};
      for (const f of cfg.fields) {
        if (f.type === 'number') payload[f.name] = Number(formState[f.name] || 0);
        else if (f.type === 'boolean') payload[f.name] = Boolean(formState[f.name]);
        else payload[f.name] = formState[f.name];
      }
      if (editingId != null) {
        await apiFetch(`${cfg.endpoint}/${editingId}`, { method: 'PUT', body: payload });
        notify(true, 'Đã cập nhật bản ghi danh mục.');
      } else {
        await apiFetch(cfg.endpoint, { method: 'POST', body: payload });
        notify(true, 'Đã thêm mới bản ghi danh mục.');
      }
      setModalOpen(false);
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const handleDelete = async (row: any) => {
    if (!window.confirm('Xác nhận xóa bản ghi danh mục này?')) return;
    try {
      await apiFetch(`${cfg.endpoint}/${row.id}`, { method: 'DELETE' });
      notify(true, 'Đã xóa bản ghi.');
      void loadData();
    } catch (e: any) {
      notify(false, e.message);
    }
  };

  const columnsWithActions: ColumnDef<any>[] = [
    ...cfg.columns,
    {
      key: '_actions',
      header: 'Thao tác',
      render: (r) => (
        <div style={{ display: 'flex', gap: 5 }}>
          <button type="button" className="btn outline xs" onClick={() => openEdit(r)}>
            <Pencil size={12} /> Sửa
          </button>
          <button type="button" className="btn danger xs" onClick={() => void handleDelete(r)}>
            <Trash2 size={12} /> Xóa
          </button>
        </div>
      )
    }
  ];

  const searchQuery = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';

  return (
    <div>
      <DataTable
        title={cfg.title}
        rows={rows}
        columns={columnsWithActions}
        loading={loading}
        searchPlaceholder={cfg.searchPlaceholder}
        onCreate={openCreate}
        createLabel="+ Thêm danh mục"
        excelUrl={`${cfg.endpoint}/export.xlsx${searchQuery}`}
        pdfUrl={`${cfg.endpoint}/export.pdf${searchQuery}`}
        serverPagination={{
          page,
          pageSize,
          total,
          search,
          onSearchChange: (v) => {
            setSearch(v);
            setPage(1);
          },
          onPageChange: setPage,
          onPageSizeChange: (ps) => {
            setPageSize(ps);
            setPage(1);
          }
        }}
      />

      <Modal open={modalOpen} wide title={editingId ? `Cập nhật — ${cfg.title}` : `Thêm mới — ${cfg.title}`} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="mv-form-grid">
          {cfg.fields.map((f) => {
            if (f.type === 'boolean') {
              return (
                <div key={f.name} className="mv-field" style={{ justifyContent: 'center' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14 }}>
                    <input
                      type="checkbox"
                      checked={Boolean(formState[f.name])}
                      onChange={(e) => setFormState((p) => ({ ...p, [f.name]: e.target.checked }))}
                    />
                    {f.label}
                  </label>
                </div>
              );
            }
            if (f.type === 'select') {
              return (
                <div key={f.name} className="mv-field">
                  <label>{f.label}</label>
                  <select
                    className="mv-select"
                    value={formState[f.name] ?? ''}
                    onChange={(e) => setFormState((p) => ({ ...p, [f.name]: e.target.value }))}
                  >
                    {(f.options || []).map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
              );
            }
            return (
              <div key={f.name} className="mv-field">
                <label>{f.label}{f.required ? ' *' : ''}</label>
                <input
                  className="mv-input"
                  type={f.type === 'number' ? 'number' : 'text'}
                  step={f.type === 'number' ? 'any' : undefined}
                  required={f.required}
                  value={formState[f.name] ?? ''}
                  onChange={(e) => setFormState((p) => ({ ...p, [f.name]: e.target.value }))}
                />
              </div>
            );
          })}
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <button type="button" className="btn outline" onClick={() => setModalOpen(false)}>Hủy</button>
            <button type="submit" className="btn">Lưu danh mục</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

namespace MiniVehicle.Models;

/// <summary>Tổ chức (hãng/nhà phân phối). Mỗi org 1 ApiKey.</summary>
public sealed class Org
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = "";
    public string ApiKey { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

/// <summary>Vòng đời xe (tương thích ngược 0..3 + mở rộng chi tiết).</summary>
public enum VehicleStatus { InStock = 0, Allocated = 1, OnDelivery = 2, Delivered = 3 }

/// <summary>Hồ sơ xe theo VIN: master + trạng thái vòng đời 11 bước + đăng kiểm + chủ xe + bảo hành.</summary>
public sealed class Vehicle
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string Vin { get; set; } = "";           // số khung (duy nhất theo org)
    public string Model { get; set; } = "";
    public string? SpecCode { get; set; }           // mã phiên bản (STD/PRE/LUX...)
    public string? StorageCode { get; set; }        // mã kho bãi hiện tại
    public string? EngineNo { get; set; }           // số máy
    public string? Color { get; set; }
    public int? ModelYear { get; set; }
    public string FuelType { get; set; } = "ICE";   // ICE | HEV | BEV
    public string? ImageUrl { get; set; }           // ảnh xe: /api/v1/media/{id} hoặc URL/data:
    public string? VideoUrl { get; set; }           // video kiểm tra/giới thiệu xe
    public string? PdfUrl { get; set; }             // tài liệu PDF thông số/COC/hồ sơ
    public decimal? BatteryCapacityKwh { get; set; }
    public decimal? BatterySohPct { get; set; }
    public int CurrentOdoKm { get; set; }
    public decimal WholesalePrice { get; set; }
    public decimal MsrpPrice { get; set; }
    public string PdiStatus { get; set; } = "Pending"; // Pending | Passed | Failed
    public string? PdiNote { get; set; }
    public DateTime? PdiAt { get; set; }
    public VehicleStatus Status { get; set; } = VehicleStatus.InStock;
    // Chuỗi trạng thái sâu: FactoryOrder -> InTransitPort -> CustomsCleared -> YardIn -> PDI_Check -> AllocatedToDealer -> OnDelivery -> Delivered -> Registered -> InService -> Recalled -> Closed
    public string LifecycleStage { get; set; } = "YardIn";
    public string? DealerCode { get; set; }         // đại lý được phân bổ/giao
    public string? OwnerName { get; set; }
    public string? OwnerPhone { get; set; }
    public string? PlateNo { get; set; }            // biển số (sau đăng ký)
    public string? CustomClearanceNo { get; set; }
    public string? CocNo { get; set; }
    public string? RegistrationTaxRef { get; set; }
    public DateTime? PortArrivalDate { get; set; }
    public DateTime? InspectionExpiry { get; set; }
    public DateTime? InsuranceExpiry { get; set; }
    public DateTime? DeliveredAt { get; set; }
    public DateTime? WarrantyStart { get; set; }
    public DateTime? WarrantyEnd { get; set; }
    public int WarrantyMonths { get; set; } = 36;
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

/// <summary>Lệnh giao xe: 1 phiếu giao nhiều VIN cho 1 đại lý.</summary>
public sealed class DeliveryOrder
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string DoNo { get; set; } = "";
    public string DealerCode { get; set; } = "";
    public string OrderType { get; set; } = "Wholesale"; // Wholesale | Retail
    public string Status { get; set; } = "Open";         // Open | Approved | Delivered | Cancelled
    public bool CreditOverrideApproved { get; set; }
    public string? CreditOverrideReason { get; set; }
    public string? FreightPaidBy { get; set; } = "OEM";  // OEM | Dealer
    public decimal TotalValueVnd { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.Now;
    public DateTime? DeliveredAt { get; set; }
}

/// <summary>Dòng lệnh giao: 1 VIN trong 1 lệnh.</summary>
public sealed class DeliveryOrderLine
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public long DeliveryOrderId { get; set; }
    public string Vin { get; set; } = "";
}

/// <summary>Chiến dịch triệu hồi (recall) — theo model/VIN, mức độ nghiêm trọng & SLA Cục ĐK.</summary>
public sealed class RecallCampaign
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string Code { get; set; } = "";
    public string Title { get; set; } = "";
    public string? Model { get; set; }
    public string? Reason { get; set; }
    public string? Remedy { get; set; }
    public string Severity { get; set; } = "ServiceAction"; // SafetyStopSale | ServiceAction
    public string? VrNoticeNo { get; set; }
    public DateTime? DueDate { get; set; }
    public decimal StandardLaborHours { get; set; } = 1.0m;
    public string Status { get; set; } = "Open"; // Open → Closed
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

/// <summary>Xe bị ảnh hưởng bởi 1 chiến dịch triệu hồi + tiến độ thông báo & khắc phục.</summary>
public sealed class VehicleRecall
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public long CampaignId { get; set; }
    public string Vin { get; set; } = "";
    public string Status { get; set; } = "Open"; // Open → Notified → Done
    public string? AssignedDealerCode { get; set; }
    public DateTime? NotifiedAt { get; set; }
    public DateTime? DoneAt { get; set; }
    public string? DoneBy { get; set; }
    public string? RepairOrderNo { get; set; }
    public int? OdoKm { get; set; }
    public string? TechnicianName { get; set; }
    public string? Note { get; set; }
}

/// <summary>Yêu cầu bảo hành (GrtClaim): Draft → Submitted → Inspected → Approved/Rejected → Settled.</summary>
public sealed class WarrantyClaim
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string ClaimNo { get; set; } = "";
    public string Vin { get; set; } = "";
    public string DealerCode { get; set; } = "";
    public string Issue { get; set; } = "";
    public int OdoKm { get; set; }
    public string? OpCode { get; set; }
    public string? ComponentGroup { get; set; } // Basic | Powertrain | EvBattery | Paint | Consumable
    public decimal PartsCost { get; set; }
    public decimal LaborCost { get; set; }
    public string Status { get; set; } = "Submitted";  // Draft → Submitted → Inspected → Approved/Rejected → Settled
    public string? InspectorName { get; set; }
    public DateTime? InspectedAt { get; set; }
    public string? InspectionNote { get; set; }
    public string? DecisionNote { get; set; }
    public int ApprovalTier { get; set; } = 1;
    public bool RequiresRma { get; set; }
    public string RmaStatus { get; set; } = "None"; // None | PendingReturn | ReceivedAtOem
    public string? SettlementBatchNo { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.Now;
    public DateTime? DecidedAt { get; set; }
    public DateTime? SettledAt { get; set; }
}

/// <summary>Đề nghị giao tài liệu xe (CarDocReq/ĐNGT).</summary>
public sealed class DocRequest
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string Code { get; set; } = "";
    public string Vin { get; set; } = "";
    public string DealerCode { get; set; } = "";
    public string DocType { get; set; } = "Registration";  // Registration/Invoice/COC/Warranty
    public string Status { get; set; } = "Requested";       // Requested → Approved → Shipped → Received (hoặc Rejected)
    public string? Note { get; set; }
    public string? TrackingNo { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.Now;
    public DateTime? ApprovedAt { get; set; }
    public DateTime? ShippedAt { get; set; }
    public DateTime? ReceivedAt { get; set; }
}

/// <summary>Điều chuyển xe giữa đại lý/kho.</summary>
public sealed class StockTransfer
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string Code { get; set; } = "";
    public string Vin { get; set; } = "";
    public string? FromDealer { get; set; }
    public string ToDealer { get; set; } = "";
    public string Status { get; set; } = "Requested";   // Requested → InTransit → Received (hoặc Rejected)
    public string? Note { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.Now;
    public DateTime? ApprovedAt { get; set; }
    public DateTime? ReceivedAt { get; set; }
}

/// <summary>Biên bản giao nhận bàn giao xe.</summary>
public sealed class DeliveryMinutes
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string DlvMnNo { get; set; } = "";
    public string Vin { get; set; } = "";
    public string DealerCode { get; set; } = "";
    public string? DoNo { get; set; }
    public string? TransporterCode { get; set; }
    public string? DriverName { get; set; }
    public string? DriverPhone { get; set; }
    public string? TruckPlateNo { get; set; }
    public string? FromStorage { get; set; }
    public string? ToStorage { get; set; }
    public int OdoKm { get; set; }
    public string? ExteriorCondition { get; set; }
    public string? InteriorCondition { get; set; }
    public bool HasSpareWheel { get; set; } = true;
    public bool HasToolKit { get; set; } = true;
    public int KeyCount { get; set; } = 2;
    public bool HasGuarantyBooklet { get; set; } = true;
    public bool HasUserManual { get; set; } = true;
    public bool HasOriginalCertificate { get; set; } = true;
    public string? DeliveredBy { get; set; }
    public string? ReceivedBy { get; set; }
    public string Status { get; set; } = "Draft";         // Draft → Inspected → Confirmed (hoặc Rejected)
    public string? Remark { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.Now;
    public DateTime? HandoverDate { get; set; }
    public DateTime? ConfirmedAt { get; set; }
}

/// <summary>Lệnh thu hồi / nhập trả xe về kho OEM.</summary>
public sealed class CarRetrieve
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string RetrieveNo { get; set; } = "";
    public string DealerCode { get; set; } = "";
    public string? ToStorage { get; set; }
    public string? Reason { get; set; }
    public string Status { get; set; } = "Requested";   // Requested → Approved → InTransit → Received (hoặc Rejected / Cancelled)
    public DateTime CreatedAt { get; set; } = DateTime.Now;
    public DateTime? ApprovedAt { get; set; }
    public DateTime? ReceivedAt { get; set; }
}

public sealed class CarRetrieveLine
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public long CarRetrieveId { get; set; }
    public string RetrieveNo { get; set; } = "";
    public string Vin { get; set; } = "";
    public string? StorageCode { get; set; }
    public string? Remark { get; set; }
}

/// <summary>Yêu cầu / Kế hoạch vận chuyển xe lồng.</summary>
public sealed class TransportRequest
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string TransportReqNo { get; set; } = "";
    public string DealerCode { get; set; } = "";
    public string? TransporterCode { get; set; }
    public string? TransportContractNo { get; set; }
    public string? TruckPlateNo { get; set; }
    public string? DriverName { get; set; }
    public string? DriverPhone { get; set; }
    public string? FromStorage { get; set; }
    public string? ToStorage { get; set; }
    public DateTime? EstimatedDeparture { get; set; }
    public DateTime? EstimatedArrival { get; set; }
    public string Status { get; set; } = "Pending";       // Pending → Approved → InTransit → Completed (hoặc Rejected / Cancelled)
    public string? RouteCode { get; set; }
    public decimal FreightFeeVnd { get; set; }
    public decimal TollFeeVnd { get; set; }
    public string FreightSettlementStatus { get; set; } = "Unsettled"; // Unsettled | Settled
    public DateTime? FreightSettledAt { get; set; }
    public string? Remark { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.Now;
    public DateTime? ApprovedAt { get; set; }
    public DateTime? DispatchedAt { get; set; }
    public DateTime? CompletedAt { get; set; }
}

public sealed class TransportRequestLine
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public long TransportRequestId { get; set; }
    public string TransportReqNo { get; set; } = "";
    public string Vin { get; set; } = "";
    public string? DeliveryOrderNo { get; set; }
    public string? StorageCode { get; set; }
    public string Status { get; set; } = "Pending";
    public string? Remark { get; set; }
}

/// <summary>Mốc lịch sử vòng đời xe (audit timeline).</summary>
public sealed class VehicleEvent
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string Vin { get; set; } = "";
    public string Kind { get; set; } = "";
    public string? Note { get; set; }
    public string? ActorEmail { get; set; }
    public int? OdoKm { get; set; }
    public string? SourceDocNo { get; set; }
    public DateTime At { get; set; } = DateTime.Now;
}

// ===== MASTER DATA & DEEP FLOW ENTITIES =====

public sealed class VehicleModelMaster
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string ModelCode { get; set; } = "";
    public string ModelName { get; set; } = "";
    public string SpecCode { get; set; } = "";
    public string SpecName { get; set; } = "";
    public string Segment { get; set; } = "SUV";        // Sedan | SUV | MPV | EV | Hatchback
    public string FuelType { get; set; } = "ICE";       // ICE | HEV | BEV
    public int EngineCc { get; set; }
    public decimal BatteryKwh { get; set; }
    public int WarrantyMonths { get; set; } = 36;
    public int WarrantyKm { get; set; } = 100_000;
    public int EvBatteryWarrantyMonths { get; set; } = 96;
    public int InspectionCycleMonths { get; set; } = 36;
    public decimal WholesalePrice { get; set; }
    public decimal MsrpPrice { get; set; }
    public bool Active { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

public sealed class ColorMaster
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string ColorCode { get; set; } = "";
    public string ColorNameVi { get; set; } = "";
    public string ColorHex { get; set; } = "#FFFFFF";
    public string PaintType { get; set; } = "Metallic"; // Solid | Metallic | Pearl | Matte
    public string InteriorTrimCode { get; set; } = "BLK-LTH";
    public decimal SurchargeVnd { get; set; }
    public bool Active { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

public sealed class StorageYard
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string StorageCode { get; set; } = "";
    public string StorageName { get; set; } = "";
    public string YardType { get; set; } = "RegionalHub"; // Port | Plant | RegionalHub | DealerYard
    public string Region { get; set; } = "North";         // North | Central | South
    public string ProvinceCode { get; set; } = "HN";
    public string Address { get; set; } = "";
    public int TotalSlots { get; set; } = 200;
    public int OccupiedSlots { get; set; }
    public bool HasPdiBay { get; set; } = true;
    public bool HasEvCharger { get; set; }
    public string? ManagerName { get; set; }
    public string? ManagerPhone { get; set; }
    public bool Active { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

public sealed class DealerMaster
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string DealerCode { get; set; } = "";
    public string DealerName { get; set; } = "";
    public string DealerTier { get; set; } = "3S";      // 3S | 2S | 1S
    public string TaxCode { get; set; } = "";
    public string Region { get; set; } = "North";
    public string ProvinceCode { get; set; } = "HN";
    public string Address { get; set; } = "";
    public string DefaultStorageCode { get; set; } = "KHO-NB01";
    public decimal CreditLimitVnd { get; set; } = 30_000_000_000m;
    public decimal CurrentArVnd { get; set; }
    public bool IsDeliveryBlocked { get; set; }
    public string? ContactPerson { get; set; }
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public bool Active { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

public sealed class WarrantyPolicyMaster
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string PolicyCode { get; set; } = "";
    public string PolicyName { get; set; } = "";
    public string ModelCode { get; set; } = "ALL";
    public string ComponentGroup { get; set; } = "Basic"; // Basic | Powertrain | EvBattery | Paint | Consumable
    public int DurationMonths { get; set; } = 36;
    public int MileageLimitKm { get; set; } = 100_000;
    public decimal AutoApproveLimitVnd { get; set; } = 5_000_000m;
    public decimal RequireRmaAboveVnd { get; set; } = 15_000_000m;
    public decimal HourlyRateVnd { get; set; } = 450_000m;
    public bool Active { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

public sealed class TransporterMaster
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string TransporterCode { get; set; } = "";
    public string CompanyName { get; set; } = "";
    public string TaxCode { get; set; } = "";
    public string ContractNo { get; set; } = "";
    public string TruckPlateNo { get; set; } = "";
    public int TrailerCapacity { get; set; } = 6;
    public string DriverName { get; set; } = "";
    public string DriverPhone { get; set; } = "";
    public decimal SlaOnTimeTargetPct { get; set; } = 95m;
    public decimal RatePerVehicleVnd { get; set; } = 4_500_000m;
    public bool Active { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

public sealed class PdiChecklistTemplate
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string TemplateCode { get; set; } = "";
    public string FuelTypeScope { get; set; } = "ALL";    // ALL | ICE | BEV
    public string GroupName { get; set; } = "Ngoại thất";
    public string ItemCode { get; set; } = "";
    public string ItemName { get; set; } = "";
    public string Severity { get; set; } = "Major";       // Critical | Major | Minor
    public string ExpectedSpec { get; set; } = "Đạt";
    public int SortOrder { get; set; } = 1;
    public bool Active { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

public sealed class PdiInspectionRecord
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string RecordNo { get; set; } = "";
    public string Vin { get; set; } = "";
    public string TemplateCode { get; set; } = "PDI-STD-2026";
    public string InspectorName { get; set; } = "";
    public int OdoKm { get; set; }
    public decimal? BatterySohPct { get; set; }
    public string ItemsJson { get; set; } = "[]";
    public int PassedCount { get; set; }
    public int FailedCount { get; set; }
    public string OverallResult { get; set; } = "Passed"; // Passed | Failed
    public bool ReworkRequired { get; set; }
    public string ReworkStatus { get; set; } = "None";    // None | Open | Completed
    public string? ReworkNote { get; set; }
    public DateTime InspectedAt { get; set; } = DateTime.Now;
    public DateTime? ReworkCompletedAt { get; set; }
}

public sealed class FleetTelemetryLog
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string Vin { get; set; } = "";
    public string? DriverName { get; set; }
    public string? RouteName { get; set; }
    public int OdoKm { get; set; }
    public decimal FuelOrKwh { get; set; }
    public decimal? BatterySohPct { get; set; }
    public decimal CostVnd { get; set; }
    public string LogType { get; set; } = "OdoFuel";      // OdoFuel | Maintenance | Inspection | Registration
    public int? ServiceDueKm { get; set; }
    public DateTime? NextInspectionDate { get; set; }
    public string? PlateNo { get; set; }
    public string AlertStatus { get; set; } = "Normal";   // Normal | DueSoon | Overdue
    public string? Note { get; set; }
    public DateTime LoggedAt { get; set; } = DateTime.Now;
}

// ===== WAVE 2-3 MASTER DATA & ENTERPRISE WORKFLOW ENTITIES =====

/// <summary>Tuyến vận tải xe lồng chuẩn & đơn giá cước / SLA.</summary>
public sealed class TransportRouteMaster
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string RouteCode { get; set; } = "";
    public string RouteName { get; set; } = "";
    public string FromStorageCode { get; set; } = "KHO-NB01";
    public string ToStorageCode { get; set; } = "DL-VN001";
    public int DistanceKm { get; set; } = 120;
    public int StandardSlaHours { get; set; } = 24;
    public decimal RatePerVehicleVnd { get; set; } = 3_800_000m;
    public decimal FullTruckRateVnd { get; set; } = 20_000_000m;
    public decimal TollFeeVnd { get; set; } = 450_000m;
    public bool Active { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

/// <summary>Bảng giờ công tiêu chuẩn bảo hành FRT theo mã thao tác.</summary>
public sealed class FrtLaborRateMaster
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string OpCode { get; set; } = "";
    public string OpName { get; set; } = "";
    public string ComponentGroup { get; set; } = "Basic";
    public decimal StandardHours { get; set; } = 1.0m;
    public decimal HourlyRateTier1Vnd { get; set; } = 450_000m;
    public decimal HourlyRateTier2Vnd { get; set; } = 520_000m;
    public bool Active { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

/// <summary>Cơ quan Đăng ký CSGT, Trung tâm Đăng kiểm & Chi cục Thuế eTax.</summary>
public sealed class RegistrationCenterMaster
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string CenterCode { get; set; } = "";
    public string CenterName { get; set; } = "";
    public string CenterType { get; set; } = "DangKiem"; // CSGT | DangKiem | ThueETax
    public string ProvinceCode { get; set; } = "HN";
    public string Address { get; set; } = "";
    public string Phone { get; set; } = "";
    public bool Active { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

/// <summary>Biểu lệ phí Trước bạ, Biển số & Kiểm định VN 2026.</summary>
public sealed class RegFeeSchedule
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string ScheduleCode { get; set; } = "";
    public string ProvinceCode { get; set; } = "HN";
    public string VehicleType { get; set; } = "Sedan/SUV <=9C";
    public string FuelType { get; set; } = "ICE"; // ICE | BEV | HEV
    public decimal RegistrationTaxPct { get; set; } = 12m;
    public decimal PlateFeeVnd { get; set; } = 20_000_000m;
    public decimal InspectionFeeVnd { get; set; } = 350_000m;
    public decimal RoadFeeMonthlyVnd { get; set; } = 130_000m;
    public bool Active { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

/// <summary>Chủ xe cá nhân / doanh nghiệp & số biển định danh TT79.</summary>
public sealed class VehicleOwnerMaster
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string OwnerCode { get; set; } = "";
    public string OwnerType { get; set; } = "Personal"; // Personal | Corporate | RentalFleet
    public string FullName { get; set; } = "";
    public string IdentityOrTaxNo { get; set; } = "";
    public string Phone { get; set; } = "";
    public string Email { get; set; } = "";
    public string ProvinceCode { get; set; } = "HN";
    public string Address { get; set; } = "";
    public int PlateRetentionCount { get; set; }
    public bool Active { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

/// <summary>Nhóm đội xe doanh nghiệp / Vận tải hành khách.</summary>
public sealed class FleetGroupMaster
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string FleetCode { get; set; } = "";
    public string FleetName { get; set; } = "";
    public string TaxCode { get; set; } = "";
    public string ManagerName { get; set; } = "";
    public string ManagerPhone { get; set; } = "";
    public string Region { get; set; } = "North";
    public int VehicleQuota { get; set; } = 20;
    public bool Active { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

/// <summary>Định mức Bảo dưỡng định kỳ theo dòng xe & nhiên liệu.</summary>
public sealed class MaintenancePlanMaster
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string PlanCode { get; set; } = "";
    public string ModelCode { get; set; } = "ALL";
    public string FuelType { get; set; } = "ICE";
    public int IntervalKm { get; set; } = 5000;
    public int IntervalMonths { get; set; } = 6;
    public string ServicePackageName { get; set; } = "";
    public decimal EstimatedLaborHours { get; set; } = 1.5m;
    public decimal EstimatedCostVnd { get; set; } = 1_800_000m;
    public bool Active { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}

/// <summary>Phiếu giữ chỗ / đặt cọc phân bổ VIN có thời hạn TTL.</summary>
public sealed class VehicleReservation
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string ReservationNo { get; set; } = "";
    public string Vin { get; set; } = "";
    public string DealerCode { get; set; } = "";
    public string CustomerName { get; set; } = "";
    public string? CustomerPhone { get; set; }
    public decimal DepositVnd { get; set; }
    public DateTime ReservedAt { get; set; } = DateTime.Now;
    public DateTime ExpiresAt { get; set; } = DateTime.Now.AddDays(3);
    public string Status { get; set; } = "Active"; // Active | Converted | Released | Expired
    public string? Note { get; set; }
}

/// <summary>Hồ sơ Khiếu nại Hư hỏng Vận tải Xe lồng & Định mức Bồi thường.</summary>
public sealed class TransitDamageClaim
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string ClaimNo { get; set; } = "";
    public string DlvMnNo { get; set; } = "";
    public string? TransportReqNo { get; set; }
    public string Vin { get; set; } = "";
    public string DealerCode { get; set; } = "";
    public string? TransporterCode { get; set; }
    public string DamageType { get; set; } = "MinorScratch"; // MinorScratch | GlassDent | MissingAccessory | MajorReturn
    public string Description { get; set; } = "";
    public decimal RepairEstimateVnd { get; set; }
    public decimal CarrierLiabilityVnd { get; set; }
    public string Status { get; set; } = "Pending"; // Pending | Approved | Settled | Rejected
    public string? ResolvedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.Now;
    public DateTime? SettledAt { get; set; }
}

/// <summary>Bảng kê Quyết toán Bảo hành theo kỳ & xuất hóa đơn TT78.</summary>
public sealed class WarrantySettlementBatch
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string BatchNo { get; set; } = "";
    public string DealerCode { get; set; } = "";
    public string PeriodMonth { get; set; } = "";
    public int ClaimCount { get; set; }
    public decimal TotalPartsVnd { get; set; }
    public decimal TotalLaborVnd { get; set; }
    public decimal TotalApprovedVnd { get; set; }
    public string? CreditMemoNo { get; set; }
    public string? TaxInvoiceNo { get; set; }
    public string Status { get; set; } = "Open"; // Open | Approved | Settled
    public DateTime CreatedAt { get; set; } = DateTime.Now;
    public DateTime? SettledAt { get; set; }
}

/// <summary>Lịch sử Chủ sở hữu & Biển số Định danh 5 năm (TT79/2024).</summary>
public sealed class VehicleOwnerHistory
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string Vin { get; set; } = "";
    public string OwnerName { get; set; } = "";
    public string? OwnerPhone { get; set; }
    public string? IdentityOrTaxNo { get; set; }
    public string OwnerType { get; set; } = "Personal";
    public string? PlateNo { get; set; }
    public string PlateStatus { get; set; } = "Active"; // Active | RevokedHeld5Years | AuctionTransferred
    public bool IsAuctionPlate { get; set; }
    public DateTime AcquiredAt { get; set; } = DateTime.Now;
    public DateTime? TransferredAt { get; set; }
    public string? Note { get; set; }
}

/// <summary>Phân công Tài xế & Vận hành Đội xe.</summary>
public sealed class FleetAssignment
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string AssignmentNo { get; set; } = "";
    public string FleetCode { get; set; } = "";
    public string Vin { get; set; } = "";
    public string DriverName { get; set; } = "";
    public string? DriverPhone { get; set; }
    public string? RouteName { get; set; }
    public int StartOdoKm { get; set; }
    public int CurrentOdoKm { get; set; }
    public DateTime AssignedAt { get; set; } = DateTime.Now;
    public DateTime? ReturnedAt { get; set; }
    public string Status { get; set; } = "Active"; // Active | Completed
    public string? Note { get; set; }
}

/// <summary>Lịch Bảo dưỡng Định kỳ Đội xe theo km / tháng.</summary>
public sealed class MaintenanceSchedule
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string ScheduleNo { get; set; } = "";
    public string Vin { get; set; } = "";
    public string PlanCode { get; set; } = "";
    public string ServicePackageName { get; set; } = "";
    public int TargetOdoKm { get; set; }
    public DateTime TargetDate { get; set; } = DateTime.Now.AddMonths(3);
    public int? ActualOdoKm { get; set; }
    public DateTime? CompletedAt { get; set; }
    public decimal EstimatedCostVnd { get; set; }
    public decimal? ActualCostVnd { get; set; }
    public string Status { get; set; } = "Scheduled"; // Scheduled | DueSoon | Overdue | Completed
    public string? Note { get; set; }
}

/// <summary>Hóa đơn điện tử TT78 2.1.0 & hàng đợi gửi Hilo CQT.</summary>
public sealed class TaxInvoiceIntent
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string InvoiceNo { get; set; } = "";
    public string RefType { get; set; } = "DeliveryOrder"; // DeliveryOrder | WarrantySettlement
    public string RefNo { get; set; } = "";
    public string DealerCode { get; set; } = "";
    public string BuyerName { get; set; } = "";
    public string BuyerTaxCode { get; set; } = "";
    public string BuyerAddress { get; set; } = "";
    public decimal NetAmountVnd { get; set; }
    public int VatRatePct { get; set; } = 10;
    public decimal VatAmountVnd { get; set; }
    public decimal TotalAmountVnd { get; set; }
    public string AmountInWordsVi { get; set; } = "";
    public string XmlPayload { get; set; } = "";
    public string HiloStatus { get; set; } = "Draft"; // Draft | Signed | SentHilo | AcceptedCqt
    public string? CqtCode { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.Now;
    public DateTime? SubmittedAt { get; set; }
}

/// <summary>Bộ đếm số chứng từ nguyên tử theo năm tài chính.</summary>
public sealed class DocumentSequence
{
    public long Id { get; set; }
    public Guid OrgId { get; set; }
    public string DocPrefix { get; set; } = "";
    public int YearMonth { get; set; }
    public long LastNumber { get; set; }
}

/// <summary>Ảnh lưu bền vững trong DB (base64) — phục vụ qua GET /api/v1/media/{id}.</summary>
public sealed class MediaAsset
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public Guid OrgId { get; set; }
    public string OwnerType { get; set; } = "";
    public string OwnerId { get; set; } = "";
    public string ContentType { get; set; } = "image/webp";
    public string Base64Data { get; set; } = "";
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

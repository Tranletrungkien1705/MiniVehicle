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
    public string Status { get; set; } = "Open";         // Open → Delivered / Cancelled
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

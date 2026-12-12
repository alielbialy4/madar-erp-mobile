import type { NavigatorScreenParams } from '@react-navigation/native';
import type { ReportId } from '@/reports/types';

export type AuthStackParamList = {
  Login: undefined;
};

export type MainTabParamList = {
  DashboardTab: undefined;
  POSTab: NavigatorScreenParams<POSStackParamList> | undefined;
  ProductsTab: NavigatorScreenParams<ProductsStackParamList> | undefined;
  SalesTab: NavigatorScreenParams<SalesStackParamList> | undefined;
  MoreTab: NavigatorScreenParams<MoreStackParamList> | undefined;
};

export type POSStackParamList = {
  POSHome: undefined;
  DiningTableOrder: { tableId: string; tableName?: string } | undefined;
  WaiterPos: undefined;
};

export type ProductsStackParamList = {
  ProductsHome: { category_id?: number; scope?: 'raw_materials' } | undefined;
  ProductDetail: { id: number; name?: string; mode?: 'product' | 'raw_material' };
  ProductForm: { id?: number; mode?: 'product' | 'raw_material' };
  ProductFormRecipe: undefined;
  ProductFormModifiers: undefined;
  ProductInsights: { id?: number; productId?: number; name?: string };
  Categories: undefined;
  CategoryDetail: { id: number; name?: string };
  CategoryForm: { id?: number };
  CategoriesReorder: undefined;
  ProductsReorder: undefined;
  BarcodePrintInfo: { productId?: number } | undefined;
};

export type SalesStackParamList = {
  SalesHome: undefined;
  SaleDetail: { id: number; invoice?: string };
  PartialRefund: { saleId: number };
  Refunds: { sale_id?: number } | undefined;
};

export type InventoryListPresetKey =
  | 'balances'
  | 'warehouses'
  | 'movements'
  | 'expiry'
  | 'reorderRules'
  | 'requisitions'
  | 'stockCounts';

export type MoreStackParamList = {
  MoreHome: undefined;
  Customers: undefined;
  CustomerDetail: { id: number; name?: string; embedded?: boolean };
  Refunds: { sale_id?: number } | undefined;
  SaleDetail: { id: number; invoice?: string; embedded?: boolean; branchId?: string };
  PartialRefund: { saleId: number };
  SalesByProduct: undefined;
  Layaway: undefined;
  Dining: undefined;
  DiningTableOrder: { tableId: string; tableName?: string };
  WaiterPos: undefined;
  DiningHallForm: { id?: string; name?: string };
  Kitchen: undefined;
  KitchenOrder: { id: number };
  KitchenTicketPreview: { id: number };
  KitchenStationsList: undefined;
  KitchenStationForm: { id?: string; name?: string };
  KitchenPrintJobs: undefined;
  Inventory: undefined;
  InventoryProducts: undefined;
  Warehouses: undefined;
  WarehouseDetail: { id: string; name?: string };
  WarehouseForm: { id?: string };
  ProductionOrders: undefined;
  ProductionOrderDetail: { id: string };
  ProductionOrderCreate: undefined;
  InventoryList: {
    preset: InventoryListPresetKey;
    warehouse_id?: string;
    warehouse_name?: string;
    product_id?: string;
    reference_type?: string;
    reference_id?: string;
  };
  StockBalanceDetail: { product_id: number; warehouse_id?: string; product_name?: string };
  InventoryMovementDetail: { movement: Record<string, unknown> };
  StockAdjustmentsList: undefined;
  StockAdjustmentDetail: { id: string };
  StockAdjustment: undefined;
  StockTransfersList: undefined;
  StockTransferDetail: { id: string };
  StockTransfer: undefined;
  StockCountsList: undefined;
  StockCountDetail: { id: string };
  StockCountCreate: undefined;
  ReorderRulesList: undefined;
  ReorderRuleForm: { id?: number };
  RequisitionsList: undefined;
  RequisitionDetail: { id: string };
  RequisitionCreate: { id?: string } | undefined;
  Purchases: undefined;
  PurchaseDetail: { id: number; embedded?: boolean };
  CreatePurchase: undefined;
  EditPurchase: { id: number };
  PurchaseReturnsList: undefined;
  PurchaseReturnDetail: { id: number };
  CreatePurchaseReturn: { purchaseId: number };
  Suppliers: undefined;
  SupplierDetail: { id: number | string; name?: string };
  SupplierReport: { id: number | string; name?: string };
  SupplierStatement: { id: number | string; name?: string };
  SupplierPayment: { supplierId: number; name?: string; purchaseId?: number };
  SupplierPayments: undefined;
  Vaults: undefined;
  VaultTransactions: undefined;
  VaultTransactionDetail: { id: string };
   ShiftManagement: undefined;
   RegisterManagerDashboard: { shiftId?: string; branchId?: string } | undefined;
   RegisterReconciliation: undefined;
   RegisterSessionDetail: { id: string; branchId?: string };
  Expenses: undefined;
  ExpenseCreate: undefined;
  ExpenseDetail: { id: number; embedded?: boolean };
  ExpenseCategories: undefined;
  RecurringExpenses: undefined;
  Budgets: undefined;
  BudgetForm: { id?: string };
  Coupons: undefined;
  CouponForm: { id?: string };
  Delivery: undefined;
  DeliveryDetail: { id: string };
  DriversList: undefined;
  DriverForm: { id?: string; name?: string };
  DeliveryZonesList: undefined;
  DeliveryZoneForm: { id?: string };
  DriverSettlements: undefined;
  DeliveryFinanceDashboard: undefined;
  DeliveryFinanceLiabilities: undefined;
  DeliveryFinanceSettlements: undefined;
  DeliveryFinanceAlerts: undefined;
  DeliveryFinanceDriverDetail: { driverId: string; name?: string };
  Promotions: undefined;
  PromotionForm: { id?: string };
  GiftCards: undefined;
  GiftCardDetail: { id: string };
  Users: { initialTab?: 'employees' | 'users' } | undefined;
  AttendanceToday: undefined;
  AttendanceRecords: undefined;
  PayrollAdjustments: undefined;
  PayrollRuns: undefined;
  PayrollRunDetail: { id: string };
  PaymentsLedger: undefined;
  FinancialAccounts: { initialTab?: string } | undefined;
  FinancialAccountDetail: { id: string; name?: string; embedded?: boolean };
  UserForm: { id?: number; mode?: 'employee' | 'user' } | undefined;
  Roles: undefined;
  BranchesList: undefined;
  BranchDetail: { id: string };
  BranchRegisters: { id: string; name?: string };
  BranchMultiRegisterUpgrade: { id: string; name?: string };
  MultiRegisterCutover: { id: string; name?: string };
  BranchForm: { id?: string };
  OrderingIncoming: undefined;
  OrderingSettings: undefined;
  Commissions: { initialTab?: 'my' | 'team' } | undefined;
  BranchSettings: { id: string };
  BranchPosSettings: { id: string };
  BranchPrintHub: { id: string };
  BranchPrintSettings: { id: string };
  BranchKitchenPrinters: { branchId: string };
  BranchKitchenRouting: { branchId: string };
  TenantSettings: undefined;
  ActivityLogs: undefined;
  ActivityLogDetail: { id: number };
  ClientDiagnostics: undefined;
  BackupInfo: undefined;
  ImportExport: undefined;
  SalesChannels: undefined;
  Intelligence: undefined;
  IntelligenceTargets: undefined;
  BarcodePrintInfo: { productId?: number } | undefined;
  ProductInsights: { id?: number; productId?: number; name?: string };
  Reports: undefined;
  ReportsOverview: { initialFilters?: Record<string, string | number | boolean | undefined> } | undefined;
  FinancialAccountsReport:
    | { initialTab?: string; initialFilters?: Record<string, string | number | boolean | undefined> }
    | undefined;
  ReportViewer: { reportId: ReportId; initialFilters?: Record<string, string | number | boolean | undefined> };
  RawMaterialsReport:
    | { initialTab?: string; initialFilters?: Record<string, string | number | boolean | undefined> }
    | undefined;
  RecipeReports:
    | { initialTab?: string; initialFilters?: Record<string, string | number | boolean | undefined> }
    | undefined;
  LegacyReports:
    | { initialTab?: string; initialFilters?: Record<string, string | number | boolean | undefined> }
    | undefined;
  Notifications: undefined;
  Settings: undefined;
  Profile: undefined;
  SyncStatus: undefined;
  PrinterProfiles: { branchId?: string } | undefined;
  PrinterProfileForm: { id?: string; branchId?: string; presetRole?: import('@/types/printing').PrinterRole };
  PrinterDiagnostics: { branchId?: string } | undefined;
  PrintQueue: undefined;
  KitchenRouting: { branchId?: string } | undefined;
  KitchenRoutingForm: { branchId?: string; id?: string } | undefined;
  MadarSignatureDesignLab: undefined;
  ParityModule: {
    title: string;
    webRoute: string;
    endpoint?: string;
    method?: 'get';
    status: 'Complete' | 'Partial' | 'Disabled with reason' | 'Missing API';
    note?: string;
    searchParam?: 'search' | 'q';
    params?: Record<string, unknown>;
  };
};

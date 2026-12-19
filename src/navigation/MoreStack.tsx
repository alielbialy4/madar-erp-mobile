/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';
import { rtlStackScreenOptions } from './rtlScreenOptions';
import { GuardedParityModuleScreen, guardMoreScreen } from './moreStackGuards';

// PERF-004 / PERF-006: All 140+ MoreStack screens load lazily via getComponent +
// Metro inlineRequires, and guardMoreScreen caches wrapped components by route name
// so navigator re-renders never trigger screen unmounts.
const Stack = createNativeStackNavigator<MoreStackParamList>();

export function MoreStack() {
  return (
    <Stack.Navigator screenOptions={rtlStackScreenOptions}>
      <Stack.Screen name="MoreHome" getComponent={() => require('@/screens/settings/MoreScreen').MoreScreen} />
      <Stack.Screen name="Customers" getComponent={() => require('@/screens/customers/CustomersScreen').CustomersScreen} />
      <Stack.Screen name="CustomerDetail" getComponent={() => require('@/screens/customers/CustomerDetailScreen').CustomerDetailScreen} />
      <Stack.Screen name="Refunds" getComponent={() => require('@/screens/refunds/RefundsScreen').RefundsScreen} />
      <Stack.Screen name="SalesByProduct" getComponent={() => require('@/screens/sales/SalesByProductScreen').SalesByProductScreen} />
      <Stack.Screen name="Layaway" getComponent={() => require('@/screens/sales/LayawayScreen').LayawayScreen} />
      <Stack.Screen name="Dining" getComponent={() => guardMoreScreen('Dining', require('@/screens/dining/DiningScreen').DiningScreen)} />
      <Stack.Screen name="DiningTableOrder" getComponent={() => guardMoreScreen('DiningTableOrder', require('@/screens/dining/TableOrderScreen').TableOrderScreen)} />
      <Stack.Screen name="WaiterPos" getComponent={() => guardMoreScreen('WaiterPos', require('@/screens/dining/WaiterPosScreen').WaiterPosScreen)} />
      <Stack.Screen name="DiningHallForm" getComponent={() => guardMoreScreen('DiningHallForm', require('@/screens/dining/DiningHallFormScreen').DiningHallFormScreen)} />
      <Stack.Screen name="DiningTableForm" getComponent={() => guardMoreScreen('DiningTableForm', require('@/screens/dining/DiningTableFormScreen').DiningTableFormScreen)} />
      <Stack.Screen name="Kitchen" getComponent={() => guardMoreScreen('Kitchen', require('@/screens/kitchen/KitchenScreen').KitchenScreen)} />
      <Stack.Screen name="KitchenOrder" getComponent={() => guardMoreScreen('KitchenOrder', require('@/screens/kitchen/KitchenOrderScreen').KitchenOrderScreen)} />
      <Stack.Screen name="KitchenTicketPreview" getComponent={() => guardMoreScreen('KitchenTicketPreview', require('@/screens/kitchen/KitchenTicketPreviewScreen').KitchenTicketPreviewScreen)} />
      <Stack.Screen name="KitchenStationsList" getComponent={() => guardMoreScreen('KitchenStationsList', require('@/screens/kitchen/KitchenStationsListScreen').KitchenStationsListScreen)} />
      <Stack.Screen name="KitchenStationForm" getComponent={() => guardMoreScreen('KitchenStationForm', require('@/screens/kitchen/KitchenStationFormScreen').KitchenStationFormScreen)} />
      <Stack.Screen name="KitchenPrintJobs" getComponent={() => guardMoreScreen('KitchenPrintJobs', require('@/screens/kitchen/KitchenPrintJobsScreen').KitchenPrintJobsScreen)} />
      <Stack.Screen name="Inventory" getComponent={() => require('@/screens/inventory/InventoryScreen').InventoryScreen} />
      <Stack.Screen name="InventoryProducts" getComponent={() => require('@/screens/inventory/InventoryProductsScreen').InventoryProductsScreen} />
      <Stack.Screen name="InventoryList" getComponent={() => require('@/screens/inventory/InventoryListScreen').InventoryListScreen} />
      <Stack.Screen name="StockBalanceDetail" getComponent={() => require('@/screens/inventory/StockBalanceDetailScreen').StockBalanceDetailScreen} />
      <Stack.Screen name="InventoryMovementDetail" getComponent={() => require('@/screens/inventory/InventoryMovementDetailScreen').InventoryMovementDetailScreen} />
      <Stack.Screen name="StockAdjustmentsList" getComponent={() => require('@/screens/inventory/StockAdjustmentsListScreen').StockAdjustmentsListScreen} />
      <Stack.Screen name="StockAdjustmentDetail" getComponent={() => require('@/screens/inventory/StockAdjustmentDetailScreen').StockAdjustmentDetailScreen} />
      <Stack.Screen name="StockAdjustment" getComponent={() => require('@/screens/inventory/StockAdjustmentScreen').StockAdjustmentScreen} />
      <Stack.Screen name="StockTransfersList" getComponent={() => require('@/screens/inventory/StockTransfersListScreen').StockTransfersListScreen} />
      <Stack.Screen name="StockTransferDetail" getComponent={() => require('@/screens/inventory/StockTransferDetailScreen').StockTransferDetailScreen} />
      <Stack.Screen name="StockTransfer" getComponent={() => require('@/screens/inventory/StockTransferScreen').StockTransferScreen} />
      <Stack.Screen name="StockCountsList" getComponent={() => require('@/screens/inventory/StockCountsListScreen').StockCountsListScreen} />
      <Stack.Screen name="StockCountCreate" getComponent={() => require('@/screens/inventory/StockCountCreateScreen').StockCountCreateScreen} />
      <Stack.Screen name="StockCountDetail" getComponent={() => require('@/screens/inventory/StockCountDetailScreen').StockCountDetailScreen} />
      <Stack.Screen name="ReorderRulesList" getComponent={() => require('@/screens/inventory/ReorderRulesListScreen').ReorderRulesListScreen} />
      <Stack.Screen name="ReorderRuleForm" getComponent={() => require('@/screens/inventory/ReorderRuleFormScreen').ReorderRuleFormScreen} />
      <Stack.Screen name="RequisitionsList" getComponent={() => require('@/screens/inventory/RequisitionsListScreen').RequisitionsListScreen} />
      <Stack.Screen name="RequisitionCreate" getComponent={() => require('@/screens/inventory/RequisitionCreateScreen').RequisitionCreateScreen} />
      <Stack.Screen name="RequisitionDetail" getComponent={() => require('@/screens/inventory/RequisitionDetailScreen').RequisitionDetailScreen} />
      <Stack.Screen name="ProductionOrders" getComponent={() => require('@/screens/inventory/ProductionOrdersScreen').ProductionOrdersScreen} />
      <Stack.Screen name="OrderingIncoming" getComponent={() => require('@/screens/dining/OrderingIncomingScreen').OrderingIncomingScreen} />
      <Stack.Screen name="OrderingSettings" getComponent={() => require('@/screens/dining/OrderingSettingsScreen').OrderingSettingsScreen} />
      <Stack.Screen name="Warehouses" getComponent={() => require('@/screens/inventory/WarehousesScreen').WarehousesScreen} />
      <Stack.Screen name="WarehouseDetail" getComponent={() => require('@/screens/inventory/WarehouseDetailScreen').WarehouseDetailScreen} />
      <Stack.Screen name="WarehouseForm" getComponent={() => require('@/screens/inventory/WarehouseFormScreen').WarehouseFormScreen} />
      <Stack.Screen name="Purchases" getComponent={() => require('@/screens/purchases/PurchasesScreen').PurchasesScreen} />
      <Stack.Screen name="PurchaseDetail" getComponent={() => require('@/screens/purchases/PurchaseDetailScreen').PurchaseDetailScreen} />
      <Stack.Screen name="EditPurchase" getComponent={() => require('@/screens/purchases/EditPurchaseScreen').EditPurchaseScreen} />
      <Stack.Screen name="CreatePurchase" getComponent={() => require('@/screens/purchases/CreatePurchaseScreen').CreatePurchaseScreen} />
      <Stack.Screen name="PurchaseReturnsList" getComponent={() => require('@/screens/purchases/PurchaseReturnsListScreen').PurchaseReturnsListScreen} />
      <Stack.Screen name="PurchaseReturnDetail" getComponent={() => require('@/screens/purchases/PurchaseReturnDetailScreen').PurchaseReturnDetailScreen} />
      <Stack.Screen name="CreatePurchaseReturn" getComponent={() => require('@/screens/purchases/CreatePurchaseReturnScreen').CreatePurchaseReturnScreen} />
      <Stack.Screen name="Suppliers" getComponent={() => require('@/screens/suppliers/SuppliersScreen').SuppliersScreen} />
      <Stack.Screen name="SupplierDetail" getComponent={() => require('@/screens/suppliers/SupplierDetailScreen').SupplierDetailScreen} />
      <Stack.Screen name="SupplierReport" getComponent={() => require('@/screens/suppliers/SupplierReportScreen').SupplierReportScreen} />
      <Stack.Screen name="SupplierStatement" getComponent={() => require('@/screens/suppliers/SupplierStatementScreen').SupplierStatementScreen} />
      <Stack.Screen name="SupplierPayments" getComponent={() => require('@/screens/suppliers/SupplierPaymentsScreen').SupplierPaymentsScreen} />
      <Stack.Screen name="Vaults" getComponent={() => require('@/screens/vaults/VaultsScreen').VaultsScreen} />
      <Stack.Screen name="VaultTransactions" getComponent={() => require('@/screens/vaults/VaultTransactionsScreen').VaultTransactionsScreen} />
      <Stack.Screen name="VaultTransactionDetail" getComponent={() => require('@/screens/vaults/VaultTransactionDetailScreen').VaultTransactionDetailScreen} />
      <Stack.Screen name="ShiftManagement" getComponent={() => require('@/screens/vaults/ShiftScreen').ShiftScreen} />
      <Stack.Screen name="RegisterManagerDashboard" getComponent={() => require('@/screens/shifts/RegisterManagerDashboardScreen').RegisterManagerDashboardScreen} />
      <Stack.Screen name="RegisterReconciliation" getComponent={() => require('@/screens/shifts/RegisterReconciliationScreen').RegisterReconciliationScreen} />
      <Stack.Screen name="RegisterSessionDetail" getComponent={() => require('@/screens/shifts/RegisterSessionDetailScreen').RegisterSessionDetailScreen} />
      <Stack.Screen name="Intelligence" getComponent={() => require('@/screens/intelligence/IntelligenceScreen').IntelligenceScreen} />
      <Stack.Screen name="IntelligenceTargets" getComponent={() => require('@/screens/intelligence/IntelligenceTargetsScreen').IntelligenceTargetsScreen} />
      <Stack.Screen name="SalesChannels" getComponent={() => require('@/screens/settings/SalesChannelsScreen').SalesChannelsScreen} />
      <Stack.Screen name="ClientDiagnostics" getComponent={() => require('@/screens/settings/ClientDiagnosticsScreen').ClientDiagnosticsScreen} />
      <Stack.Screen name="ClientDiagnosticDetail" getComponent={() => require('@/screens/settings/ClientDiagnosticDetailScreen').ClientDiagnosticDetailScreen} />
      <Stack.Screen name="ImportExport" getComponent={() => require('@/screens/settings/ImportExportScreen').ImportExportScreen} />
      <Stack.Screen name="AdminCommissions" getComponent={() => require('@/screens/employees/AdminCommissionsScreen').AdminCommissionsScreen} />
      <Stack.Screen name="StaffCommissions" getComponent={() => require('@/screens/employees/StaffCommissionsScreen').StaffCommissionsScreen} />
      <Stack.Screen name="Expenses" getComponent={() => require('@/screens/expenses/ExpensesScreen').ExpensesScreen} />
      <Stack.Screen name="ExpenseCreate" getComponent={() => require('@/screens/expenses/ExpenseCreateScreen').ExpenseCreateScreen} />
      <Stack.Screen name="ExpenseDetail" getComponent={() => require('@/screens/expenses/ExpenseDetailScreen').ExpenseDetailScreen} />
      <Stack.Screen name="ExpenseCategories" getComponent={() => require('@/screens/expenses/ExpenseCategoriesScreen').ExpenseCategoriesScreen} />
      <Stack.Screen name="RecurringExpenses" getComponent={() => require('@/screens/expenses/RecurringExpensesScreen').RecurringExpensesScreen} />
      <Stack.Screen name="Budgets" getComponent={() => require('@/screens/settings/BudgetsScreen').BudgetsScreen} />
      <Stack.Screen name="BudgetForm" getComponent={() => require('@/screens/settings/BudgetFormScreen').BudgetFormScreen} />
      <Stack.Screen name="Coupons" getComponent={() => require('@/screens/coupons/CouponsScreen').CouponsScreen} />
      <Stack.Screen name="CouponForm" getComponent={() => require('@/screens/coupons/CouponFormScreen').CouponFormScreen} />
      <Stack.Screen name="Delivery" getComponent={() => require('@/screens/delivery/DeliveryScreen').DeliveryScreen} />
      <Stack.Screen name="DeliveryDetail" getComponent={() => require('@/screens/delivery/DeliveryDetailScreen').DeliveryDetailScreen} />
      <Stack.Screen name="DriversList" getComponent={() => require('@/screens/delivery/DriversListScreen').DriversListScreen} />
      <Stack.Screen name="DriverForm" getComponent={() => require('@/screens/delivery/DriverFormScreen').DriverFormScreen} />
      <Stack.Screen name="DeliveryZonesList" getComponent={() => require('@/screens/delivery/DeliveryZonesListScreen').DeliveryZonesListScreen} />
      <Stack.Screen name="DeliveryZoneForm" getComponent={() => require('@/screens/delivery/DeliveryZoneFormScreen').DeliveryZoneFormScreen} />
      <Stack.Screen name="DriverSettlements" getComponent={() => require('@/screens/delivery/DriverSettlementsScreen').DriverSettlementsScreen} />
      <Stack.Screen name="DeliveryFinanceDashboard" getComponent={() => require('@/screens/delivery/DeliveryFinanceDashboardScreen').DeliveryFinanceDashboardScreen} />
      <Stack.Screen name="DeliveryFinanceLiabilities" getComponent={() => require('@/screens/delivery/DeliveryFinanceLiabilitiesScreen').DeliveryFinanceLiabilitiesScreen} />
      <Stack.Screen name="DeliveryFinanceSettlements" getComponent={() => require('@/screens/delivery/DeliveryFinanceSettlementsScreen').DeliveryFinanceSettlementsScreen} />
      <Stack.Screen name="DeliveryFinanceAlerts" getComponent={() => require('@/screens/delivery/DeliveryFinanceAlertsScreen').DeliveryFinanceAlertsScreen} />
      <Stack.Screen name="DeliveryFinanceDriverDetail" getComponent={() => require('@/screens/delivery/DeliveryFinanceDriverDetailScreen').DeliveryFinanceDriverDetailScreen} />
      <Stack.Screen name="Promotions" getComponent={() => require('@/screens/settings/PromotionsScreen').PromotionsScreen} />
      <Stack.Screen name="PromotionForm" getComponent={() => require('@/screens/settings/PromotionFormScreen').PromotionFormScreen} />
      <Stack.Screen name="GiftCards" getComponent={() => require('@/screens/settings/GiftCardsScreen').GiftCardsScreen} />
      <Stack.Screen name="GiftCardDetail" getComponent={() => require('@/screens/settings/GiftCardDetailScreen').GiftCardDetailScreen} />
      <Stack.Screen name="Users" getComponent={() => require('@/screens/settings/UsersScreen').UsersScreen} />
      <Stack.Screen name="UserForm" getComponent={() => require('@/screens/settings/UserFormScreen').UserFormScreen} />
      <Stack.Screen name="Roles" getComponent={() => require('@/screens/settings/RolesScreen').RolesScreen} />
      <Stack.Screen name="Employees" getComponent={() => require('@/screens/employees/EmployeesScreen').EmployeesScreen} />
      <Stack.Screen name="EmployeeForm" getComponent={() => require('@/screens/employees/EmployeeFormScreen').EmployeeFormScreen} />
      <Stack.Screen name="AttendanceToday" getComponent={() => require('@/screens/employees/AttendanceTodayScreen').AttendanceTodayScreen} />
      <Stack.Screen name="AttendanceRecords" getComponent={() => require('@/screens/employees/AttendanceRecordsScreen').AttendanceRecordsScreen} />
      <Stack.Screen name="PayrollAdjustments" getComponent={() => require('@/screens/employees/PayrollAdjustmentsScreen').PayrollAdjustmentsScreen} />
      <Stack.Screen name="PayrollRuns" getComponent={() => require('@/screens/employees/PayrollRunsScreen').PayrollRunsScreen} />
      <Stack.Screen name="PayrollRunDetail" getComponent={() => require('@/screens/employees/PayrollRunDetailScreen').PayrollRunDetailScreen} />
      <Stack.Screen name="PaymentsLedger" getComponent={() => require('@/screens/settings/PaymentsLedgerScreen').PaymentsLedgerScreen} />
      <Stack.Screen name="FinancialAccounts" getComponent={() => require('@/screens/settings/FinancialAccountsScreen').FinancialAccountsScreen} />
      <Stack.Screen name="FinancialAccountDetail" getComponent={() => require('@/screens/settings/FinancialAccountDetailScreen').FinancialAccountDetailScreen} />
      <Stack.Screen name="BranchesList" getComponent={() => guardMoreScreen('BranchesList', require('@/screens/settings/BranchesListScreen').BranchesListScreen)} />
      <Stack.Screen name="BranchDetail" getComponent={() => guardMoreScreen('BranchDetail', require('@/screens/settings/BranchDetailScreen').BranchDetailScreen)} />
      <Stack.Screen name="BranchForm" getComponent={() => guardMoreScreen('BranchForm', require('@/screens/settings/branches/BranchFormScreen').BranchFormScreen)} />
      <Stack.Screen name="BranchSettings" getComponent={() => guardMoreScreen('BranchSettings', require('@/screens/settings/branches/BranchSettingsScreen').BranchSettingsScreen)} />
      <Stack.Screen name="BranchPosSettings" getComponent={() => guardMoreScreen('BranchPosSettings', require('@/screens/settings/branches/BranchPosSettingsScreen').BranchPosSettingsScreen)} />
      <Stack.Screen name="BranchRegisters" getComponent={() => guardMoreScreen('BranchRegisters', require('@/screens/settings/branches/BranchRegistersScreen').BranchRegistersScreen)} />
      <Stack.Screen
        name="BranchMultiRegisterUpgrade"
        getComponent={() => guardMoreScreen('BranchMultiRegisterUpgrade', require('@/screens/settings/branches/BranchMultiRegisterUpgradeScreen').BranchMultiRegisterUpgradeScreen)}
      />
      <Stack.Screen
        name="BranchMultiRegisterCutover"
        getComponent={() => guardMoreScreen('BranchMultiRegisterCutover', require('@/screens/settings/branches/BranchMultiRegisterCutoverScreen').BranchMultiRegisterCutoverScreen)}
      />
      <Stack.Screen name="BranchPrintHub" getComponent={() => guardMoreScreen('BranchPrintHub', require('@/screens/settings/branches/BranchPrintHubScreen').BranchPrintHubScreen)} />
      <Stack.Screen name="BranchPrintSettings" getComponent={() => guardMoreScreen('BranchPrintSettings', require('@/screens/settings/branches/BranchPrintSettingsScreen').BranchPrintSettingsScreen)} />
      <Stack.Screen name="BranchKitchenPrinters" getComponent={() => guardMoreScreen('BranchKitchenPrinters', require('@/screens/settings/branches/BranchKitchenPrintersScreen').BranchKitchenPrintersScreen)} />
      <Stack.Screen name="BranchKitchenRouting" getComponent={() => guardMoreScreen('BranchKitchenRouting', require('@/screens/settings/branches/BranchKitchenRoutingScreen').BranchKitchenRoutingScreen)} />
      <Stack.Screen name="TenantSettings" getComponent={() => guardMoreScreen('TenantSettings', require('@/screens/settings/TenantSettingsScreen').TenantSettingsScreen)} />
      <Stack.Screen name="LegalSupport" getComponent={() => require('@/screens/settings/LegalSupportScreen').LegalSupportScreen} />
      <Stack.Screen name="ActivityLogs" getComponent={() => require('@/screens/settings/ActivityLogsScreen').ActivityLogsScreen} />
      <Stack.Screen name="ActivityLogDetail" getComponent={() => require('@/screens/settings/ActivityLogDetailScreen').ActivityLogDetailScreen} />
      <Stack.Screen name="BackupInfo" getComponent={() => guardMoreScreen('BackupInfo', require('@/screens/settings/BackupInfoScreen').BackupInfoScreen)} />
      <Stack.Screen name="BarcodePrintInfo" getComponent={() => guardMoreScreen('BarcodePrintInfo', require('@/screens/products/BarcodePrintInfoScreen').BarcodePrintInfoScreen)} />
      <Stack.Screen name="Reports" getComponent={() => require('@/screens/reports/ReportsScreen').ReportsScreen} />
      <Stack.Screen name="ReportViewer" getComponent={() => require('@/screens/reports/ReportViewerScreen').ReportViewerScreen} />
      <Stack.Screen name="RawMaterialsReport" getComponent={() => require('@/screens/reports/tabbed/RawMaterialsReportScreen').RawMaterialsReportScreen} />
      <Stack.Screen name="RecipeReports" getComponent={() => require('@/screens/reports/RecipeReportsScreen').RecipeReportsScreen} />
      <Stack.Screen name="LegacyReports" getComponent={() => require('@/screens/reports/LegacyReportsScreen').LegacyReportsScreen} />
      <Stack.Screen name="Notifications" getComponent={() => require('@/screens/notifications/NotificationsScreen').NotificationsScreen} />
      <Stack.Screen name="Settings" getComponent={() => require('@/screens/settings/SettingsScreen').SettingsScreen} />
      <Stack.Screen name="Profile" getComponent={() => require('@/screens/settings/ProfileScreen').ProfileScreen} />
      <Stack.Screen name="SyncStatus" getComponent={() => require('@/screens/settings/SyncStatusScreen').SyncStatusScreen} />
      <Stack.Screen name="PrinterProfiles" getComponent={() => require('@/screens/settings/PrinterProfilesScreen').PrinterProfilesScreen} />
      <Stack.Screen name="PrinterProfileForm" getComponent={() => require('@/screens/settings/PrinterProfileFormScreen').PrinterProfileFormScreen} />
      <Stack.Screen name="PrinterDiagnostics" getComponent={() => require('@/screens/settings/PrinterDiagnosticsScreen').PrinterDiagnosticsScreen} />
      <Stack.Screen name="PrintQueue" getComponent={() => require('@/screens/settings/PrintQueueScreen').PrintQueueScreen} />
      <Stack.Screen name="KitchenRouting" getComponent={() => guardMoreScreen('KitchenRouting', require('@/screens/settings/KitchenRoutingScreen').KitchenRoutingScreen)} />
      <Stack.Screen name="KitchenRoutingForm" getComponent={() => guardMoreScreen('KitchenRoutingForm', require('@/screens/settings/KitchenRoutingFormScreen').KitchenRoutingFormScreen)} />
      <Stack.Screen name="ParityModule" component={GuardedParityModuleScreen} />
    </Stack.Navigator>
  );
}

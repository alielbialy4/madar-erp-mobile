import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from 'react-i18next';
import { AppBottomSheet, AppScreen, ReportScreenLayout } from '@/components/layout';
import {
  AppBadge,
  AppButton,
  AppChip,
  AppDateRangePicker,
  AppIconButton,
  AppInput,
  AppSectionHeader,
  AppText,
} from '@/components/ui';
import { SwitchRow } from '@/components/forms/FormSection';
import { AppBanner, AppEmptyState, AppErrorState, AppLoadingState, useToast } from '@/components/feedback';
import { MetricBlock } from '@/components/madar';
import { reportsAPI, type ReportQueryParams } from '@/api/reports';
import { defaultReportFilters } from '@/hooks/useReport';
import { usePermissions } from '@/hooks/usePermissions';
import { useColors } from '@/hooks/useColors';
import { useBranchStore } from '@/store/branchStore';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { numberText } from '@/utils/format';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import type { AppColors } from '@/constants/colors';
import { ReportBranchFilter } from './ReportBranchFilter';

export type FinancialReportTabKey =
  | 'overview'
  | 'balances'
  | 'sales'
  | 'sales_methods'
  | 'sales_accounts'
  | 'refunds'
  | 'expenses'
  | 'activity'
  | 'discrepancies'
  | 'payroll'
  | 'suppliers'
  | 'purchases'
  | 'movements'
  | 'transfers'
  | 'capital'
  | 'cash_flow'
  | 'profit_loss'
  | 'card_clearing'
  | 'liabilities'
  | 'shifts';

type TabGroup = {
  id: string;
  labelKey: string;
  tabs: FinancialReportTabKey[];
};

const REPORT_LOADERS: Record<FinancialReportTabKey, (params?: ReportQueryParams) => Promise<unknown>> = {
  overview: reportsAPI.financialOverview,
  balances: reportsAPI.financialAccountBalances,
  sales: reportsAPI.financialSales,
  sales_methods: reportsAPI.financialSalesByPaymentMethod,
  sales_accounts: reportsAPI.financialSalesByAccount,
  refunds: reportsAPI.financialRefundsByAccount,
  expenses: reportsAPI.financialExpensesByAccount,
  activity: reportsAPI.financialAccountActivity,
  discrepancies: reportsAPI.financialReconciliationDiscrepancies,
  payroll: reportsAPI.financialPayrollByAccount,
  suppliers: reportsAPI.financialSupplierPaymentsByAccount,
  purchases: reportsAPI.financialPurchases,
  movements: reportsAPI.financialDepositsWithdrawals,
  transfers: reportsAPI.financialTransfers,
  capital: reportsAPI.financialCapitalOwner,
  cash_flow: reportsAPI.financialCashFlow,
  profit_loss: reportsAPI.financialProfitAndLoss,
  card_clearing: reportsAPI.financialCardClearing,
  liabilities: reportsAPI.financialLiabilities,
  shifts: reportsAPI.financialShiftSettlements,
};

const TAB_GROUPS: TabGroup[] = [
  { id: 'overview', labelKey: 'financialReports.groups.overview', tabs: ['overview'] },
  {
    id: 'sales_collections',
    labelKey: 'financialReports.groups.salesCollections',
    tabs: ['sales', 'sales_methods', 'sales_accounts'],
  },
  { id: 'refunds', labelKey: 'financialReports.groups.refunds', tabs: ['refunds'] },
  {
    id: 'expenses_payments',
    labelKey: 'financialReports.groups.expensesPayments',
    tabs: ['expenses', 'payroll', 'suppliers', 'purchases'],
  },
  {
    id: 'accounts_balances',
    labelKey: 'financialReports.groups.accountsBalances',
    tabs: ['balances', 'activity', 'liabilities', 'card_clearing'],
  },
  {
    id: 'movements_transfers',
    labelKey: 'financialReports.groups.movementsTransfers',
    tabs: ['movements', 'transfers', 'cash_flow'],
  },
  { id: 'shifts', labelKey: 'financialReports.groups.shifts', tabs: ['shifts'] },
  { id: 'capital_loans', labelKey: 'financialReports.groups.capitalLoans', tabs: ['capital'] },
  {
    id: 'reconciliation',
    labelKey: 'financialReports.groups.reconciliation',
    tabs: ['discrepancies', 'profit_loss'],
  },
];

const ALL_TABS = new Set<FinancialReportTabKey>(Object.keys(REPORT_LOADERS) as FinancialReportTabKey[]);

const LEGACY_SLUG_TO_TAB: Record<string, FinancialReportTabKey> = {
  'account-balances': 'balances',
  'collections-by-method': 'sales_methods',
  'sales-by-payment-method': 'sales_methods',
  'collections-by-account': 'sales_accounts',
  'sales-by-account': 'sales_accounts',
  'refunds-by-account': 'refunds',
  'expenses-by-account': 'expenses',
  'account-activity': 'activity',
  reconciliation: 'discrepancies',
  'reconciliation-discrepancies': 'discrepancies',
  'payroll-by-account': 'payroll',
  'supplier-payments-by-account': 'suppliers',
  'deposits-withdrawals': 'movements',
  'capital-owner-loans': 'capital',
  'capital-owner-movements': 'capital',
  'cash-flow': 'cash_flow',
  'profit-and-loss': 'profit_loss',
  'card-clearing': 'card_clearing',
  'shift-settlements': 'shifts',
};

const FINANCE_ANY_PERMISSIONS = [
  'view_account_balances',
  'manage_financial_accounts',
  'manage_treasuries',
  'manage_expenses',
];

const UNAVAILABLE_METRIC_KEYS = new Set([
  'cogs',
  'cogs_computed_raw',
  'gross_profit',
  'gross_margin_pct',
  'net_operating_result',
  'cogs_status',
  'profitability_status',
]);

const HIDDEN_COLUMNS = new Set([
  'id',
  'account_id',
  'vault_id',
  'supplier_id',
  'purchase_id',
  'branch_id',
  'shift_id',
  'transfer_group_id',
  'created_by',
  'reversed_by',
  'excluded_account_ids',
  'balance_label_ar',
  'period_net_label_ar',
  '_i',
]);

function resolveInitialTab(raw?: string): FinancialReportTabKey {
  if (!raw) return 'overview';
  if (ALL_TABS.has(raw as FinancialReportTabKey)) return raw as FinancialReportTabKey;
  return LEGACY_SLUG_TO_TAB[raw] ?? 'overview';
}

const FALLBACK_COLUMN_LABELS_AR: Record<string, string> = {
  net_operating_result: 'صافي النتيجة التشغيلية',
  cogs: 'تكلفة البضاعة المباعة',
  cogs_computed_raw: 'تكلفة البضاعة المحسوبة (خام)',
  gross_profit: 'مجمل الربح',
  gross_margin_pct: 'نسبة مجمل الربح %',
  operating_expenses_paid: 'المصروفات التشغيلية المدفوعة',
  payroll_expense_paid: 'مصروفات الرواتب المدفوعة',
  profitability_status: 'حالة احتساب الربحية',
  cogs_status: 'حالة تكلفة البضاعة',
  opening_book1_differs_from_physical_float: 'اختلاف الرصيد الدفتري الافتتاحي عن العهدة الفعلية',
  book1_adjustment_deferred: 'تأجيل تسوية الدفتر المالي (FIN-1)',
  global_liquidity_change_excluding_internal_transfers: 'صافي تغيّر السيولة (بدون التحويلات الداخلية)',
  accounting_limitation: 'ملاحظة محاسبية',
  sales_revenue_net_of_refunds: 'صافي إيراد المبيعات بعد المرتجعات',
  sales_gross: 'إجمالي المبيعات',
  gross_sales: 'إجمالي المبيعات',
  refunds: 'المرتجعات',
  refunds_total: 'إجمالي المرتجعات',
  net_sales: 'صافي المبيعات',
  period_activity_net_sales: 'صافي مبيعات نشاط الفترة',
  tax_excluded: 'الضريبة المستبعدة',
  cogs_missing_lines: 'أسطر مبيعات بدون تكلفة',
  cogs_note: 'ملاحظة تكلفة البضاعة',
  card_processing_fees: 'رسوم تحصيل البطاقات',
  loan_interest: 'فوائد القروض والتمويل',
  excluded: 'بنود مستبعدة من قائمة الدخل التشغيلية',
  purchases_total: 'إجمالي المشتريات',
  purchases_paid: 'المدفوع للمشتريات',
  purchases_outstanding: 'المتبقي للموردين',
};

const FALLBACK_VALUE_LABELS_AR: Record<string, string> = {
  available: 'متاح',
  unavailable: 'غير متاح',
  unverified: 'غير متحقق',
  returned: 'مرتجع',
  partially_returned: 'مرتجع جزئياً',
  normal: 'طبيعي',
  deferred: 'مؤجل للمراجعة',
  applied: 'مطبّق',
  posted: 'مرحّل',
  completed: 'مكتمل',
  pending: 'قيد الانتظار',
  open: 'مفتوحة',
  closed: 'مغلقة',
  active: 'نشط',
  inactive: 'غير نشط',
  reconciled: 'تمت المطابقة',
  cache_mismatch: 'اختلاف في الرصيد المخزن مؤقتاً',
  capital_contribution: 'مساهمات رأس المال',
  owner_drawing: 'مسحوبات الملاك',
  loan_principal: 'أصل القروض',
  internal_transfers: 'التحويلات الداخلية',
  opening_balances: 'الأرصدة الافتتاحية',
  delivery_collection: 'تحصيلات التوصيل',
};

function humanize(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function isMetricUnavailable(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return true;
  if (typeof value === 'string' && value.trim().toLowerCase() === 'unavailable') return true;
  return false;
}

type Props = {
  navigation: {
    goBack: () => void;
    navigate?: (screen: string, params?: Record<string, unknown>) => void;
  };
  initialTab?: string;
  initialFilters?: Record<string, string | number | boolean | undefined>;
};

export function FinancialAccountsReportScreen({ navigation, initialTab, initialFilters }: Props) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const styles = useMemo(() => createStyles(c, tablet), [c, tablet]);
  const { can, canAll, hasFeature } = usePermissions();

  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);

  const startTab = useMemo(
    () =>
      resolveInitialTab(
        initialTab ??
          (typeof initialFilters?.tab === 'string' ? initialFilters.tab : undefined) ??
          (typeof initialFilters?.financial_tab === 'string' ? initialFilters.financial_tab : undefined),
      ),
    [initialFilters?.financial_tab, initialFilters?.tab, initialTab],
  );

  const [active, setActive] = useState<FinancialReportTabKey>(startTab);
  const [activeGroup, setActiveGroup] = useState<string>(() => {
    const group = TAB_GROUPS.find((g) => g.tabs.includes(startTab));
    return group?.id ?? 'overview';
  });

  const [filters, setFilters] = useState(() => {
    const base = defaultReportFilters();
    const fromRoute = typeof initialFilters?.from_date === 'string' ? initialFilters.from_date : base.from_date;
    const toRoute = typeof initialFilters?.to_date === 'string' ? initialFilters.to_date : base.to_date;
    const branchRoute =
      typeof initialFilters?.branch_id === 'string'
        ? initialFilters.branch_id
        : viewMode === 'branch' && activeBranch?.id
          ? activeBranch.id
          : '';
    return {
      from_date: fromRoute,
      to_date: toRoute,
      branch_id: branchRoute,
      all_time: Boolean(initialFilters?.all_time) || (!fromRoute && !toRoute),
      book1_adjustment_deferred: Boolean(initialFilters?.book1_adjustment_deferred),
    };
  });

  const [payload, setPayload] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [savedName, setSavedName] = useState('');
  const [savedShared, setSavedShared] = useState(false);
  const [savingPreset, setSavingPreset] = useState(false);

  const seqRef = useRef(0);

  const allowed =
    canAll(['view_reports']) &&
    can(FINANCE_ANY_PERMISSIONS) &&
    hasFeature('reports') &&
    hasFeature('advanced_reports');

  useEffect(() => {
    if (initialFilters?.branch_id !== undefined) return;
    if (viewMode === 'global') {
      setFilters((prev) => (prev.branch_id ? { ...prev, branch_id: '' } : prev));
    } else if (viewMode === 'branch' && activeBranch?.id) {
      setFilters((prev) => (prev.branch_id === activeBranch.id ? prev : { ...prev, branch_id: activeBranch.id }));
    }
  }, [activeBranch?.id, initialFilters?.branch_id, viewMode]);

  useEffect(() => {
    const group = TAB_GROUPS.find((item) => item.tabs.includes(active));
    if (group && group.id !== activeGroup) setActiveGroup(group.id);
  }, [active, activeGroup]);

  const load = useCallback(async () => {
    if (!allowed) return;
    const loader = REPORT_LOADERS[active];
    if (!loader) return;
    const seq = ++seqRef.current;
    setLoading(true);
    setError(null);
    try {
      const params: ReportQueryParams = {
        branch_id: filters.branch_id || undefined,
        from_date: filters.all_time ? undefined : filters.from_date || undefined,
        to_date: filters.all_time ? undefined : filters.to_date || undefined,
      };
      if (active === 'shifts' && filters.book1_adjustment_deferred) {
        params.book1_adjustment_deferred = true;
      }
      const response = await loader(params);
      if (seq !== seqRef.current) return;
      const unwrapped = extractData<any>(response as never) ?? (response as any)?.data ?? response;
      setPayload(unwrapped);
    } catch (err) {
      if (seq !== seqRef.current) return;
      setError(normalizeApiError(err).message || t('financialReports.loadFailed'));
      setPayload(null);
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, [
    active,
    allowed,
    filters.all_time,
    filters.book1_adjustment_deferred,
    filters.branch_id,
    filters.from_date,
    filters.to_date,
    t,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  const unavailableLabel = t('reports.metrics.unavailable', { defaultValue: 'غير متاح' });

  const isArabic = (i18n.language || 'ar').startsWith('ar');

  const displayValue = useCallback(
    (value: unknown, column?: string): string => {
      if (column && UNAVAILABLE_METRIC_KEYS.has(column) && isMetricUnavailable(value)) {
        return unavailableLabel;
      }
      if (value == null || value === '') return '—';
      if (typeof value === 'boolean') return value ? (isArabic ? 'نعم' : '✓') : (isArabic ? 'لا' : '—');
      if (typeof value === 'object') return JSON.stringify(value);
      const text = String(value);
      if (/^-?\d+(\.\d+)?$/.test(text)) {
        const parsed = Number(text);
        if (Number.isFinite(parsed)) {
          return parsed.toLocaleString(i18n.language || 'ar', { maximumFractionDigits: 4 });
        }
      }
      if (isArabic) {
        const normalized = text.trim().toLowerCase();
        if (FALLBACK_VALUE_LABELS_AR[normalized]) {
          return FALLBACK_VALUE_LABELS_AR[normalized];
        }
      }
      return text;
    },
    [i18n.language, isArabic, unavailableLabel],
  );

  const colLabel = useCallback(
    (col: string) =>
      t(`financialReports.columns.${col}`, {
        defaultValue: (isArabic && FALLBACK_COLUMN_LABELS_AR[col]) || humanize(col),
      }),
    [isArabic, t],
  );

  const displayRowValue = useCallback(
    (row: Record<string, unknown>, column: string): string => {
      const value = row[column];
      if (active === 'overview' && column === 'section' && typeof value === 'string') {
        return t(`financialReports.sections.${value}`, { defaultValue: humanize(value) });
      }
      if (column === 'metric' && typeof value === 'string') {
        return t(`financialReports.columns.${value}`, {
          defaultValue: (isArabic && FALLBACK_COLUMN_LABELS_AR[value]) || humanize(value),
        });
      }
      if ((column === 'payment_method' || column === 'group') && typeof value === 'string') {
        return t(`financialReports.paymentMethods.${value}`, {
          defaultValue: t(`financialReports.columns.${value}`, { defaultValue: humanize(value) }),
        });
      }
      if (column === 'type' && typeof value === 'string') {
        const normalized = value.trim().toLowerCase().replace(/[\s-]+/g, '_');
        return t(`financialAccounts.simpleType.${normalized}`, {
          defaultValue: t(`vaults.type.${normalized}`, {
            defaultValue: t(`financialReports.paymentMethods.${normalized}`, {
              defaultValue: humanize(value),
            }),
          }),
        });
      }
      if ((column === 'financial_event_type' || column === 'event_type') && typeof value === 'string') {
        return t(`financialReports.eventTypes.${value}`, { defaultValue: humanize(value) });
      }
      if (column === 'reference_type' && typeof value === 'string') {
        const referenceName = value.replace(/\\/g, '/').split('/').pop() ?? value;
        const normalized = referenceName.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
        return t(`financialReports.referenceTypes.${normalized}`, { defaultValue: humanize(normalized) });
      }
      if (column === 'branch_scope' && typeof value === 'string') {
        return t(`financialReports.branchScope.${value}`, { defaultValue: humanize(value) });
      }
      if ((column === 'direction' || column === 'cash_direction') && (value === 'in' || value === 'out')) {
        return t(`reports.cashDrawer.direction.${value}`, { defaultValue: String(value) });
      }
      if ((column === 'status' || column === 'reconciliation_status') && typeof value === 'string') {
        const norm = value.trim().toLowerCase();
        return t(`financialReports.status.${value}`, {
          defaultValue: (isArabic && FALLBACK_VALUE_LABELS_AR[norm]) || humanize(value),
        });
      }
      if (column === 'value' && row.metric === 'source' && value === 'sales + refunds documents') {
        return t('financialReports.sources.salesAndRefundDocuments', { defaultValue: String(value) });
      }
      if (active === 'overview' && column === 'value' && row.metric === 'by_method' && typeof value === 'string') {
        try {
          const methods = JSON.parse(value) as Array<{
            payment_method?: string;
            collected?: string;
            sale_count?: number;
          }>;
          if (!methods.length) return '—';
          return methods
            .map((method) => {
              const methodKey = method.payment_method || 'other';
              const methodLabel = t(`financialReports.paymentMethods.${methodKey}`, {
                defaultValue: humanize(methodKey),
              });
              const amount = displayValue(method.collected);
              return method.sale_count == null
                ? `${methodLabel}: ${amount}`
                : `${methodLabel}: ${amount} (${numberText(method.sale_count)})`;
            })
            .join(' • ');
        } catch {
          return displayValue(value, column);
        }
      }
      return displayValue(value, column === 'value' && typeof row.metric === 'string' ? row.metric : column);
    },
    [active, displayValue, isArabic, t],
  );

  const rows = useMemo<Record<string, unknown>[]>(() => {
    if (!payload) return [];
    if (Array.isArray(payload)) return payload as Record<string, unknown>[];
    if (active === 'overview') {
      const sections = payload?.sections;
      if (!sections || typeof sections !== 'object') return [];
      const out: Record<string, unknown>[] = [];
      Object.entries(sections as Record<string, unknown>).forEach(([section, value]) => {
        if (Array.isArray(value)) {
          value.forEach((row, index) => {
            out.push({ section, ...(row as object), _i: index });
          });
          return;
        }
        if (value && typeof value === 'object') {
          Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
            out.push({
              section,
              metric: k,
              value: typeof v === 'object' ? JSON.stringify(v) : v,
            });
          });
          return;
        }
        out.push({ section, value });
      });
      return out;
    }
    if (active === 'sales' || active === 'purchases' || active === 'profit_loss') {
      if (typeof payload === 'object' && !Array.isArray(payload)) {
        return Object.entries(payload as Record<string, unknown>).map(([key, val]) => ({
          metric: key,
          value: Array.isArray(val)
            ? val
                .map((item) =>
                  isArabic && typeof item === 'string' && FALLBACK_VALUE_LABELS_AR[item.trim().toLowerCase()]
                    ? FALLBACK_VALUE_LABELS_AR[item.trim().toLowerCase()]
                    : String(item),
                )
                .join('، ')
            : typeof val === 'object' && val !== null
              ? JSON.stringify(val)
              : val,
        }));
      }
      return [];
    }
    if (active === 'capital') {
      const movements = payload?.capital_and_owner?.movements ?? payload?.movements;
      const loanRows = Array.isArray(payload?.loans) ? (payload.loans as Record<string, unknown>[]) : [];
      const movRows = Array.isArray(movements) ? (movements as Record<string, unknown>[]) : [];
      return [...movRows, ...loanRows];
    }
    if (active === 'cash_flow') {
      return Array.isArray(payload?.groups) ? (payload.groups as Record<string, unknown>[]) : [];
    }
    if (active === 'card_clearing') {
      const out: Record<string, unknown>[] = [];
      if (payload?.period && typeof payload.period === 'object') {
        Object.entries(payload.period as Record<string, unknown>).forEach(([key, val]) => {
          out.push({ metric: key, value: val });
        });
      }
      if (Array.isArray(payload?.accounts) && payload.accounts.length) {
        return payload.accounts as Record<string, unknown>[];
      }
      return out;
    }
    if (active === 'liabilities') {
      if (Array.isArray(payload?.accounts) && payload.accounts.length) {
        return payload.accounts as Record<string, unknown>[];
      }
      if (payload?.summary && typeof payload.summary === 'object') {
        return Object.entries(payload.summary as Record<string, unknown>).map(([key, val]) => ({
          metric: key,
          value: val,
        }));
      }
      return [];
    }
    return [];
  }, [active, isArabic, payload]);

  const columns = useMemo(
    () =>
      Array.from(
        rows.reduce((keys, row) => {
          Object.keys(row).forEach((key) => {
            if (!HIDDEN_COLUMNS.has(key)) keys.add(key);
          });
          return keys;
        }, new Set<string>()),
      ),
    [rows],
  );

  const summaryEntries = useMemo<[string, unknown][]>(() => {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return [];
    if (active === 'capital') {
      const s = payload?.capital_and_owner?.summary ?? payload?.summary;
      return s && typeof s === 'object' ? Object.entries(s as Record<string, unknown>) : [];
    }
    if (active === 'cash_flow') {
      return [
        [
          'global_liquidity_change_excluding_internal_transfers',
          payload?.global_liquidity_change_excluding_internal_transfers,
        ],
      ];
    }
    if (active === 'profit_loss') {
      return [
        ['net_operating_result', payload?.net_operating_result],
        ['gross_profit', payload?.gross_profit],
        ['cogs', payload?.cogs],
        ['operating_expenses_paid', payload?.operating_expenses_paid],
        ['payroll_expense_paid', payload?.payroll_expense_paid],
      ];
    }
    if (active === 'card_clearing') {
      const s = { ...(payload?.summary ?? {}), ...(payload?.period ?? {}) };
      return Object.entries(s);
    }
    if (active === 'liabilities' && payload?.summary && typeof payload.summary === 'object') {
      return Object.entries(payload.summary as Record<string, unknown>);
    }
    return [];
  }, [active, isArabic, payload]);

  const limitationBanner = useMemo<string | null>(() => {
    if (!payload) return null;
    if (active === 'capital' && (payload?.accounting_limitation || payload?.capital_and_owner?.accounting_limitation)) {
      return t('financialReports.capitalLimitation');
    }
    if (active === 'profit_loss' && payload?.accounting_limitation) {
      return t('financialReports.profitLossLimitation');
    }
    if (active === 'purchases' && typeof payload?.source_of_truth_note === 'string') {
      return payload.source_of_truth_note;
    }
    return null;
  }, [active, payload, t]);

  const activeGroupConfig = TAB_GROUPS.find((g) => g.id === activeGroup) ?? TAB_GROUPS[0]!;

  const handleSavePreset = async () => {
    if (!savedName.trim()) {
      toast.error(t('reports.saved.nameRequired', { defaultValue: 'أدخل اسم التقرير المحفوظ' }));
      return;
    }
    setSavingPreset(true);
    try {
      await reportsAPI.savedCreate({
        type: 'financial-accounts',
        name: savedName.trim(),
        branch_id: filters.branch_id || undefined,
        filters: {
          tab: active,
          financial_tab: active,
          branch_id: filters.branch_id || undefined,
          from_date: filters.all_time ? '' : filters.from_date,
          to_date: filters.all_time ? '' : filters.to_date,
          all_time: filters.all_time,
        },
        is_shared: savedShared,
      });
      toast.success(t('reports.saved.createSuccess', { defaultValue: 'تم حفظ التقرير بنجاح' }));
      setSaveOpen(false);
      setSavedName('');
      setSavedShared(false);
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setSavingPreset(false);
    }
  };

  if (!allowed) {
    return (
      <AppScreen title={t('financialReports.title')} onBack={navigation.goBack}>
        <AppErrorState message={t('reports.common.noPermission', { defaultValue: 'ليس لديك صلاحية لعرض هذا التقرير.' })} />
      </AppScreen>
    );
  }

  const headerRight = (
    <View style={styles.headerActions}>
      {navigation.navigate ? (
        <AppButton
          title={t('financialReports.accountLedger')}
          variant="outline"
          size="sm"
          icon={<MaterialIcons name="open-in-new" size={15} color={c.text} />}
          onPress={() => navigation.navigate?.('FinancialAccounts')}
        />
      ) : null}
      <AppIconButton
        icon="bookmark-border"
        variant="default"
        accessibilityLabel={t('reports.saved.saveTitle', { defaultValue: 'حفظ التقرير' })}
        onPress={() => {
          setSavedName(`${t(`financialReports.tabs.${active}`)} (${filters.all_time ? 'All' : filters.to_date})`);
          setSaveOpen(true);
        }}
      />
      <AppButton
        title={t('reports.common.filters', { defaultValue: 'تصفية' })}
        variant="outline"
        size="sm"
        icon={<MaterialIcons name="tune" size={16} color={c.text} />}
        onPress={() => setFilterOpen(true)}
      />
      <AppIconButton
        icon="refresh"
        variant="default"
        accessibilityLabel={t('reports.common.refresh', { defaultValue: 'تحديث' })}
        onPress={() => void load()}
      />
    </View>
  );

  const periodText = filters.all_time
    ? t('reports.common.allPeriods', { defaultValue: 'كل الفترات' })
    : `${filters.from_date} → ${filters.to_date}`;

  return (
    <ReportScreenLayout
      title={t('financialReports.title')}
      subtitle={`${t('financialReports.description')} · ${periodText}`}
      onBack={navigation.goBack}
      headerRight={headerRight}
      filters={
        <View style={{ gap: spacing.sm }}>
          <View style={[styles.filterBar, tablet && styles.filterBarTablet]}>
            {!filters.all_time ? (
              <View style={tablet ? styles.datePickerTablet : styles.datePickerPhone}>
                <AppDateRangePicker
                  fromDate={filters.from_date}
                  toDate={filters.to_date}
                  onChangeFrom={(from_date) => setFilters((prev) => ({ ...prev, from_date }))}
                  onChangeTo={(to_date) => setFilters((prev) => ({ ...prev, to_date }))}
                  onApplyRange={(from_date, to_date) => setFilters((prev) => ({ ...prev, from_date, to_date }))}
                  clearable={false}
                />
              </View>
            ) : null}
            <View style={styles.badgesRow}>
              <AppBadge label={t('financialReports.canonicalBadge')} tone="info" />
              <AppChip
                label={t('reports.common.allPeriods', { defaultValue: 'كل الفترات' })}
                active={filters.all_time}
                onPress={() => setFilters((prev) => ({ ...prev, all_time: !prev.all_time }))}
              />
              {active === 'shifts' ? (
                <AppChip
                  label="FIN-1 المؤجلة فقط"
                  active={filters.book1_adjustment_deferred}
                  onPress={() =>
                    setFilters((prev) => ({
                      ...prev,
                      book1_adjustment_deferred: !prev.book1_adjustment_deferred,
                    }))
                  }
                />
              ) : null}
            </View>
          </View>

          {/* 9 Canonical Financial Tab Groups */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.groupStrip}>
            {TAB_GROUPS.map((group) => (
              <AppChip
                key={group.id}
                label={t(group.labelKey)}
                active={activeGroup === group.id}
                onPress={() => {
                  setActiveGroup(group.id);
                  if (group.tabs[0]) setActive(group.tabs[0]);
                }}
              />
            ))}
          </ScrollView>

          {/* Sub-report tabs inside selected group (up to 4 sub-tabs, 20 total across 9 groups) */}
          {activeGroupConfig.tabs.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subTabStrip}>
              {activeGroupConfig.tabs.map((tabKey) => (
                <AppChip
                  key={tabKey}
                  label={t(`financialReports.tabs.${tabKey}`)}
                  active={active === tabKey}
                  onPress={() => setActive(tabKey)}
                />
              ))}
            </ScrollView>
          ) : null}
        </View>
      }
    >
      {loading && !payload ? <AppLoadingState /> : null}
      {error && !payload ? <AppErrorState message={error} onRetry={() => void load()} /> : null}

      {payload ? (
        <View style={{ gap: spacing.md }}>
          {limitationBanner ? <AppBanner tone="warning" message={limitationBanner} /> : null}

          {summaryEntries.length > 0 ? (
            <View style={styles.summaryGrid}>
              {summaryEntries.map(([key, val]) => (
                <MetricBlock
                  key={key}
                  label={colLabel(key)}
                  value={displayValue(val, key)}
                  level="C"
                  tone={
                    typeof val === 'string' && val.startsWith('-')
                      ? 'negative'
                      : typeof val === 'number' && val < 0
                        ? 'negative'
                        : 'neutral'
                  }
                  style={{
                    flexBasis: (tablet ? '31.5%' : '47.5%') as `${number}%`,
                    flexGrow: 1,
                    minWidth: tablet ? 170 : 140,
                  }}
                />
              ))}
            </View>
          ) : null}

          {rows.length > 0 ? (
            <View style={styles.sectionWrap}>
              <AppSectionHeader
                title={`${t(`financialReports.tabs.${active}`)} (${numberText(rows.length)})`}
              />
              <View style={styles.tableCard}>
                {rows.map((row, rowIndex) => {
                  const primaryCol =
                    columns.find((col) =>
                      ['account', 'metric', 'payment_method', 'group', 'source', 'supplier', 'section'].includes(col),
                    ) ?? columns[0];
                  const secondaryCols = columns.filter((col) => col !== primaryCol);
                  const primaryTitle = primaryCol ? displayRowValue(row, primaryCol) : `#${rowIndex + 1}`;
                  const subBadge =
                    primaryCol !== 'section' && row.section
                      ? displayRowValue(row, 'section')
                      : row.status
                        ? displayRowValue(row, 'status')
                        : undefined;

                  return (
                    <View
                      key={`${String(
                        row.id ??
                          row.account_id ??
                          row.transfer_group_id ??
                          (row.section ? `${String(row.section)}:${String(row.metric ?? rowIndex)}` : row.metric) ??
                          'row',
                      )}-${rowIndex}`}
                      style={[styles.rowCard, rowIndex === rows.length - 1 && { borderBottomWidth: 0 }]}
                    >
                      <View style={styles.rowHeader}>
                        <AppText translate={false} style={styles.rowTitle} numberOfLines={2}>
                          {primaryTitle}
                        </AppText>
                        {subBadge ? <AppBadge label={subBadge} tone="neutral" /> : null}
                      </View>
                      {secondaryCols.length > 0 ? (
                        <View style={styles.fieldGrid}>
                          {secondaryCols.map((col) => {
                            const formatted = displayRowValue(row, col);
                            const isNumeric = /^-?[\d,.\s]+$/.test(formatted);
                            return (
                              <View key={col} style={styles.fieldCell}>
                                <AppText translate={false} style={styles.fieldLabel} numberOfLines={1}>
                                  {colLabel(col)}
                                </AppText>
                                <AppText
                                  translate={false}
                                  style={[styles.fieldValue, isNumeric ? textLtr : textStart]}
                                  numberOfLines={3}
                                >
                                  {formatted}
                                </AppText>
                              </View>
                            );
                          })}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </View>
          ) : (
            <AppEmptyState
              title={t('reports.common.noData', { defaultValue: 'لا توجد بيانات' })}
              message={t('emptyState.noResultsDesc', {
                defaultValue: 'لا توجد حركات مالية مطابقة للفترة والفرع المحددين.',
              })}
            />
          )}
        </View>
      ) : null}

      <AppBottomSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        title={t('reports.common.filters', { defaultValue: 'تصفية التقرير' })}
        subtitle={t(`financialReports.tabs.${active}`)}
        size="form"
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
          <SwitchRow
            label={t('reports.common.allPeriods', { defaultValue: 'كل الفترات (بدون تقييد تاريخ)' })}
            value={filters.all_time}
            onValueChange={(all_time) => setFilters((prev) => ({ ...prev, all_time }))}
          />
          {!filters.all_time ? (
            <AppDateRangePicker
              fromDate={filters.from_date}
              toDate={filters.to_date}
              onChangeFrom={(from_date) => setFilters((prev) => ({ ...prev, from_date }))}
              onChangeTo={(to_date) => setFilters((prev) => ({ ...prev, to_date }))}
              onApplyRange={(from_date, to_date) => setFilters((prev) => ({ ...prev, from_date, to_date }))}
              clearable={false}
            />
          ) : null}
          <ReportBranchFilter
            branchId={filters.branch_id}
            onChange={(branch_id) => setFilters((prev) => ({ ...prev, branch_id }))}
          />
          {active === 'shifts' ? (
            <SwitchRow
              label="تسويات الورديات المؤجلة للمراجعة المالية فقط (FIN-1)"
              value={filters.book1_adjustment_deferred}
              onValueChange={(book1_adjustment_deferred) =>
                setFilters((prev) => ({ ...prev, book1_adjustment_deferred }))
              }
            />
          ) : null}
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title={t('common.reset', { defaultValue: 'إعادة ضبط' })}
              variant="outline"
              style={{ flex: 1 }}
              onPress={() => {
                const base = defaultReportFilters();
                setFilters({
                  from_date: base.from_date,
                  to_date: base.to_date,
                  branch_id: viewMode === 'branch' && activeBranch?.id ? activeBranch.id : '',
                  all_time: false,
                  book1_adjustment_deferred: false,
                });
                setFilterOpen(false);
              }}
            />
            <AppButton
              title={t('common.apply', { defaultValue: 'تطبيق' })}
              style={{ flex: 1 }}
              onPress={() => setFilterOpen(false)}
            />
          </View>
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={saveOpen}
        onClose={() => setSaveOpen(false)}
        title={t('reports.saved.saveTitle', { defaultValue: 'حفظ التقرير والفلاتر' })}
        size="form"
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
          <AppInput
            label={`${t('reports.common.name', { defaultValue: 'اسم التقرير' })} *`}
            value={savedName}
            onChangeText={setSavedName}
          />
          <SwitchRow
            label={t('reports.saved.sharedLabel', { defaultValue: 'مشاركة التقرير مع الفريق' })}
            value={savedShared}
            onValueChange={setSavedShared}
          />
          <AppButton
            title={t('common.save', { defaultValue: 'حفظ' })}
            loading={savingPreset}
            onPress={() => void handleSavePreset()}
          />
        </View>
      </AppBottomSheet>
    </ReportScreenLayout>
  );
}

function createStyles(c: AppColors, tablet: boolean) {
  return StyleSheet.create({
    headerActions: {
      ...flexRow,
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.xs + 2,
    },
    filterBar: {
      gap: spacing.sm,
    },
    filterBarTablet: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
    },
    datePickerPhone: { width: '100%' },
    datePickerTablet: { minWidth: 280, maxWidth: 340 },
    badgesRow: {
      ...flexRow,
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.xs + 2,
    },
    groupStrip: {
      ...flexRow,
      gap: spacing.xs + 2,
      paddingVertical: 2,
    },
    subTabStrip: {
      ...flexRow,
      gap: spacing.xs + 2,
      paddingVertical: 2,
    },
    summaryGrid: {
      ...flexRow,
      flexWrap: 'wrap',
      gap: spacing.md,
    },
    sectionWrap: {
      gap: spacing.sm,
    },
    tableCard: {
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      backgroundColor: c.surface,
      overflow: 'hidden',
    },
    rowCard: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      gap: spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.border,
    },
    rowHeader: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    rowTitle: {
      ...textStart,
      flex: 1,
      color: c.text,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.body,
    },
    fieldGrid: {
      ...flexRow,
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    fieldCell: {
      minWidth: tablet ? '23%' : '46%',
      flex: 1,
      gap: 2,
    },
    fieldLabel: {
      ...textStart,
      color: c.textCaption,
      fontFamily: fonts.medium,
      fontSize: typography.micro,
    },
    fieldValue: {
      color: c.textMuted,
      fontFamily: fonts.medium,
      fontSize: typography.small,
    },
  });
}

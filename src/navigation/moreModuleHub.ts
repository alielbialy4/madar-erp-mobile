import type { MobileSidebarMenuItem } from './buildSidebarMenu';
import type { SidebarNavAction } from './sidebarNavMap';
import { webLinkToNav } from './sidebarNavMap';
import { tu } from '@/i18n/tu';
import { i18n } from '@/i18n';

export type MoreHubGroupId =
  | 'operations'
  | 'restaurant'
  | 'inventory'
  | 'purchases'
  | 'finance'
  | 'marketing'
  | 'reports'
  | 'admin';

export type MoreHubItem = {
  id: string;
  label: string;
  description?: string;
  icon: string;
  nav?: SidebarNavAction;
  disabled?: boolean;
  disabledReason?: string;
  badge?: string;
};

export type MoreHubGroup = {
  id: MoreHubGroupId;
  title: string;
  subtitle: string;
  items: MoreHubItem[];
};

const GROUP_META: Record<MoreHubGroupId, { titleKey: string; subtitleKey: string }> = {
  operations: { titleKey: 'mobile.more.operations', subtitleKey: 'mobile.more.operationsSub' },
  restaurant: { titleKey: 'mobile.more.restaurant', subtitleKey: 'mobile.more.restaurantSub' },
  inventory: { titleKey: 'mobile.more.inventory', subtitleKey: 'mobile.more.inventorySub' },
  purchases: { titleKey: 'mobile.more.purchases', subtitleKey: 'mobile.more.purchasesSub' },
  finance: { titleKey: 'mobile.more.finance', subtitleKey: 'mobile.more.financeSub' },
  marketing: { titleKey: 'mobile.more.marketing', subtitleKey: 'mobile.more.marketingSub' },
  reports: { titleKey: 'mobile.more.reports', subtitleKey: 'mobile.more.reportsSub' },
  admin: { titleKey: 'mobile.more.admin', subtitleKey: 'mobile.more.adminSub' },
};

/** Route → hub group (bottom tabs excluded) */
const ROUTE_GROUP: { prefix: string; group: MoreHubGroupId; description?: string }[] = [
  { prefix: '/customers', group: 'operations', description: 'قائمة وبحث العملاء' },
  { prefix: '/sales/returns', group: 'operations', description: 'مرتجعات المبيعات' },
  { prefix: '/expenses', group: 'operations', description: 'تسجيل ومتابعة المصروفات' },
  { prefix: '/delivery', group: 'operations', description: 'طلبات التوصيل' },
  { prefix: '/drivers', group: 'operations', description: 'إدارة السائقين' },
  { prefix: '/delivery-zones', group: 'operations', description: 'مناطق التوصيل' },
  { prefix: '/driver-settlements', group: 'operations', description: 'تسويات السائقين' },
  { prefix: '/delivery-finance', group: 'operations', description: 'ماليات التوصيل' },
  { prefix: '/sales/products', group: 'operations', description: 'مبيعات حسب المنتج' },
  { prefix: '/sales/layaway', group: 'operations', description: 'مبيعات التقسيط' },
  { prefix: '/dining-halls', group: 'restaurant', description: 'القاعات والطاولات' },
  { prefix: '/ordering/incoming', group: 'restaurant', description: 'طلبات العملاء المباشرة وQR' },
  { prefix: '/ordering/settings', group: 'restaurant', description: 'تفعيل القنوات وإصدار رموز QR' },
  { prefix: '/kitchen', group: 'restaurant', description: 'شاشة المطبخ KDS' },
  { prefix: '/waiter', group: 'restaurant', description: 'وضع النادل — مرجع صالات' },
  { prefix: '/inventory', group: 'inventory', description: 'نظرة عامة على المخزون' },
  { prefix: '/inventory/balances', group: 'inventory', description: 'أرصدة المخازن' },
  { prefix: '/inventory/warehouses', group: 'inventory', description: 'قائمة المخازن' },
  { prefix: '/inventory/movements', group: 'inventory', description: 'حركات المخزون' },
  { prefix: '/inventory/adjustments', group: 'inventory', description: 'تسوية كميات' },
  { prefix: '/inventory/transfers', group: 'inventory', description: 'تحويل بين المخازن' },
  { prefix: '/inventory/stock-counts', group: 'inventory', description: 'جرد المخزون' },
  { prefix: '/inventory/expiry', group: 'inventory', description: 'تنبيهات الصلاحية' },
  { prefix: '/inventory/reorder-rules', group: 'inventory', description: 'قواعد إعادة الطلب' },
  { prefix: '/inventory/requisitions', group: 'inventory', description: 'طلبات الشراء الداخلية والتوريد' },
  { prefix: '/inventory/production-orders', group: 'inventory', description: 'أوامر التصنيع والإنتاج' },
  { prefix: '/raw-materials', group: 'inventory', description: 'المواد الخام' },
  { prefix: '/purchases/returns', group: 'purchases', description: 'مرتجعات الشراء' },
  { prefix: '/purchases/suppliers', group: 'purchases', description: 'إدارة موردي المشتريات' },
  { prefix: '/purchases', group: 'purchases', description: 'إدارة فواتير الشراء' },
  { prefix: '/suppliers', group: 'purchases', description: 'ملفات الموردين' },
  { prefix: '/supplier-payments', group: 'purchases', description: 'دفعات الموردين' },
  { prefix: '/shifts', group: 'finance', description: 'فتح وإغلاق الورديات' },
  { prefix: '/register-manager', group: 'finance', description: 'متابعة صناديق الكاشير والجلسات' },
  { prefix: '/register-reconciliation', group: 'finance', description: 'تسوية ومطابقة الصناديق' },
  { prefix: '/vaults', group: 'finance', description: 'أرصدة الخزن' },
  { prefix: '/vaults/transactions', group: 'finance', description: 'حركات الخزن' },
  { prefix: '/financial-accounts', group: 'finance', description: 'الأرصدة والحركات والتحويل بين الحسابات' },
  { prefix: '/budgets', group: 'finance', description: 'إدارة ومتابعة الموازنات التقديرية' },
  { prefix: '/payments', group: 'finance', description: 'سجل المدفوعات' },
  { prefix: '/marketing/coupons', group: 'marketing', description: 'إدارة الكوبونات' },
  { prefix: '/marketing/promotions', group: 'marketing', description: 'العروض الترويجية' },
  { prefix: '/gift-cards', group: 'marketing', description: 'بطاقات الهدايا' },
  { prefix: '/intelligence/targets', group: 'reports', description: 'متابعة وتحديث أهداف صافي المبيعات' },
  { prefix: '/intelligence', group: 'reports', description: 'تحليلات الأداء والتوصيات التشغيلية' },
  { prefix: '/notifications', group: 'admin', description: 'الإشعارات والتنبيهات' },
  { prefix: '/barcode-print', group: 'admin', description: 'طباعة الباركود' },
  { prefix: '/reports', group: 'reports', description: 'مركز التقارير' },
  { prefix: '/settings', group: 'admin', description: 'إعدادات النظام' },
  { prefix: '/sales-channels', group: 'admin', description: 'قنوات البيع ونسب التسعير والاستثناءات' },
  { prefix: '/employees', group: 'admin', description: 'الموظفون والصلاحيات' },
  { prefix: '/employees?tab=attendance-records', group: 'admin', description: 'سجلات الحضور التاريخية' },
  { prefix: '/employees?tab=attendance', group: 'admin', description: 'تسجيل حضور العاملين اليومي' },
  { prefix: '/employees?tab=adjustments', group: 'admin', description: 'حوافز وخصومات الرواتب' },
  { prefix: '/employees?tab=payroll', group: 'admin', description: 'مسيرات رواتب العاملين' },
  { prefix: '/my-info/staff', group: 'admin', description: 'عمولات الموظف والفريق' },
  { prefix: '/employees?tab=access', group: 'admin', description: 'حسابات وصلاحيات المستخدمين' },
  { prefix: '/employees?tab=roles', group: 'admin', description: 'الأدوار والصلاحيات' },
  { prefix: '/branches', group: 'admin', description: 'فروع المستأجر' },
  { prefix: '/activity-logs', group: 'admin', description: 'سجل النشاط' },
  { prefix: '/client-diagnostics', group: 'admin', description: 'أعطال الأجهزة والمزامنة' },
  { prefix: '/backup', group: 'admin', description: 'إنشاء وتنزيل نسخة احتياطية لقاعدة البيانات' },
  { prefix: '/import-export', group: 'admin', description: 'استيراد وتصدير البيانات بملفات CSV وExcel' },
];

const BOTTOM_TAB_ROUTES = new Set(['/', '/pos', '/products', '/sales', '/categories']);

function routeMetaForLink(link?: string) {
  if (!link) return undefined;
  return ROUTE_GROUP
    .filter((route) => link === route.prefix || link.startsWith(`${route.prefix}/`))
    .sort((a, b) => b.prefix.length - a.prefix.length)[0];
}

function groupForLink(link?: string): MoreHubGroupId | null {
  if (!link || BOTTOM_TAB_ROUTES.has(link)) return null;
  return routeMetaForLink(link)?.group ?? null;
}

function descriptionForLink(link?: string): string | undefined {
  const raw = routeMetaForLink(link)?.description;
  return raw ? tu(raw) : undefined;
}

export function buildMoreHubGroups(menuItems: MobileSidebarMenuItem[]): MoreHubGroup[] {
  const buckets = new Map<MoreHubGroupId, MoreHubItem[]>();

  const add = (group: MoreHubGroupId, item: MoreHubItem) => {
    const list = buckets.get(group) ?? [];
    if (!list.some((x) => x.id === item.id)) list.push(item);
    buckets.set(group, list);
  };

  const walk = (items: MobileSidebarMenuItem[]) => {
    for (const item of items) {
      if (item.type === 'section') continue;
      if (item.subItems?.length) {
        walk(item.subItems);
        continue;
      }
      const link = item.link;
      const group = groupForLink(link);
      if (!group) continue;
      const nav = item.nav ?? (link ? webLinkToNav(link, item.label) : undefined);
      const isParity = nav?.kind === 'more' && nav.screen === 'ParityModule';
      add(group, {
        id: item.id ?? link ?? item.label,
        label: item.label,
        description: descriptionForLink(link),
        icon: item.icon ?? 'ri-file-list-line',
        nav,
        badge: isParity ? i18n.t('mobile.badge.read') : undefined,
      });
    }
  };

  walk(menuItems);

  const order: MoreHubGroupId[] = [
    'operations',
    'restaurant',
    'inventory',
    'purchases',
    'finance',
    'marketing',
    'reports',
    'admin',
  ];

  return order
    .filter((id) => (buckets.get(id)?.length ?? 0) > 0)
    .map((id) => ({
      id,
      title: i18n.t(GROUP_META[id].titleKey),
      subtitle: i18n.t(GROUP_META[id].subtitleKey),
      items: buckets.get(id) ?? [],
    }));
}

import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { activityLogsAPI } from '@/api/activityLogs';
import { employeesAPI } from '@/api/employees';
import { AppBottomSheet, HeroActionChip, ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppDateRangePicker, AppIcon, AppSelect } from '@/components/ui';
import { DenseRow } from '@/components/madar';
import { AppBanner, ConfirmDialog, useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useColors } from '@/hooks/useColors';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { usePermissions } from '@/hooks/usePermissions';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { asText, dateText, numberText } from '@/utils/format';
import { radius, spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';

const ACTIVITY_ACTION_KEYS = [
  'create',
  'update',
  'delete',
  'login',
  'logout',
  'financial',
  'document_updated',
  'cash_drawer_open',
  'financial_configuration',
  'rbac_roles_sync',
  'rbac_branch_membership',
  'rbac_has_global_view',
  'rbac_current_branch_switch',
] as const;

const ACTIVITY_MODEL_KEYS = [
  'Product',
  'Category',
  'Customer',
  'Supplier',
  'Sale',
  'Purchase',
  'User',
  'Expense',
  'Warehouse',
  'Inventory',
  'Shift',
  'Vault',
  'cash_drawer',
  'Refund',
  'FinancialAccount',
] as const;

export function normalizeActivityModelType(modelType?: string | null): string {
  const trimmed = String(modelType ?? '').trim();
  if (!trimmed) return '';
  return trimmed.includes('\\') ? trimmed.split('\\').pop() || trimmed : trimmed;
}

export function activityActionLabel(action: string, t: any, i18n: any): string {
  if (!action) return '';
  for (const key of [`activityLog.action.${action}`, `activityLog.event.${action}`]) {
    if (i18n.exists(key)) {
      const val = String(t(key));
      if (val && val !== key) return val;
    }
  }
  const lang = String(i18n?.language || 'ar');
  const FALLBACK_ACTIONS: Record<string, { ar: string; en: string; fr: string }> = {
    sale_completed: { ar: 'إتمام عملية بيع', en: 'Sale completed', fr: 'Vente terminée' },
    sale_completed_offline_sync: {
      ar: 'مزامنة عملية بيع (أوفلاين)',
      en: 'Offline sale synced',
      fr: 'Vente hors-ligne synchronisée',
    },
    sale_refunded: { ar: 'استرداد فاتورة بيع', en: 'Sale refunded', fr: 'Vente remboursée' },
    shift_opened: { ar: 'فتح وردية', en: 'Shift opened', fr: 'Caisse ouverte' },
    shift_closed: { ar: 'إغلاق وردية', en: 'Shift closed', fr: 'Caisse clôturée' },
    purchase_metadata_updated: {
      ar: 'تحديث بيانات فاتورة الشراء',
      en: 'Purchase metadata updated',
      fr: 'Métadonnées d’achat mises à jour',
    },
    document_updated: { ar: 'تحديث مستند', en: 'Document updated', fr: 'Document mis à jour' },
    cash_drawer_open: { ar: 'فتح درج النقدية', en: 'Cash drawer opened', fr: 'Tiroir-caisse ouvert' },
    financial_configuration: {
      ar: 'تحديث الإعدادات المالية',
      en: 'Financial configuration updated',
      fr: 'Configuration financière mise à jour',
    },
  };
  const fallbackEntry = FALLBACK_ACTIONS[action];
  if (fallbackEntry) {
    return lang.startsWith('fr')
      ? fallbackEntry.fr
      : lang.startsWith('en')
        ? fallbackEntry.en
        : fallbackEntry.ar;
  }
  return action.replace(/_/g, ' ');
}

export function activityModelLabel(modelType: string | null | undefined, t: any, i18n: any): string {
  const normalized = normalizeActivityModelType(modelType);
  if (!normalized) return '';
  for (const key of [`activityLog.model.${normalized}`, `activityLog.filter.model.${normalized}`]) {
    if (i18n.exists(key)) {
      const val = String(t(key));
      if (val && val !== key) return val;
    }
  }
  return normalized;
}

function isolateHashTokens(value: string): string {
  return value.replace(/#([A-Za-z0-9_-]+)/g, '\u2066#$1\u2069');
}

const CRUD_EVENTS = new Set(['create', 'update', 'delete', 'login', 'logout']);

export function activityLogDescription(item: Record<string, unknown>, t: any, i18n: any): string {
  const values =
    item.new_values && typeof item.new_values === 'object'
      ? (item.new_values as Record<string, unknown>)
      : {};
  const event = typeof values.event === 'string' ? values.event : '';
  const stored = String(item.description ?? '').trim();

  if (event && !CRUD_EVENTS.has(event)) {
    const eventKey = `activityLog.event.${event}`;
    if (i18n.exists(eventKey)) {
      const val = String(t(eventKey));
      if (val && val !== eventKey) return isolateHashTokens(val);
    }
    const label = activityActionLabel(event, t, i18n);
    if (label && label !== event) return isolateHashTokens(label);
  }

  const userObj = item.user as Record<string, unknown> | undefined;
  const interpolation = {
    user:
      (typeof values.user === 'string' && values.user) ||
      String(userObj?.name ?? item.user_name ?? 'النظام'),
    action: activityActionLabel(event || String(item.action ?? ''), t, i18n),
    model: activityModelLabel(
      (typeof values.model === 'string' && values.model) || String(item.model_type ?? ''),
      t,
      i18n,
    ),
  };

  if (stored) {
    if (i18n.exists(stored)) {
      const translated = String(t(stored, interpolation));
      if (translated && translated !== stored && !translated.includes('{{')) return isolateHashTokens(translated);
    }
    if (stored.includes('{{')) {
      return isolateHashTokens(
        stored
          .replace(/\{\{\s*user\s*\}\}/g, interpolation.user)
          .replace(/\{\{\s*action\s*\}\}/g, interpolation.action)
          .replace(/\{\{\s*model\s*\}\}/g, interpolation.model)
          .trim(),
      );
    }
    return isolateHashTokens(stored);
  }

  if (i18n.exists('activityLog.defaultDescription')) {
    return isolateHashTokens(String(t('activityLog.defaultDescription', interpolation)));
  }
  return isolateHashTokens([interpolation.user, interpolation.action, interpolation.model].filter(Boolean).join(' · ') || 'حدث نظام');
}

function activityVisualMeta(rawAct: string): {
  icon: string;
  tone: 'info' | 'success' | 'warning' | 'danger' | 'neutral';
} {
  const act = rawAct.toLowerCase();
  if (act.includes('delete') || act.includes('refund')) return { icon: 'delete-outline', tone: 'danger' };
  if (act.includes('create') || act.includes('open') || act.includes('completed')) return { icon: 'check-circle', tone: 'success' };
  if (act.includes('login') || act.includes('logout') || act.includes('rbac')) return { icon: 'shield', tone: 'info' };
  if (act.includes('financial') || act.includes('sale') || act.includes('shift') || act.includes('drawer')) return { icon: 'payments', tone: 'info' };
  if (act.includes('update')) return { icon: 'edit', tone: 'neutral' };
  return { icon: 'history', tone: 'info' };
}

export function ActivityLogsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const lx = (ar: string, en: string, fr: string) =>
    lang.startsWith('fr') ? fr : lang.startsWith('en') ? en : ar;
  const toast = useToast();
  const { can } = usePermissions();
  const canView = can('view_activity_logs');
  const canClear = can(['manage_settings', 'access_admin_routes']);

  const [search, setSearch] = useState('');
  const [userId, setUserId] = useState('');
  const [action, setAction] = useState('');
  const [modelType, setModelType] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [perPage, setPerPage] = useState('40');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [rawUsers, setRawUsers] = useState<{ label: string; value: string }[]>([]);

  useEffect(() => {
    if (!canView) return;
    employeesAPI
      .list({ limit: 200 } as never)
      .then((res) => {
        const list = extractArray<{ id?: number | string; name?: string }>(res);
        setRawUsers(
          list
            .filter((u) => u.id != null)
            .map((u) => ({ label: String(u.name ?? u.id), value: String(u.id) })),
        );
      })
      .catch(() => {});
  }, [canView]);

  const userOptions = useMemo(
    () => [{ label: lx('كل المستخدمين', 'All users', 'Tous les utilisateurs'), value: '' }, ...rawUsers],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang, rawUsers],
  );

  const actionOptions = useMemo(
    () => [
      { label: lx('كل الإجراءات', 'All actions', 'Toutes les actions'), value: '' },
      ...ACTIVITY_ACTION_KEYS.map((k) => ({
        label: activityActionLabel(k, t, i18n),
        value: k,
      })),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [i18n, lang, t],
  );

  const modelOptions = useMemo(
    () => [
      { label: lx('كل النماذج', 'All models', 'Tous les modèles'), value: '' },
      ...ACTIVITY_MODEL_KEYS.map((k) => ({
        label: activityModelLabel(k, t, i18n),
        value: k,
      })),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [i18n, lang, t],
  );

  const activeFilterCount = useMemo(
    () =>
      [
        userId,
        action,
        modelType,
        fromDate,
        toDate,
        sortBy !== 'created_at' || sortDir !== 'desc' ? 'sort' : '',
        perPage !== '40' ? 'perPage' : '',
      ].filter(Boolean).length,
    [action, fromDate, modelType, perPage, sortBy, sortDir, toDate, userId],
  );

  const debounced = useDebouncedValue(search);
  const params = useMemo(
    () => ({
      per_page: Number(perPage) || 40,
      sort_by: sortBy,
      sort_dir: sortDir,
      ...(debounced ? { search: debounced } : {}),
      ...(userId ? { user_id: userId } : {}),
      ...(action ? { action } : {}),
      ...(modelType ? { model_type: modelType } : {}),
      ...(fromDate ? { from_date: fromDate } : {}),
      ...(toDate ? { to_date: toDate } : {}),
    }),
    [action, debounced, fromDate, modelType, perPage, sortBy, sortDir, toDate, userId],
  );

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Record<string, unknown>>(
    (p) => (canView ? (activityLogsAPI.getAll(p) as never) : Promise.resolve({ data: [] } as never)),
    params,
  );

  if (!canView) {
    return (
      <ListScreenLayout title={t('nav.activityLogs', { defaultValue: 'سجل النشاط' })} onBack={navigation.goBack}>
        <AppBanner tone="warning" message="تتطلب هذه الشاشة صلاحية عرض سجل النشاط." />
      </ListScreenLayout>
    );
  }

  const handleClearLogs = async () => {
    setClearing(true);
    try {
      await activityLogsAPI.clear();
      toast.success('تم مسح سجل النشاط');
      setClearConfirmOpen(false);
      await refresh();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setClearing(false);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setUserId('');
    setAction('');
    setModelType('');
    setFromDate('');
    setToDate('');
    setSortBy('created_at');
    setSortDir('desc');
    setPerPage('40');
  };

  return (
    <>
      <ListScreenLayout
        title={t('nav.activityLogs', { defaultValue: lx('سجل النشاط', 'Activity Logs', "Journal d'activité") })}
        subtitle={lx(
          'تتبع الإجراءات الإدارية والتشغيلية والمالية عبر النظام',
          'Track administrative, operational, and financial actions across the system',
          'Suivi des actions administratives, opérationnelles et financières',
        )}
        noHeader
        onBack={navigation.goBack}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={lx('بحث في الوصف أو المستخدم...', 'Search description or user...', 'Rechercher par description ou utilisateur...')}
        commandsInlineOnPhone
        onRefresh={refresh}
        refreshing={refreshing}
        filters={
          <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs + 2 }}>
            <AppButton
              title={
                activeFilterCount > 0
                  ? `${lx('الفلاتر', 'Filters', 'Filtres')} (\u2066${numberText(activeFilterCount)}\u2069)`
                  : lx('الفلاتر', 'Filters', 'Filtres')
              }
              variant="secondary"
              size="sm"
              leftIcon="filter-list"
              onPress={() => setFiltersOpen(true)}
            />
            {activeFilterCount > 0 ? (
              <AppButton title={lx('إعادة ضبط', 'Reset', 'Réinitialiser')} variant="ghost" size="sm" onPress={resetFilters} />
            ) : null}
          </View>
        }
        hero={{
          eyebrow: lx('الإدارة والرقابة', 'Administration & Audit', 'Administration & Audit'),
          title: t('nav.activityLogs', { defaultValue: lx('سجل النشاط', 'Activity Logs', "Journal d'activité") }),
          subtitle: lx(
            'مراجعة عمليات الإنشاء والتعديل والحذف وتسجيل الدخول',
            'Review create, update, delete, and sign-in events',
            'Consulter les créations, modifications, suppressions et connexions',
          ),
          stats: [{ label: lx('السجلات المعروضة', 'Displayed logs', 'Entrées affichées'), value: numberText(items.length) }],
          actions: canClear && items.length > 0 ? (
            <HeroActionChip
              label={lx('مسح السجل', 'Clear Log', 'Vider le journal')}
              icon="delete-outline"
              onPress={() => setClearConfirmOpen(true)}
            />
          ) : undefined,
          compact: true,
        }}
      >
        <ResourceList
          data={items}
          loading={loading}
          refreshing={refreshing}
          error={error}
          onRefresh={refresh}
          onEndReached={loadMore}
          emptyTitle="لا توجد سجلات نشاط مطابقة"
          keyExtractor={(item, i) => String(item.id ?? i)}
          renderItem={({ item }) => {
            const values =
              item.new_values && typeof item.new_values === 'object'
                ? (item.new_values as Record<string, unknown>)
                : {};
            const rawAct = typeof values.event === 'string' && values.event ? values.event : asText(item.action, '');
            const act = activityActionLabel(rawAct, t, i18n);
            const mod = activityModelLabel(asText(item.model_type, ''), t, i18n);
            const desc = activityLogDescription(item, t, i18n);
            const visual = activityVisualMeta(rawAct);
            const iconColor =
              visual.tone === 'danger'
                ? c.danger
                : visual.tone === 'success'
                  ? c.success
                  : visual.tone === 'warning'
                    ? c.warning
                    : c.accent;

            return (
              <DenseRow
                leading={
                  <View
                    style={[
                      styles.iconWell,
                      { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
                    ]}
                  >
                    <AppIcon name={visual.icon} size={18} color={iconColor} weight="duotone" />
                  </View>
                }
                primary={desc}
                secondary={[
                  `\u2068${asText(item.user_name ?? (item.user as Record<string, unknown>)?.name, 'النظام')}\u2069`,
                  dateText(asText(item.created_at, '')),
                  mod || null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                status={act ? <AppBadge label={act} tone={visual.tone} /> : undefined}
                onPress={() => item.id != null && navigation.navigate('ActivityLogDetail', { id: Number(item.id) })}
              />
            );
          }}
        />
      </ListScreenLayout>

      <AppBottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={lx('تصفية سجل النشاط', 'Filter Activity Logs', "Filtrer le journal d'activité")}
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title={lx('مسح الفلاتر', 'Clear Filters', 'Effacer les filtres')}
              variant="secondary"
              style={{ flex: 1 }}
              onPress={resetFilters}
            />
            <AppButton title={lx('تطبيق', 'Apply', 'Appliquer')} style={{ flex: 1.4 }} onPress={() => setFiltersOpen(false)} />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppSelect label={lx('المستخدم', 'User', 'Utilisateur')} value={userId} options={userOptions} onChange={setUserId} />
          <AppSelect label={lx('الإجراء', 'Action', 'Action')} value={action} options={actionOptions} onChange={setAction} />
          <AppSelect label={lx('النموذج', 'Model', 'Modèle')} value={modelType} options={modelOptions} onChange={setModelType} />
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <AppSelect
                label={lx('ترتيب حسب', 'Sort by', 'Trier par')}
                value={sortBy}
                options={[
                  { label: lx('التاريخ والوقت', 'Date & time', 'Date et heure'), value: 'created_at' },
                  { label: lx('الإجراء', 'Action', 'Action'), value: 'action' },
                  { label: lx('المستخدم', 'User', 'Utilisateur'), value: 'user' },
                  { label: lx('رقم السجل', 'Log ID', 'ID entrée'), value: 'id' },
                ]}
                onChange={setSortBy}
              />
            </View>
            <View style={{ flex: 1 }}>
              <AppSelect
                label={lx('الاتجاه', 'Direction', 'Ordre')}
                value={sortDir}
                options={[
                  { label: lx('الأحدث / تنازلي', 'Newest / Desc', 'Plus récent / Décroissant'), value: 'desc' },
                  { label: lx('الأقدم / تصاعدي', 'Oldest / Asc', 'Plus ancien / Croissant'), value: 'asc' },
                ]}
                onChange={(v) => setSortDir(v === 'asc' ? 'asc' : 'desc')}
              />
            </View>
          </View>
          <AppSelect
            label={lx('عدد السجلات لكل صفحة', 'Rows per page', 'Entrées par page')}
            value={perPage}
            options={[
              { label: lx('15 سجل', '15 rows', '15 entrées'), value: '15' },
              { label: lx('40 سجل', '40 rows', '40 entrées'), value: '40' },
              { label: lx('100 سجل', '100 rows', '100 entrées'), value: '100' },
            ]}
            onChange={setPerPage}
          />
          <AppDateRangePicker
            fromDate={fromDate}
            toDate={toDate}
            onChangeFrom={setFromDate}
            onChangeTo={setToDate}
            onApplyRange={(from, to) => {
              setFromDate(from);
              setToDate(to);
            }}
          />
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={clearConfirmOpen}
        title={lx('مسح سجل النشاط', 'Clear Activity Log', "Vider le journal d'activité")}
        message={lx(
          'هل أنت متأكد من مسح جميع سجلات النشاط الحالية؟ لا يمكن التراجع عن هذا الإجراء.',
          'Are you sure you want to clear all activity logs? This action cannot be undone.',
          "Voulez-vous vraiment vider toutes les entrées du journal d'activité ? Cette action est irréversible.",
        )}
        confirmLabel={lx('مسح الكل', 'Clear All', 'Tout effacer')}
        loading={clearing}
        onConfirm={() => void handleClearLogs()}
        onCancel={() => setClearConfirmOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  iconWell: {
    width: 38,
    height: 38,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});

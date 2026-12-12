import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  productionOrdersAPI,
  type ProductionOrder,
  type ProductionOrderStatus,
  type ProductionOrderSummary,
} from '@/api/productionOrders';
import { productsAPI } from '@/api/products';
import { ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppIcon, AppSelect } from '@/components/ui';
import { FinancialValue } from '@/components/madar';
import { Text } from '@/components/ui/AppText';
import { AppEmptyState, AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useTabBarBottomInset } from '@/hooks/useTabBarBottomInset';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { hasPermission } from '@/utils/permissions';
import { extractArray, extractPagination } from '@/utils/data';
import { dateText, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { chevronForwardIcon } from '@/utils/rtl';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'ProductionOrders'>;
type StatusFilter = 'all' | ProductionOrderStatus;

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'الكل' },
  { key: 'draft', label: 'مسودة' },
  { key: 'posted', label: 'مرحّل' },
  { key: 'cancelled', label: 'ملغى' },
];

function statusMeta(status: ProductionOrderStatus): { label: string; tone: 'success' | 'danger' | 'warning' } {
  if (status === 'posted') return { label: 'مرحّل', tone: 'success' };
  if (status === 'cancelled') return { label: 'ملغى', tone: 'danger' };
  return { label: 'مسودة', tone: 'warning' };
}

export function ProductionOrdersScreen({ navigation }: { navigation: Nav }) {
  const c = useColors();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const user = useAuthStore((s) => s.user);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const isGlobal = viewMode === 'global';
  const canAct = hasPermission(user, 'manage_inventory') || hasPermission(user, 'manage_products');
  const canCreate = canAct;
  const tabBarInset = useTabBarBottomInset(spacing.sm);

  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 260);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [branchFilter, setBranchFilter] = useState('');
  const [productFilter, setProductFilter] = useState('');
  const [productOptions, setProductOptions] = useState<{ label: string; value: string }[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [rows, setRows] = useState<ProductionOrder[]>([]);
  const [summary, setSummary] = useState<ProductionOrderSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ type: 'post' | 'cancel'; order: ProductionOrder } | null>(null);
  useEffect(() => {
    let alive = true;
    productsAPI
      .getAll({ per_page: 200, include_raw_materials: 1, active: 1 })
      .then((res) => {
        if (!alive) return;
        const rowsList = extractArray<{ id: number; name?: string; product_role?: string; inventory_mode?: string }>(res);
        const eligible = rowsList.filter(
          (p) => p.product_role === 'semi_finished' || p.inventory_mode === 'recipe_product' || p.product_role === 'sellable_product',
        );
        setProductOptions(eligible.map((p) => ({ label: String(p.name ?? `#${p.id}`), value: String(p.id) })));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const [acting, setActing] = useState(false);

  const load = useCallback(
    async (opts: { silent?: boolean; nextPage?: number; append?: boolean } = {}) => {
      const targetPage = opts.nextPage ?? 1;
      if (opts.append) setLoadingMore(true);
      else if (opts.silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await productionOrdersAPI.list({
          page: targetPage,
          per_page: 25,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          search: debouncedQuery.trim() || undefined,
          ...(productFilter ? { product_id: Number(productFilter) } : {}),
          ...(isGlobal && branchFilter ? { branch_id: branchFilter } : {}),
        });
        const nextRows = extractArray<ProductionOrder>(res);
        setRows((prev) => (opts.append ? [...prev, ...nextRows.filter((n) => !prev.some((p) => p.id === n.id))] : nextRows));
        const pag = extractPagination(res);
        setPage(pag?.current_page ?? targetPage);
        setLastPage(pag?.last_page ?? 1);
        if (res?.summary && typeof res.summary === 'object') {
          setSummary(res.summary);
        }
      } catch (err) {
        setError(normalizeApiError(err).message);
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [branchFilter, debouncedQuery, isGlobal, productFilter, statusFilter],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const stats = useMemo(() => {
    const total = summary?.total ?? rows.length;
    const draft = summary?.draft ?? rows.filter((r) => r.status === 'draft').length;
    const posted = summary?.posted ?? rows.filter((r) => r.status === 'posted').length;
    const cancelled =
      (summary as { cancelled?: number } | null)?.cancelled ??
      rows.filter((r) => r.status === 'cancelled').length;
    return [
      { label: 'الكل', value: total },
      { label: 'مسودة', value: draft, tone: 'warning' as const },
      { label: 'مرحّل', value: posted, tone: 'success' as const },
      { label: 'ملغى', value: cancelled, tone: 'danger' as const },
    ];
  }, [summary, rows]);

  const executeConfirm = async () => {
    if (!confirmAction) return;
    setActing(true);
    try {
      if (confirmAction.type === 'post') {
        await productionOrdersAPI.post(confirmAction.order.id);
        toast.success('تم ترحيل أمر التصنيع وتحديث المخزون');
      } else {
        await productionOrdersAPI.cancel(confirmAction.order.id);
        toast.success('تم إلغاء أمر التصنيع');
      }
      setConfirmAction(null);
      await load({ silent: true });
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setActing(false);
    }
  };

  const styles = useMemo(() => createStyles(c), [c]);

  const filtersNode = (
    <View style={{ gap: spacing.sm }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterPills}>
        {STATUS_FILTERS.map((f) => (
          <AppChip
            key={f.key}
            label={f.label}
            active={statusFilter === f.key}
            onPress={() => setStatusFilter(f.key)}
          />
        ))}
      </ScrollView>
      {(isGlobal && branches.length > 1) || productOptions.length > 0 ? (
        <View style={isTablet ? { ...flexRow, gap: spacing.md } : { gap: spacing.sm }}>
          {isGlobal && branches.length > 1 ? (
            <View style={{ flex: 1 }}>
              <AppSelect
                label="الفرع"
                value={branchFilter}
                options={[{ label: 'كل الفروع', value: '' }, ...branches.map((b) => ({ label: b.name, value: String(b.id) }))]}
                onChange={(val) => setBranchFilter(val || '')}
              />
            </View>
          ) : null}
          {productOptions.length > 0 ? (
            <View style={{ flex: 1 }}>
              <AppSelect
                label="المنتج المصنّع"
                value={productFilter}
                options={[{ label: 'كل المنتجات', value: '' }, ...productOptions]}
                onChange={(val) => setProductFilter(val || '')}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  return (
    <>
      <ListScreenLayout
        title="أوامر التصنيع"
        onBack={navigation.goBack}
        onRefresh={() => void load({ silent: true })}
        refreshing={refreshing}
        hero={{
          eyebrow: 'التصنيع والمخزون',
          title: 'أوامر التصنيع والإنتاج',
          subtitle: 'تشغيل وصفات التصنيع، خصم الخامات، وإضافة المنتج النهائي للمخزن.',
          stats,
          compact: true,
          actions: canCreate ? (
            <AppButton
              title="أمر تصنيع جديد"
              leftIcon="add"
              variant="primary"
              size="sm"
              onPress={() => navigation.navigate('ProductionOrderCreate')}
            />
          ) : undefined,
        }}
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="بحث برقم المرجع أو اسم المنتج..."
        filters={filtersNode}
        commandsInlineOnPhone
        fab={
          canCreate
            ? { onPress: () => navigation.navigate('ProductionOrderCreate'), icon: 'add', label: 'أمر تصنيع' }
            : undefined
        }
      >
        {loading && rows.length === 0 ? (
          <AppLoadingState variant="skeleton" skeletonRows={6} />
        ) : error && rows.length === 0 ? (
          <AppErrorState message={error} onRetry={() => void load()} />
        ) : (
          <FlatList
            data={rows}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ gap: spacing.sm, paddingBottom: tabBarInset }}
            showsVerticalScrollIndicator={false}
            onEndReached={() => {
              if (!loading && !loadingMore && page < lastPage) {
                void load({ nextPage: page + 1, append: true });
              }
            }}
            onEndReachedThreshold={0.35}
            ListEmptyComponent={
              <AppEmptyState
                title="لا توجد أوامر تصنيع"
                message={canCreate ? 'أنشئ أمر تصنيع لبدء إنتاج المنتجات والوصفات' : 'اختر فرعاً لإدارة أوامر التصنيع'}
              />
            }
            renderItem={({ item }) => {
              const badge = statusMeta(item.status);
              const isDraft = item.status === 'draft';
              const srcWh = item.warehouse?.name ?? '—';
              const dstWh = item.target_warehouse?.name ?? item.warehouse?.name ?? '—';
              const whText = srcWh === dstWh ? `المخزن: ${srcWh}` : `من ${srcWh} إلى ${dstWh}`;
              return (
                <View style={styles.card}>
                  <Pressable
                    onPress={() => navigation.navigate('ProductionOrderDetail', { id: item.id })}
                    style={({ pressed }) => [styles.cardTop, pressed && { backgroundColor: c.softPrimary }]}
                  >
                    <View
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: radius.lg,
                        backgroundColor: c.softPrimary,
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <AppIcon name="precision-manufacturing" size={20} color={c.accent} weight="duotone" />
                    </View>

                    <View style={styles.cardBody}>
                      <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs + 2, flexWrap: 'wrap' }}>
                        <Text style={styles.title} numberOfLines={1}>
                          {item.product?.name ?? `منتج #${item.product_id}`}
                        </Text>
                        <AppBadge label={`\u2066${item.reference_no}\u2069`} tone="default" />
                      </View>
                      <Text style={styles.metaLine} numberOfLines={1}>
                        {[
                          `الكمية: \u2066${numberText(item.quantity)}\u2069 ${item.product?.unit ?? ''}`.trim(),
                          whText,
                          item.created_at ? dateText(item.created_at) : null,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </Text>
                    </View>

                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <FinancialValue amount={Number(item.total_cost ?? 0)} currency="ج.م" level="value" />
                      <AppBadge label={badge.label} tone={badge.tone} dot />
                    </View>

                    <AppIcon name={chevronForwardIcon()} size={16} color={c.textCaption} />
                  </Pressable>

                  {isDraft && canAct ? (
                    <View style={styles.cardActions}>
                      <AppButton
                        title="ترحيل وتنفيذ"
                        variant="primary"
                        size="sm"
                        leftIcon="check-circle"
                        onPress={() => setConfirmAction({ type: 'post', order: item })}
                      />
                      <AppButton
                        title="إلغاء المسودة"
                        variant="dangerGhost"
                        size="sm"
                        onPress={() => setConfirmAction({ type: 'cancel', order: item })}
                      />
                    </View>
                  ) : null}
                </View>
              );
            }}
          />
        )}
      </ListScreenLayout>

      <ConfirmDialog
        visible={Boolean(confirmAction)}
        title={confirmAction?.type === 'post' ? 'ترحيل أمر التصنيع' : 'إلغاء أمر التصنيع'}
        message={
          confirmAction?.type === 'post'
            ? `سيتم خصم مكونات وصفة «${confirmAction.order.product?.name ?? ''}» من المخزن وإضافة الكمية المصنّعة (${numberText(confirmAction.order.quantity)}).`
            : `هل تريد إلغاء أمر التصنيع ${confirmAction?.order.reference_no ?? ''}؟`
        }
        confirmLabel={confirmAction?.type === 'post' ? 'ترحيل وتنفيذ' : 'إلغاء الأمر'}
        tone={confirmAction?.type === 'cancel' ? 'danger' : 'primary'}
        loading={acting}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => void executeConfirm()}
      />
    </>
  );
}

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    filterPills: {
      gap: spacing.xs,
      paddingVertical: 2,
    },
    filterPill: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surface,
    },
    filterPillActive: {
      borderColor: c.primary,
      backgroundColor: c.softPrimary,
    },
    filterText: {
      fontSize: typography.small,
      fontFamily: fonts.medium,
      color: c.textMuted,
    },
    filterTextActive: {
      color: c.primary,
      fontFamily: fonts.bold,
    },
    card: {
      borderRadius: radius.lg,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      overflow: 'hidden',
    },
    cardTop: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
    },
    cardBody: {
      flex: 1,
      minWidth: 0,
      gap: 4,
    },
    titleRow: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    title: {
      ...textStart,
      flexShrink: 1,
      fontSize: typography.cardTitle,
      fontFamily: fonts.bold,
      color: c.text,
    },
    metaLine: {
      ...textStart,
      fontSize: typography.small,
      fontFamily: fonts.medium,
      color: c.textMuted,
    },
    subLine: {
      ...textStart,
      fontSize: typography.tiny,
      fontFamily: fonts.regular,
      color: c.textCaption,
    },
    cardActions: {
      ...flexRow,
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.md,
      paddingTop: spacing.xs,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.borderSubtle,
    },
    inlineBtn: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.md,
      borderWidth: 1,
    },
    inlineBtnPrimary: {
      borderColor: c.success,
      backgroundColor: c.surfaceMuted,
    },
    inlineBtnDanger: {
      borderColor: c.danger,
      backgroundColor: c.surfaceMuted,
    },
    inlineBtnText: {
      fontSize: typography.small,
      fontFamily: fonts.bold,
    },
  });
}

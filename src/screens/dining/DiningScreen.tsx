import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { AppIcon } from '@/components/ui/AppIcon';
import { branchesManageAPI } from '@/api/branchesManage';
import { diningAPI } from '@/api/dining';
import { DiningTableFormSheet } from '@/components/dining/DiningTableFormSheet';
import { TableReservationsPanel } from '@/components/dining/TableReservationsPanel';
import { AppScreen } from '@/components/layout';
import {
  AppBadge,
  AppButton,
  AppSearchField,
  AppSegmentedControl,
  AppSelect,
  AppText as Text,
} from '@/components/ui';
import { FinancialValue, MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppSkeletonPosCatalog } from '@/components/feedback';
import { useBranchStore } from '@/store/branchStore';
import { useAuthStore } from '@/store/authStore';
import { hasPermission } from '@/utils/permissions';
import { normalizeApiError } from '@/utils/errors';
import { tableStatusColor, tableStatusLabel, tableStatusTone } from '@/utils/diningTableStatus';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { extractArray } from '@/utils/data';
import { numberText } from '@/utils/format';
import type { DiningHall, DiningTable } from '@/types/api';

type TableRow = DiningTable & {
  dining_hall?: { id: string; name: string };
  current_order?: { id: number; total?: number };
  shape?: string | null;
  dining_hall_id?: string | null;
};

type HallRow = DiningHall & {
  description?: string | null;
  is_active?: boolean;
  tables?: TableRow[];
};

type DiningTab = 'halls' | 'reservations';
type TableStatusFilter = 'all' | 'available' | 'occupied' | 'reserved' | 'closed';

export function DiningScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const gridCols = width >= 1180 ? 4 : width >= 820 ? 3 : 2;
  const tileBasis = gridCols === 4 ? '23.5%' : gridCols === 3 ? '31.8%' : '48%';
  const tileMaxWidth = gridCols >= 3 ? 320 : undefined;
  const viewMode = useBranchStore((s) => s.viewMode);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, 'manage_dining');

  const [branches, setBranches] = useState<{ label: string; value: string }[]>([]);
  const [formBranchId, setFormBranchId] = useState<string>('');
  const effectiveBranchId = viewMode === 'global' ? formBranchId : activeBranch?.id ?? '';

  useEffect(() => {
    if (viewMode !== 'global') return;
    branchesManageAPI
      .list({ per_page: 100 } as never)
      .then((res) => {
        const list = extractArray<{ id: string; name: string }>(res);
        setBranches(list.map((b) => ({ label: b.name, value: String(b.id) })));
        if (!formBranchId && list[0]?.id) setFormBranchId(String(list[0].id));
      })
      .catch(() => {});
  }, [formBranchId, viewMode]);

  const [tab, setTab] = useState<DiningTab>('halls');
  const [halls, setHalls] = useState<HallRow[]>([]);
  const [tables, setTables] = useState<TableRow[]>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<TableStatusFilter>('all');
  const [hallActiveFilter, setHallActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [tableModalHallId, setTableModalHallId] = useState<string | null>(null);
  const [editingTable, setEditingTable] = useState<TableRow | null>(null);

  const load = useCallback(async () => {
    if (!effectiveBranchId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [hallsRes, tablesRes] = await Promise.all([
        diningAPI.listHalls(effectiveBranchId),
        diningAPI.listTablesForBranch(effectiveBranchId),
      ]);
      const hallRows = extractArray<HallRow>(hallsRes);
      const tblData = tablesRes.data as { tables?: TableRow[]; status_counts?: Record<string, number> };
      const tblRows = Array.isArray(tblData?.tables) ? tblData.tables : [];
      setHalls(hallRows);
      setTables(tblRows);
      setStatusCounts(tblData?.status_counts ?? {});
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [effectiveBranchId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const mergedHalls = useMemo(() => {
    const tablesByHall = new Map<string, TableRow[]>();
    for (const tbl of tables) {
      const hallId = String(tbl.dining_hall?.id ?? tbl.dining_hall_id ?? '');
      if (!tablesByHall.has(hallId)) tablesByHall.set(hallId, []);
      tablesByHall.get(hallId)!.push(tbl);
    }
    const baseHalls: HallRow[] =
      halls.length > 0
        ? halls.map((h) => ({
            ...h,
            tables: tablesByHall.get(String(h.id)) ?? h.tables ?? [],
          }))
        : Array.from(tablesByHall.entries()).map(([id, tbls]) => ({
            id: id || 'uncategorized',
            name: tbls[0]?.dining_hall?.name ?? 'غير مصنف',
            is_active: true,
            tables: tbls,
          }));

    const q = searchQuery.trim().toLowerCase();
    return baseHalls
      .filter((h) => {
        if (hallActiveFilter === 'active' && h.is_active === false) return false;
        if (hallActiveFilter === 'inactive' && h.is_active !== false) return false;
        if (!q) return true;
        const hallMatch =
          h.name.toLowerCase().includes(q) || String(h.description ?? '').toLowerCase().includes(q);
        const tblMatch = (h.tables ?? []).some(
          (t) =>
            String(t.name ?? '').toLowerCase().includes(q) ||
            String(t.number ?? '').toLowerCase().includes(q),
        );
        return hallMatch || tblMatch;
      })
      .map((h) => {
        const filteredTables = (h.tables ?? []).filter((t) => {
          if (statusFilter !== 'all' && t.status !== statusFilter) return false;
          if (!q) return true;
          const hallMatchesOnly =
            h.name.toLowerCase().includes(q) || String(h.description ?? '').toLowerCase().includes(q);
          if (hallMatchesOnly) return true;
          return (
            String(t.name ?? '').toLowerCase().includes(q) ||
            String(t.number ?? '').toLowerCase().includes(q)
          );
        });
        return { ...h, tables: filteredTables };
      });
  }, [halls, tables, searchQuery, statusFilter, hallActiveFilter]);

  const counts = useMemo(
    () => ({
      all: tables.length,
      available: statusCounts.available ?? tables.filter((t) => t.status === 'available').length,
      occupied: statusCounts.occupied ?? tables.filter((t) => t.status === 'occupied').length,
      reserved: statusCounts.reserved ?? tables.filter((t) => t.status === 'reserved').length,
      closed: statusCounts.closed ?? tables.filter((t) => t.status === 'closed').length,
    }),
    [statusCounts, tables],
  );

  const openCreateTable = (hallId: string) => {
    setEditingTable(null);
    setTableModalHallId(hallId);
    setTableModalOpen(true);
  };

  const openEditTable = (table: TableRow) => {
    setEditingTable(table);
    setTableModalHallId(String(table.dining_hall?.id ?? table.dining_hall_id ?? ''));
    setTableModalOpen(true);
  };

  const styles = useMemo(
    () =>
      StyleSheet.create({
        actionsRow: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
        filterSurface: { gap: spacing.sm, marginBottom: spacing.md },
        chipRow: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
        chip: {
          ...flexRow,
          alignItems: 'center',
          gap: 6,
          paddingHorizontal: spacing.sm,
          paddingVertical: 6,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.surface,
        },
        chipActive: {
          borderColor: c.primary,
          backgroundColor: c.primary,
        },
        dot: { width: 8, height: 8, borderRadius: 4 },
        chipText: { fontSize: typography.caption, fontFamily: fonts.bold, color: c.text },
        hallHeaderActions: { ...flexRow, alignItems: 'center', gap: spacing.xs },
        hallActionBtn: {
          ...flexRow,
          alignItems: 'center',
          gap: 4,
          paddingHorizontal: spacing.sm,
          paddingVertical: 4,
          borderRadius: radius.sm,
          borderWidth: 1,
          borderColor: c.borderSubtle,
          backgroundColor: c.surface,
        },
        grid: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
        statsGrid: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
        statItem: { flex: 1, minWidth: 130 },
        tableTile: {
          minWidth: 145,
          borderWidth: 1,
          borderStartWidth: 4,
          borderRadius: radius.lg,
          padding: spacing.md,
          gap: 6,
          alignItems: 'flex-start',
        },
        tileTop: { ...flexRow, justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: spacing.xs },
        tableName: { ...textStart, fontFamily: fonts.bold, fontSize: typography.body, flex: 1 },
        tileFooter: { ...flexRow, justifyContent: 'space-between', alignItems: 'center', width: '100%', marginTop: 2 },
      }),
    [c],
  );

  return (
    <AppScreen
      title="القاعات والطاولات"
      subtitle="إدارة القاعات والطاولات والحجوزات"
      refreshing={loading}
      onRefresh={load}
      headerRight={
        <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
          <AppButton title="وضع النادل" size="sm" onPress={() => navigation.navigate('WaiterPos')} />
          {canManage && effectiveBranchId ? (
            <AppButton
              title="+ قاعة جديدة"
              size="sm"
              variant="secondary"
              onPress={() => navigation.navigate('DiningHallForm', { branchId: effectiveBranchId })}
            />
          ) : null}
          {Boolean(searchQuery.trim() || statusFilter !== 'all' || hallActiveFilter !== 'all') ? (
            <AppButton
              title="مسح الفلاتر"
              size="sm"
              variant="secondary"
              onPress={() => {
                setSearchQuery('');
                setStatusFilter('all');
                setHallActiveFilter('all');
              }}
            />
          ) : null}
        </View>
      }
    >
      {viewMode === 'global' && branches.length > 0 ? (
        <View style={{ marginBottom: spacing.md }}>
          <AppSelect
            label="فرع القاعات والطاولات"
            value={formBranchId}
            onChange={setFormBranchId}
            options={branches}
          />
        </View>
      ) : null}

      {!effectiveBranchId ? <AppEmptyState title="اختر فرعاً أولاً" /> : null}

      {effectiveBranchId ? (
        <View style={{ marginBottom: spacing.md }}>
          <AppSegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              { label: 'القاعات والطاولات', value: 'halls' },
              { label: 'الحجوزات', value: 'reservations' },
            ]}
          />
        </View>
      ) : null}

      {effectiveBranchId && tab === 'reservations' ? (
        <TableReservationsPanel
          branchId={effectiveBranchId}
          halls={mergedHalls}
          canManage={canManage}
          onTablesChanged={() => void load()}
        />
      ) : null}

      {effectiveBranchId && tab === 'halls' ? (
        <>
          <View style={styles.statsGrid}>
            <View style={styles.statItem}>
              <MetricBlock label="إجمالي الطاولات" value={numberText(counts.all)} level="B" icon="table-restaurant" />
            </View>
            <View style={styles.statItem}>
              <MetricBlock label="متاحة الآن" value={numberText(counts.available)} level="B" tone="positive" icon="check-circle" />
            </View>
            <View style={styles.statItem}>
              <MetricBlock label="مشغولة" value={numberText(counts.occupied)} level="B" tone={counts.occupied > 0 ? 'negative' : 'neutral'} icon="restaurant" />
            </View>
            <View style={styles.statItem}>
              <MetricBlock label="محجوزة" value={numberText(counts.reserved)} level="B" tone={counts.reserved > 0 ? 'warning' : 'neutral'} icon="event" />
            </View>
          </View>

          <MadarSurface style={styles.filterSurface}>
            <AppSearchField
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="بحث باسم القاعة أو رقم/اسم الطاولة..."
              compact
            />
            <View style={styles.chipRow}>
              {(
                [
                  { key: 'all', label: `الكل (${counts.all})`, dot: null },
                  { key: 'available', label: `${tableStatusLabel('available')} (${counts.available})`, dot: 'available' },
                  { key: 'occupied', label: `${tableStatusLabel('occupied')} (${counts.occupied})`, dot: 'occupied' },
                  { key: 'reserved', label: `${tableStatusLabel('reserved')} (${counts.reserved})`, dot: 'reserved' },
                  { key: 'closed', label: `${tableStatusLabel('closed')} (${counts.closed})`, dot: 'closed' },
                ] as const
              ).map((item) => {
                const active = statusFilter === item.key;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => setStatusFilter(item.key)}
                    style={[styles.chip, active && styles.chipActive]}
                    accessibilityRole="button"
                  >
                    {item.dot ? (
                      <View style={[styles.dot, { backgroundColor: tableStatusColor(c, item.dot) }]} />
                    ) : null}
                    <Text style={[styles.chipText, active && { color: c.primaryForeground }]}>{item.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.chipRow}>
              {(
                [
                  { key: 'all', label: 'كل القاعات' },
                  { key: 'active', label: 'نشطة' },
                  { key: 'inactive', label: 'غير نشطة' },
                ] as const
              ).map((item) => {
                const active = hallActiveFilter === item.key;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => setHallActiveFilter(item.key)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && { color: c.primaryForeground }]}>{item.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </MadarSurface>

          {loading ? <AppSkeletonPosCatalog columns={3} count={6} /> : null}
          {error ? <AppErrorState message={error} onRetry={load} /> : null}

          {!loading && !error ? (
            mergedHalls.length === 0 ? (
              <AppEmptyState
                title="لا توجد قاعات أو طاولات"
                message={canManage ? 'أضف قاعة جديدة ثم أضف الطاولات إليها.' : 'لا توجد طاولات مطابقة للبحث.'}
              />
            ) : (
              mergedHalls.map((hall) => (
                <MadarSection
                  key={String(hall.id)}
                  title={`${hall.name}${hall.is_active === false ? ' (معطلة)' : ''}`}
                  action={
                    canManage ? (
                      <View style={styles.hallHeaderActions}>
                        <Pressable
                          onPress={() => openCreateTable(String(hall.id))}
                          style={styles.hallActionBtn}
                          accessibilityRole="button"
                        >
                          <AppIcon name="add" size={14} color={c.accent} weight="bold" />
                          <Text style={{ fontSize: typography.tiny, fontFamily: fonts.bold, color: c.accent }}>طاولة</Text>
                        </Pressable>
                        <Pressable
                          onPress={() =>
                            navigation.navigate('DiningHallForm', {
                              id: String(hall.id),
                              name: hall.name,
                            })
                          }
                          style={styles.hallActionBtn}
                          accessibilityRole="button"
                        >
                          <AppIcon name="edit" size={14} color={c.textMuted} />
                          <Text style={{ fontSize: typography.tiny, fontFamily: fonts.bold, color: c.textMuted }}>تعديل</Text>
                        </Pressable>
                      </View>
                    ) : undefined
                  }
                >
                  {(hall.tables ?? []).length === 0 ? (
                    <MadarSurface>
                      <Text style={{ ...textStart, fontSize: typography.small, color: c.textMuted }}>
                        لا توجد طاولات في هذه القاعة ضمن التصفيّة الحالية.
                      </Text>
                    </MadarSurface>
                  ) : (
                    <View style={styles.grid}>
                      {((hall.tables ?? []) as TableRow[]).map((table) => (
                        <Pressable
                          key={table.id}
                          onPress={() =>
                            navigation.navigate('DiningTableOrder', {
                              tableId: table.id,
                              tableName: table.name ?? String(table.number ?? table.id),
                            })
                          }
                          style={({ pressed }) => [
                            styles.tableTile,
                            {
                              width: tileBasis,
                              maxWidth: tileMaxWidth,
                              borderColor: c.borderSubtle,
                              borderStartColor: tableStatusColor(c, table.status),
                              backgroundColor: c.surface,
                              opacity: pressed ? 0.92 : 1,
                            },
                          ]}
                        >
                          <View style={styles.tileTop}>
                            <Text style={[styles.tableName, { color: c.text }]} numberOfLines={1}>
                              {table.name || `طاولة ${table.number ?? table.id}`}
                            </Text>
                            {canManage ? (
                              <Pressable
                                onPress={(e) => {
                                  e.stopPropagation();
                                  openEditTable(table);
                                }}
                                hitSlop={8}
                                accessibilityRole="button"
                                accessibilityLabel={`إعدادات ${table.name}`}
                              >
                                <AppIcon name="more-horiz" size={18} color={c.textCaption} weight="bold" />
                              </Pressable>
                            ) : null}
                          </View>
                          <View style={styles.tileFooter}>
                            <AppBadge label={tableStatusLabel(table.status)} tone={tableStatusTone(table.status)} dot />
                            <View style={{ ...flexRow, alignItems: 'center', gap: 4 }}>
                              <AppIcon name="people-outline" size={13} color={c.textMuted} />
                              <Text style={{ fontSize: typography.tiny, color: c.textMuted, fontFamily: fonts.medium }}>
                                {table.capacity ?? '—'}{table.number ? ` · \u2066#${table.number}\u2069` : ''}
                              </Text>
                            </View>
                          </View>
                          {table.current_order ? (
                            <View style={[styles.tileFooter, { paddingTop: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.borderSubtle }]}>
                              <Text style={{ fontSize: typography.tiny, color: c.accent, fontFamily: fonts.bold }}>
                                {`طلب \u2066#${table.current_order.id}\u2069`}
                              </Text>
                              {table.current_order.total != null ? (
                                <FinancialValue amount={table.current_order.total} currency="ج.م" level="inline" />
                              ) : null}
                            </View>
                          ) : null}
                        </Pressable>
                      ))}
                    </View>
                  )}
                </MadarSection>
              ))
            )
          ) : null}
        </>
      ) : null}

      <DiningTableFormSheet
        visible={tableModalOpen}
        hallId={tableModalHallId}
        halls={halls}
        editingTable={editingTable}
        onClose={() => setTableModalOpen(false)}
        onSaved={() => void load()}
      />
    </AppScreen>
  );
}

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { branchesManageAPI } from '@/api/branchesManage';
import { ListScreenLayout } from '@/components/layout';
import { ConfirmDialog } from '@/components/feedback';
import { AppButton, AppIcon, AppSelect, AppSwipeRow } from '@/components/ui';
import { DenseRow } from '@/components/madar';
import { AppBadge } from '@/components/ui/AppBadge';
import { ResourceList } from '@/components/lists';
import { useAuthStore } from '@/store/authStore';
import { useColors } from '@/hooks/useColors';
import { hasPermission } from '@/utils/permissions';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { asText } from '@/utils/format';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import type { BranchManageRow } from '@/types/branches';
import type { SelectOption } from '@/components/ui/AppSelect';

const STATUS_FILTER_OPTS: SelectOption[] = [
  { label: 'كل الحالات', value: 'all' },
  { label: 'نشط', value: 'active' },
  { label: 'غير نشط', value: 'inactive' },
];

const SORT_OPTS: SelectOption[] = [
  { label: 'الاسم (أ-ي)', value: 'name_asc' },
  { label: 'الاسم (ي-أ)', value: 'name_desc' },
  { label: 'الكود (أ-ي)', value: 'code_asc' },
  { label: 'الحالة', value: 'status' },
];

export function BranchesListScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, 'manage_branches');

  const [items, setItems] = useState<BranchManageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('name_asc');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await branchesManageAPI.list({ per_page: 200 } as never);
      setItems(extractArray<BranchManageRow>(res));
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    let rows = [...items];
    if (statusFilter !== 'all') {
      rows = rows.filter((b) => b.status === statusFilter);
    }
    const q = search.trim().toLowerCase();
    if (q) {
      rows = rows.filter(
        (b) =>
          b.name.toLowerCase().includes(q) ||
          b.code.toLowerCase().includes(q) ||
          (b.location ?? '').toLowerCase().includes(q) ||
          (b.address ?? '').toLowerCase().includes(q) ||
          (b.default_warehouse?.name ?? '').toLowerCase().includes(q) ||
          (b.default_vault?.name ?? '').toLowerCase().includes(q),
      );
    }
    rows.sort((a, b) => {
      if (sortBy === 'name_desc') return (b.name || '').localeCompare(a.name || '');
      if (sortBy === 'code_asc') return (a.code || '').localeCompare(b.code || '');
      if (sortBy === 'status') {
        if (a.status === b.status) return (a.name || '').localeCompare(b.name || '');
        return a.status === 'active' ? -1 : 1;
      }
      return (a.name || '').localeCompare(b.name || '');
    });
    return rows;
  }, [items, search, statusFilter, sortBy]);

  const activeBranchesCount = useMemo(
    () => items.filter((b) => b.status !== 'inactive').length,
    [items],
  );

  const toggleStatus = async (branch: BranchManageRow) => {
    if (!canManage) return;
    const next = branch.status === 'active' ? 'inactive' : 'active';
    setBusy(true);
    try {
      await branchesManageAPI.updateStatus(branch.id, next);
      await load(true);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteId || !canManage) return;
    setBusy(true);
    try {
      await branchesManageAPI.delete(deleteId);
      setDeleteId(null);
      await load(true);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ListScreenLayout
      title="إدارة الفروع"
      subtitle={canManage ? 'إدارة الفروع والمخازن والخزائن' : 'عرض الفروع فقط'}
      onBack={navigation.canGoBack?.() ? navigation.goBack : undefined}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="اسم، كود، موقع، مخزن…"
      onRefresh={() => void load(true)}
      refreshing={refreshing}
      fab={canManage ? { onPress: () => navigation.navigate('BranchForm', {}), label: 'فرع جديد' } : undefined}
      filters={
        <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm, alignItems: 'flex-end' }}>
          <View style={{ minWidth: 150, flex: 1 }}>
            <AppSelect label="الحالة" value={statusFilter} options={STATUS_FILTER_OPTS} onChange={setStatusFilter} />
          </View>
          <View style={{ minWidth: 150, flex: 1 }}>
            <AppSelect label="الترتيب" value={sortBy} options={SORT_OPTS} onChange={setSortBy} />
          </View>
          {(statusFilter !== 'all' || search.trim() !== '' || sortBy !== 'name_asc') ? (
            <AppButton
              title="إعادة ضبط"
              variant="secondary"
              size="sm"
              onPress={() => {
                setSearch('');
                setStatusFilter('all');
                setSortBy('name_asc');
              }}
            />
          ) : null}
        </View>
      }
      hero={{
        eyebrow: 'الإعدادات',
        title: 'إدارة الفروع',
        subtitle: canManage ? 'إدارة الفروع والمخازن والخزائن' : 'عرض الفروع فقط',
        stats: [
          { label: 'الفروع', value: filtered.length },
          { label: 'النشطة', value: activeBranchesCount, tone: 'success' },
        ],
        compact: true,
      }}
    >
      <ResourceList
        data={filtered as unknown as Record<string, unknown>[]}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={() => void load(true)}
        emptyTitle="لا فروع مطابقة"
        emptyCtaLabel={canManage ? 'فرع جديد' : undefined}
        onEmptyCta={canManage ? () => navigation.navigate('BranchForm', {}) : undefined}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => {
          const row = item as unknown as BranchManageRow;
          const inactive = row.status === 'inactive';
          const isMulti = row.register_mode === 'multi_register';
          const linkedMeta = [
            row.default_warehouse?.name ? `المخزن: \u2068${row.default_warehouse.name}\u2069` : null,
            row.default_vault?.name ? `الخزينة: \u2068${row.default_vault.name}\u2069` : null,
          ]
            .filter(Boolean)
            .join(' · ');

          const card = (
            <DenseRow
              leading={
                <View
                  style={[
                    styles.iconWell,
                    {
                      backgroundColor: row.is_main ? c.softPrimary : c.surfaceMuted,
                      borderColor: row.is_main ? c.softPrimaryBorder : c.borderSubtle,
                    },
                  ]}
                >
                  <AppIcon
                    name="store"
                    size={18}
                    color={inactive ? c.textMuted : c.accent}
                    weight="duotone"
                  />
                </View>
              }
              primary={`\u2068${asText(row.name, 'فرع')}\u2069`}
              secondary={`\u2066${asText(row.code)}\u2069${row.location ? ` · \u2068${row.location}\u2069` : ''}`}
              meta={linkedMeta || undefined}
              status={
                <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
                  {row.is_main ? <AppBadge label="رئيسي" tone="info" /> : null}
                  <AppBadge label={isMulti ? 'أدراج متعددة' : 'درج مشترك'} tone={isMulti ? 'info' : 'neutral'} />
                  <AppBadge label={inactive ? 'غير نشط' : 'نشط'} tone={inactive ? 'warning' : 'success'} dot />
                </View>
              }
              onPress={() => navigation.navigate('BranchDetail', { id: String(row.id) })}
            />
          );
          if (!canManage) return card;
          const swipeActions = [
            { label: 'تعديل', icon: 'edit' as const, onPress: () => navigation.navigate('BranchForm', { id: String(row.id) }) },
            { label: inactive ? 'تفعيل' : 'تعطيل', icon: (inactive ? 'toggle-off' : 'toggle-on') as 'toggle-off' | 'toggle-on', onPress: () => void toggleStatus(row) },
            ...(!row.is_main ? [{ label: 'حذف', icon: 'delete' as const, tone: 'danger' as const, onPress: () => setDeleteId(String(row.id)) }] : []),
          ];
          return <AppSwipeRow rightActions={swipeActions}>{card}</AppSwipeRow>;
        }}
      />

      <ConfirmDialog
        visible={!!deleteId}
        title="حذف الفرع"
        message="هل أنت متأكد من حذف هذا الفرع؟"
        confirmLabel="حذف"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteId(null)}
        loading={busy}
      />
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  iconWell: {
    width: 40,
    height: 40,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});

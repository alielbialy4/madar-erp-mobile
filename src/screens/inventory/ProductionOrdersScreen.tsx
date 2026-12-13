import React, { useCallback, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { productionOrdersAPI, type ProductionOrderRecord } from '@/api/productionOrders';
import { docRowMeta, docRowSubtitle, docRowTitle, ResourceListScreen } from '@/components/inventory/ResourceListScreen';
import { AppBadge, AppButton } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { MadarSurface } from '@/components/madar';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { spacing } from '@/constants/spacing';
import type { MoreStackParamList } from '@/types/navigation';
import { normalizeApiError } from '@/utils/errors';
import { inventoryStatusLabel } from '@/utils/inventoryLabels';
import { hasPermission } from '@/utils/permissions';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'ProductionOrders'>;

export function ProductionOrdersScreen({ navigation }: { navigation: Nav }) {
  const c = useColors();
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, ['manage_inventory', 'manage_products']);

  const [selected, setSelected] = useState<ProductionOrderRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const openDetail = useCallback(async (row: Record<string, unknown>) => {
    setActionError(null);
    const id = String(row.id);
    setSelected(row as unknown as ProductionOrderRecord);
    try {
      const res = await productionOrdersAPI.getById(id);
      if (res.data) setSelected(res.data);
    } catch {
      // Keep summary row if detail fetch fails
    }
  }, []);

  const handleAction = useCallback(async (kind: 'post' | 'cancel') => {
    if (!selected?.id) return;
    setBusy(true);
    setActionError(null);
    try {
      const res =
        kind === 'post'
          ? await productionOrdersAPI.postOrder(String(selected.id))
          : await productionOrdersAPI.cancelOrder(String(selected.id));
      if (res.data) setSelected(res.data);
      setRefreshNonce((n) => n + 1);
      setSelected(null);
    } catch (err) {
      setActionError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  }, [selected]);

  return (
    <View style={{ flex: 1 }}>
      <ResourceListScreen
        key={refreshNonce}
        title="أوامر الإنتاج"
        subtitle="تصنيع المنتجات التامة من المكونات الخام وتحديث المخزون."
        searchEnabled
        loader={(params) => productionOrdersAPI.list(params)}
        onBack={navigation.goBack}
        onItemPress={openDetail}
        mapRow={(row) => ({
          title: docRowTitle(row, 'أمر إنتاج'),
          subtitle: docRowSubtitle(row),
          meta: docRowMeta(row),
          badgeLabel: inventoryStatusLabel(row.status_label_ar ?? row.status),
          icon: 'precision-manufacturing',
        })}
        emptyTitle="لا توجد أوامر إنتاج"
      />

      <Modal visible={Boolean(selected)} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
        <Pressable style={styles.backdrop} onPress={() => !busy && setSelected(null)}>
          <Pressable style={[styles.sheet, { backgroundColor: c.surface, borderColor: c.border }]} onPress={() => {}}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: c.text }]}>
                {selected?.reference_number || `أمر إنتاج #${selected?.id ?? ''}`}
              </Text>
              <AppBadge label={inventoryStatusLabel(selected?.status_label_ar ?? selected?.status)} />
            </View>

            <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: spacing.sm }}>
              <MadarSurface style={styles.metaCard}>
                <Text style={[styles.metaLine, { color: c.text }]}>
                  المنتج: {selected?.product?.name_ar || selected?.product?.name || '—'}
                </Text>
                <Text style={[styles.metaLine, { color: c.textMuted }]}>
                  المستودع: {selected?.warehouse?.name || '—'}
                </Text>
                <Text style={[styles.metaLine, { color: c.textMuted }]}>
                  الكمية: {Number(selected?.quantity ?? 0)}
                </Text>
                {selected?.total_cost != null ? (
                  <Text style={[styles.metaLine, { color: c.textMuted }]}>
                    التكلفة الإجمالية: {Number(selected.total_cost).toFixed(2)}
                  </Text>
                ) : null}
                {selected?.notes ? (
                  <Text style={[styles.metaLine, { color: c.textMuted }]}>ملاحظات: {selected.notes}</Text>
                ) : null}
              </MadarSurface>

              {selected?.items && selected.items.length > 0 ? (
                <MadarSurface style={styles.metaCard}>
                  <Text style={[styles.sectionTitle, { color: c.text }]}>المكونات الخام</Text>
                  {selected.items.map((item, idx) => (
                    <View key={item.id || idx} style={styles.itemRow}>
                      <Text style={{ color: c.text, flex: 1 }}>
                        {item.raw_material?.name_ar || item.raw_material?.name || `#${item.raw_material_id ?? idx + 1}`}
                      </Text>
                      <Text style={{ color: c.textMuted }}>{Number(item.quantity ?? 0)}</Text>
                    </View>
                  ))}
                </MadarSurface>
              ) : null}

              {actionError ? <Text style={{ color: c.danger, fontSize: 13 }}>{actionError}</Text> : null}
            </ScrollView>

            <View style={styles.actions}>
              {canManage && selected?.status === 'draft' ? (
                <>
                  <AppButton
                    title="اعتماد وترحيل"
                    onPress={() => handleAction('post')}
                    loading={busy}
                    style={{ flex: 1 }}
                  />
                  <AppButton
                    title="إلغاء الأمر"
                    variant="danger"
                    onPress={() => handleAction('cancel')}
                    loading={busy}
                    style={{ flex: 1 }}
                  />
                </>
              ) : null}
              <AppButton title="إغلاق" variant="outline" onPress={() => setSelected(null)} disabled={busy} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 22, 50, 0.52)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  sheet: {
    borderRadius: 16,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sheetTitle: { fontSize: 18, fontWeight: '700' },
  metaCard: { padding: spacing.md, gap: spacing.xs },
  metaLine: { fontSize: 14 },
  sectionTitle: { fontSize: 14, fontWeight: '700', marginBottom: spacing.xs },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  actions: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' },
});

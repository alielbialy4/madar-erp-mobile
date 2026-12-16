import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBanner } from '@/components/feedback';
import { AppBadge, AppButton, AppInput, AppSelect, AppText as Text } from '@/components/ui';
import { DenseRow, MadarSurface } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import { productsAPI } from '@/api/products';
import { salesChannelsAPI, type SalesChannelSettingsRow } from '@/api/salesChannels';
import { useBranchStore } from '@/store/branchStore';
import { usePermissions } from '@/hooks/usePermissions';
import { emitDomainInvalidation } from '@/services/cache/domainInvalidation';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { asText } from '@/utils/format';
import { spacing } from '@/constants/spacing';
import type { Product } from '@/types/api';

type Draft = {
  is_enabled: boolean;
  markup_percent: string;
  rounding_increment: string;
  rounding_mode: 'nearest' | 'up' | 'down';
  requires_external_reference: boolean;
  delivery_responsibility: 'platform' | 'restaurant' | 'none';
};

const emptyDraft = (): Draft => ({
  is_enabled: false,
  markup_percent: '0',
  rounding_increment: '0',
  rounding_mode: 'nearest',
  requires_external_reference: false,
  delivery_responsibility: 'platform',
});

export function SalesChannelsScreen({ navigation }: { navigation: any }) {
  const { can, hasFeature } = usePermissions();
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const allowed = can('manage_sales_channels') && hasFeature('sales_channels');

  const [channels, setChannels] = useState<SalesChannelSettingsRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<SalesChannelSettingsRow | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [busy, setBusy] = useState(false);
  const [priceProductId, setPriceProductId] = useState('');
  const [priceValue, setPriceValue] = useState('');
  const [products, setProducts] = useState<Product[]>([]);

  const branchId = viewMode === 'branch' ? activeBranch?.id : undefined;

  const productOptions = useMemo(
    () =>
      products.map((p) => ({
        label: `${p.name}${p.barcode ? ` (${p.barcode})` : ''} · #${p.id}`,
        value: String(p.id),
      })),
    [products],
  );

  const load = useCallback(async () => {
    if (!can('manage_sales_channels')) return;
    setLoading(true);
    setError(null);
    try {
      const [settingsRes, productsRes] = await Promise.all([
        salesChannelsAPI.getSettings(branchId),
        productsAPI.getAll({
          per_page: 200,
          page: 1,
          active: 1,
          ...(branchId ? { branch_id: branchId } : {}),
        }),
      ]);
      setChannels(settingsRes?.channels ?? []);
      setProducts(extractArray<Product>(productsRes));
    } catch (err) {
      setError(normalizeApiError(err).message);
      setChannels([]);
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [branchId, can]);

  useEffect(() => {
    void load();
  }, [load]);

  const openEdit = (row: SalesChannelSettingsRow) => {
    const settings = row.branch_settings;
    setEdit(row);
    setPriceProductId('');
    setPriceValue('');
    setDraft({
      is_enabled: settings?.is_enabled ?? false,
      markup_percent: String(settings?.markup_percent ?? 0),
      rounding_increment: String(settings?.rounding_increment ?? 0),
      rounding_mode: settings?.rounding_mode ?? 'nearest',
      requires_external_reference: settings?.requires_external_reference ?? false,
      delivery_responsibility: settings?.delivery_responsibility ?? 'platform',
    });
  };

  const saveProductPrice = async () => {
    if (!edit) return;
    const productId = Number(priceProductId);
    const price = Number(priceValue);
    if (!Number.isFinite(productId) || productId <= 0 || !Number.isFinite(price) || price < 0) {
      setError('معرّف المنتج والسعر مطلوبان بقيم صحيحة.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await salesChannelsAPI.setProductPrice(edit.id, productId, price, branchId);
      emitDomainInvalidation('branches', 'products', 'sales');
      setPriceProductId('');
      setPriceValue('');
      await load();
      const refreshed = (await salesChannelsAPI.getSettings(branchId)).channels.find((c) => c.id === edit.id);
      if (refreshed) setEdit(refreshed);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const clearProductPrice = async (productId: number) => {
    if (!edit) return;
    setBusy(true);
    setError(null);
    try {
      await salesChannelsAPI.clearProductPrice(edit.id, productId, branchId);
      emitDomainInvalidation('branches', 'products', 'sales');
      await load();
      const refreshed = (await salesChannelsAPI.getSettings(branchId)).channels.find((c) => c.id === edit.id);
      if (refreshed) setEdit(refreshed);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const saveSettings = async () => {
    if (!edit) return;
    setBusy(true);
    setError(null);
    try {
      await salesChannelsAPI.updateSettings(
        edit.id,
        {
          is_enabled: draft.is_enabled,
          markup_percent: Number(draft.markup_percent) || 0,
          rounding_increment: Number(draft.rounding_increment) || 0,
          rounding_mode: draft.rounding_mode,
          requires_external_reference: draft.requires_external_reference,
          delivery_responsibility: draft.delivery_responsibility,
        },
        branchId,
      );
      emitDomainInvalidation('branches', 'sales');
      setEdit(null);
      await load();
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const createChannel = async () => {
    if (!newName.trim() || !newSlug.trim()) {
      setError('الاسم والمعرّف مطلوبان');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await salesChannelsAPI.create(
        {
          name: newName.trim(),
          slug: newSlug.trim(),
          is_enabled: true,
          markup_percent: 0,
          rounding_increment: 0,
          rounding_mode: 'nearest',
          requires_external_reference: false,
          delivery_responsibility: 'platform',
        },
        branchId,
      );
      setCreateOpen(false);
      setNewName('');
      setNewSlug('');
      emitDomainInvalidation('branches', 'sales');
      await load();
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  if (!allowed) {
    return (
      <ListScreenLayout title="قنوات البيع" onBack={navigation.goBack}>
        <AppBanner tone="warning" message="تتطلب هذه الشاشة صلاحية manage_sales_channels وميزة sales_channels." />
      </ListScreenLayout>
    );
  }

  if (viewMode !== 'branch' || !activeBranch?.id) {
    return (
      <ListScreenLayout title="قنوات البيع" onBack={navigation.goBack}>
        <AppBanner tone="warning" message="اختر فرعاً محدداً لإدارة إعدادات قنوات البيع (V1)." />
      </ListScreenLayout>
    );
  }

  return (
    <ListScreenLayout
      title="قنوات البيع"
      subtitle={`الفرع: ${activeBranch.name} · إعدادات V1 فقط`}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
      fab={{ onPress: () => setCreateOpen(true), label: 'قناة جديدة' }}
      hero={{
        eyebrow: 'النظام',
        title: 'قنوات البيع',
        subtitle: 'لا تفعيل لتسعير V2 أو هوامش المعدّلات المدفوعة غير المعتمدة',
        stats: [{ label: 'القنوات', value: channels.length }],
        compact: true,
      }}
    >
      {error ? <AppBanner tone="danger" message={error} /> : null}
      <ResourceList
        data={channels}
        loading={loading}
        refreshing={loading}
        error={null}
        onRefresh={() => void load()}
        emptyTitle="لا قنوات"
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <DenseRow
            primary={asText(item.name)}
            secondary={`${item.slug} · أسعار منتجات: ${item.product_prices?.length ?? 0}`}
            status={
              <AppBadge
                label={item.branch_settings?.is_enabled ? 'مفعّل' : item.is_active ? 'غير مفعّل للفرع' : 'غير نشط'}
                tone={item.branch_settings?.is_enabled ? 'success' : 'warning'}
              />
            }
            onPress={() => openEdit(item)}
          />
        )}
      />

      <AppBottomSheet visible={!!edit} onClose={() => setEdit(null)}>
        <View style={{ gap: spacing.md }}>
          <Text>{edit?.name}</Text>
          <AppSelect
            label="التفعيل"
            value={draft.is_enabled ? '1' : '0'}
            onChange={(v) => setDraft((d) => ({ ...d, is_enabled: v === '1' }))}
            options={[
              { label: 'مفعّل', value: '1' },
              { label: 'معطّل', value: '0' },
            ]}
          />
          <AppInput
            label="نسبة الهامش %"
            value={draft.markup_percent}
            onChangeText={(markup_percent) => setDraft((d) => ({ ...d, markup_percent }))}
            keyboardType="decimal-pad"
          />
          <AppInput
            label="خطوة التقريب"
            value={draft.rounding_increment}
            onChangeText={(rounding_increment) => setDraft((d) => ({ ...d, rounding_increment }))}
            keyboardType="decimal-pad"
          />
          <AppSelect
            label="التقريب"
            value={draft.rounding_mode}
            onChange={(v) => setDraft((d) => ({ ...d, rounding_mode: (v as Draft['rounding_mode']) || 'nearest' }))}
            options={[
              { label: 'أقرب', value: 'nearest' },
              { label: 'أعلى', value: 'up' },
              { label: 'أسفل', value: 'down' },
            ]}
          />
          <AppSelect
            label="مرجع خارجي"
            value={draft.requires_external_reference ? '1' : '0'}
            onChange={(v) => setDraft((d) => ({ ...d, requires_external_reference: v === '1' }))}
            options={[
              { label: 'مطلوب', value: '1' },
              { label: 'غير مطلوب', value: '0' },
            ]}
          />
          <AppSelect
            label="مسؤولية التوصيل"
            value={draft.delivery_responsibility}
            onChange={(v) =>
              setDraft((d) => ({
                ...d,
                delivery_responsibility: (v as Draft['delivery_responsibility']) || 'platform',
              }))
            }
            options={[
              { label: 'المنصة', value: 'platform' },
              { label: 'المطعم', value: 'restaurant' },
              { label: 'لا يوجد', value: 'none' },
            ]}
          />
          <MadarSurface>
            <Text>أسعار منتجات القناة (V1)</Text>
            <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
              {productOptions.length > 0 ? (
                <AppSelect
                  label="المنتج"
                  value={priceProductId}
                  options={productOptions}
                  onChange={setPriceProductId}
                />
              ) : (
                <AppInput
                  label="معرّف المنتج"
                  value={priceProductId}
                  onChangeText={setPriceProductId}
                  keyboardType="number-pad"
                />
              )}
              <AppInput label="السعر" value={priceValue} onChangeText={setPriceValue} keyboardType="decimal-pad" />
              <AppButton title="تعيين سعر المنتج" variant="secondary" onPress={() => void saveProductPrice()} disabled={busy} />
            </View>
            {(edit?.product_prices ?? []).slice(0, 20).map((p) => (
              <View key={p.product_id} style={{ marginTop: spacing.sm, gap: spacing.xs }}>
                <Text>
                  {p.product_name} (#{p.product_id}): {p.price}
                </Text>
                <AppButton title="إزالة السعر" size="sm" variant="outline" onPress={() => void clearProductPrice(p.product_id)} disabled={busy} />
              </View>
            ))}
            {!edit?.product_prices?.length ? <Text>لا أسعار منتجات مخصّصة.</Text> : null}
          </MadarSurface>
          <AppButton title={busy ? 'جاري الحفظ...' : 'حفظ إعدادات الفرع'} onPress={() => void saveSettings()} disabled={busy} />
        </View>
      </AppBottomSheet>

      <AppBottomSheet visible={createOpen} onClose={() => setCreateOpen(false)}>
        <View style={{ gap: spacing.md }}>
          <AppInput label="الاسم" value={newName} onChangeText={setNewName} />
          <AppInput label="المعرّف (slug)" value={newSlug} onChangeText={setNewSlug} autoCapitalize="none" />
          <AppButton title={busy ? 'جاري الإنشاء...' : 'إنشاء'} onPress={() => void createChannel()} disabled={busy} />
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

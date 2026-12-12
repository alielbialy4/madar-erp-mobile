import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { categoriesAPI } from '@/api/categories';
import { productsAPI } from '@/api/products';
import { FormScreenLayout } from '@/components/layout';
import { ReorderList } from '@/components/lists/ReorderList';
import { AppBadge, AppSelect } from '@/components/ui';
import { AppText as UiText } from '@/components/ui/AppText';
import { FinancialValue, MadarSurface } from '@/components/madar';
import { AppBanner, AppLoadingState, useToast } from '@/components/feedback';
import { extractArray } from '@/utils/data';
import { numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { hasPermission } from '@/utils/permissions';
import { useAuthStore } from '@/store/authStore';
import type { Category, Product } from '@/types/api';
import type { ProductsStackParamList } from '@/types/navigation';
import { spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';

type Nav = NativeStackNavigationProp<ProductsStackParamList, 'ProductsReorder'>;

export function ProductsReorderScreen({ navigation }: { navigation: Nav }) {
  const c = useColors();
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, 'manage_products');
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    categoriesAPI
      .getAll({ per_page: 200 })
      .then((res) => {
        const rows = extractArray<Category>(res);
        setCategories(rows);
        if (rows[0]) setCategoryId(String(rows[0].id));
      })
      .catch(() => {});
  }, []);

  const loadProducts = useCallback(async () => {
    if (!categoryId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await productsAPI.getAll({ category_id: Number(categoryId), per_page: 500 });
      setItems(extractArray<Product>(res));
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [categoryId]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const save = async () => {
    if (!categoryId) return;
    setSaving(true);
    setError(null);
    try {
      await categoriesAPI.reorderProducts(
        Number(categoryId),
        items.map((p, i) => ({ id: p.id, sort_order: i + 1 })),
      );
      toast.success('تم حفظ ترتيب المنتجات بنجاح');
      navigation.goBack();
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const categoryName = categories.find((cat) => String(cat.id) === categoryId)?.name;

  if (!canManage) {
    return (
      <FormScreenLayout title="ترتيب المنتجات" onBack={navigation.goBack}>
        <UiText style={{ color: c.textMuted, textAlign: 'center' }}>ليس لديك صلاحية</UiText>
      </FormScreenLayout>
    );
  }

  return (
    <FormScreenLayout
      title="ترتيب المنتجات"
      subtitle="ترتيب العرض في شاشة نقطة البيع"
      onBack={navigation.goBack}
      onCancel={navigation.goBack}
      onSave={() => void save()}
      saveLabel="حفظ الترتيب"
      saveLoading={saving}
      saveDisabled={!categoryId || items.length === 0}
      scroll={false}
      heroTitle={categoryName ? `ترتيب منتجات «${categoryName}»` : 'ترتيب منتجات نقطة البيع'}
      heroSubtitle="حرّك الأصناف للأعلى أو للأسفل لتحديد أولوية ظهورها للكاشير والنادل ثم اضغط حفظ الترتيب"
      heroBadge={<AppBadge label={`${numberText(items.length)} منتج`} tone="info" dot />}
    >
      <View style={{ flex: 1, minHeight: 0, gap: spacing.md }}>
        <MadarSurface style={{ gap: spacing.sm }}>
          <AppSelect
            label="التصنيف المراد ترتيب منتجاته"
            value={categoryId}
            options={categories.map((cat) => ({ label: cat.name, value: String(cat.id) }))}
            onChange={setCategoryId}
          />
          {error ? <AppBanner tone="danger" message={error} onDismiss={() => setError(null)} /> : null}
        </MadarSurface>

        {loading ? (
          <AppLoadingState />
        ) : (
          <View style={{ flex: 1, minHeight: 0 }}>
            <ReorderList
              items={items}
              keyExtractor={(item) => String(item.id)}
              title={(item) => item.name}
              subtitle={(item) => (item.barcode ? `الباركود: \u2066${item.barcode}\u2069` : undefined)}
              trailing={(item) =>
                item.selling_price != null ? (
                  <FinancialValue amount={Number(item.selling_price)} currency="ج.م" level="inline" />
                ) : null
              }
              onChange={setItems}
              emptyMessage="لا توجد منتجات مسجلة في هذا التصنيف"
            />
          </View>
        )}
      </View>
    </FormScreenLayout>
  );
}

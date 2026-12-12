import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { categoriesAPI } from '@/api/categories';
import { FormScreenLayout } from '@/components/layout';
import { ReorderList } from '@/components/lists/ReorderList';
import { AppBadge } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { AppBanner, AppLoadingState, useToast } from '@/components/feedback';
import { extractArray } from '@/utils/data';
import { numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { hasPermission } from '@/utils/permissions';
import { useAuthStore } from '@/store/authStore';
import type { Category } from '@/types/api';
import type { ProductsStackParamList } from '@/types/navigation';
import { spacing } from '@/constants/spacing';

type Nav = NativeStackNavigationProp<ProductsStackParamList, 'CategoriesReorder'>;

function sortByPosOrder(rows: Category[]): Category[] {
  return [...rows].sort((a, b) => {
    const ao = a.sort_order ?? 0;
    const bo = b.sort_order ?? 0;
    if (ao !== bo) return ao - bo;
    return String(a.name).localeCompare(String(b.name), 'ar');
  });
}

export function CategoriesReorderScreen({ navigation }: { navigation: Nav }) {
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, 'manage_categories');
  const [items, setItems] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await categoriesAPI.getAll({ per_page: 200 });
      setItems(sortByPosOrder(extractArray<Category>(res)));
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const save = async () => {
    if (items.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      await categoriesAPI.reorder(items.map((cat, index) => ({ id: cat.id, sort_order: index + 1 })));
      toast.success('تم حفظ ترتيب التصنيفات');
      navigation.goBack();
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  if (!canManage) {
    return (
      <FormScreenLayout title="ترتيب التصنيفات" onBack={navigation.goBack}>
        <Text style={{ textAlign: 'center' }}>ليس لديك صلاحية</Text>
      </FormScreenLayout>
    );
  }

  return (
    <FormScreenLayout
      title="ترتيب التصنيفات"
      subtitle="ترتيب تبويبات التصنيفات في نقطة البيع"
      onBack={navigation.goBack}
      onCancel={navigation.goBack}
      onSave={() => void save()}
      saveLabel="حفظ الترتيب"
      saveLoading={saving}
      saveDisabled={items.length === 0}
      scroll={false}
      heroTitle="ترتيب تصنيفات نقطة البيع"
      heroSubtitle="حرّك التصنيفات للأعلى أو للأسفل لتحديد تسلسل تبويبات الكاشير والقائمة الرقمية"
      heroBadge={<AppBadge label={`${numberText(items.length)} تصنيف`} tone="info" dot />}
    >
      <View style={{ flex: 1, minHeight: 0, gap: spacing.sm }}>
        {error ? <AppBanner tone="danger" message={error} onDismiss={() => setError(null)} /> : null}
        {loading ? (
          <AppLoadingState />
        ) : (
          <View style={{ flex: 1, minHeight: 0 }}>
            <ReorderList
              items={items}
              keyExtractor={(item) => String(item.id)}
              title={(item) => item.name}
              subtitle={(item) => `الترتيب الحالي: ${numberText(item.sort_order ?? 0)}`}
              trailing={(item) => (
                <AppBadge
                  label={`${numberText(Number(item.products_count ?? 0))} منتج`}
                  tone={item.active === false ? 'warning' : 'neutral'}
                />
              )}
              onChange={setItems}
              emptyMessage="لا توجد تصنيفات مسجلة"
            />
          </View>
        )}
      </View>
    </FormScreenLayout>
  );
}


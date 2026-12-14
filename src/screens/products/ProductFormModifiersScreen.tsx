import React from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { FormScreenLayout } from '@/components/layout';
import { AppBadge } from '@/components/ui';
import { ProductOptionGroupsEditor } from '@/components/products/ProductOptionGroupsEditor';
import { useProductFormContext } from '@/components/products/ProductFormContext';
import { numberText } from '@/utils/format';
import type { ProductsStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<ProductsStackParamList, 'ProductFormModifiers'>;

export function ProductFormModifiersScreen({ navigation }: { navigation: Nav }) {
  const form = useProductFormContext();
  const groupCount = form.optionGroups.length;

  return (
    <FormScreenLayout
      title="مجموعات الخيارات"
      subtitle="موديفايرز وإضافات نقطة البيع"
      onBack={navigation.goBack}
      onCancel={navigation.goBack}
      cancelLabel="رجوع"
      onSave={navigation.goBack}
      saveLabel="حفظ الخيارات والعودة"
      heroTitle={form.name?.trim() ? `خيارات وإضافات «${form.name.trim()}»` : 'مجموعات الخيارات والإضافات'}
      heroSubtitle="تظهر مجموعات الخيارات للكاشير والنادل عند إضافة الصنف (مثل الحجم، الإضافات، ودرجة التسوية)"
      heroBadge={<AppBadge label={`${numberText(groupCount)} مجموعة`} tone={groupCount > 0 ? 'info' : 'neutral'} dot />}
    >
      <ProductOptionGroupsEditor value={form.optionGroups} onChange={form.setOptionGroups} />
    </FormScreenLayout>
  );
}

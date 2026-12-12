import React from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { reorderRulesAPI } from '@/api/reorderRules';
import { ResourceListScreen } from '@/components/inventory/ResourceListScreen';
import type { MoreStackParamList } from '@/types/navigation';
import { asText, numberText } from '@/utils/format';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'ReorderRulesList'>;

export function ReorderRulesListScreen({ navigation }: { navigation: Nav }) {
  return (
    <ResourceListScreen
      title="قواعد إعادة الطلب"
      subtitle="حدود إعادة التوريد لكل منتج."
      surface="reorderRules"
      searchEnabled
      loader={(params) => reorderRulesAPI.list(params)}
      onBack={navigation.goBack}
      headerAction={{ label: 'قاعدة جديدة', onPress: () => navigation.navigate('ReorderRuleForm', {}) }}
      onItemPress={(row) => navigation.navigate('ReorderRuleForm', { id: Number(row.id) })}
      mapRow={(row) => {
        const product = row.product as Record<string, unknown> | undefined;
        const branch = row.branch as Record<string, unknown> | undefined;
        const branchName = asText(row.branch_name ?? branch?.name, '');
        return {
          title: asText(row.product_name ?? product?.name, 'منتج'),
          subtitle: [
            `الحد الأدنى: \u2066${numberText(row.threshold)}\u2069`,
            `الهدف: \u2066${numberText(row.reorder_to)}\u2069`,
            branchName || null,
          ]
            .filter(Boolean)
            .join(' • '),
          meta: `إلى \u2066${numberText(row.reorder_to)}\u2069`,
          badgeLabel: row.is_active === false ? 'معطّل' : 'نشط',
          badgeTone: row.is_active === false ? 'warning' : 'success',
          icon: 'rule',
        };
      }}
      emptyTitle="لا توجد قواعد"
    />
  );
}

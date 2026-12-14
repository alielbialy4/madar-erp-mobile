import React from 'react';
import { ModuleHeader } from '@/components/layout';
import { AppButton } from '@/components/ui';

type Props = {
  totalCount: number;
  activeCount: number;
  inactiveCount?: number;
  productsTotal?: number;
  isLoading?: boolean;
  onRefresh: () => void;
  canManage: boolean;
  onAdd?: () => void;
  readOnlyHint?: string | null;
  compact?: boolean;
  statsOnly?: boolean;
  showActions?: boolean;
  onBack?: () => void;
};

export function WarehousesHero({
  totalCount,
  activeCount,
  inactiveCount: inactiveProp,
  productsTotal = 0,
  isLoading,
  onRefresh,
  canManage,
  onAdd,
  readOnlyHint,
  compact = true,
  onBack,
}: Props) {
  const inactiveCount = inactiveProp ?? Math.max(0, totalCount - activeCount);

  return (
    <ModuleHeader
      eyebrow="المخزون"
      title="المخازن"
      subtitle={
        readOnlyHint ??
        'عرض وإدارة المخازن وربطها بالفروع لتنظيم الأرصدة والتحويلات.'
      }
      onBack={onBack}
      stats={[
        { label: 'إجمالي', value: totalCount },
        { label: 'نشط', value: activeCount, tone: 'success' },
        { label: 'غير نشط', value: inactiveCount, tone: 'warning' },
        ...(productsTotal > 0 ? [{ label: 'أصناف', value: productsTotal }] : []),
      ]}
      onRefresh={onRefresh}
      refreshing={isLoading}
      compact={compact}
      actions={
        canManage && onAdd ? (
          <AppButton
            title="مخزن جديد"
            variant="primary"
            size="sm"
            onPress={onAdd}
            leftIcon="add"
          />
        ) : undefined
      }
    />
  );
}

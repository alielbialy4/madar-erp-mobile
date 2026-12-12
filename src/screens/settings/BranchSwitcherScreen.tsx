import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppIcon } from '@/components/ui';
import { EntityRow, MadarSection, MadarSurface } from '@/components/madar';
import { AppEmptyState, AppInlineAlert } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { canUseGlobalView } from '@/utils/permissions';
import { spacing } from '@/constants/spacing';
import { normalizeApiError } from '@/utils/errors';

export function BranchSwitcherScreen({ onDone }: { onDone?: () => void }) {
  const c = useColors();
  const user = useAuthStore((state) => state.user);
  const branches = useBranchStore((state) => state.branches);
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const viewMode = useBranchStore((state) => state.viewMode);
  const loading = useBranchStore((state) => state.loading);
  const switchBranch = useBranchStore((state) => state.switchBranch);
  const loadBranches = useBranchStore((state) => state.loadBranches);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    void loadBranches();
  }, [loadBranches]);

  const handleSwitch = async (branchId: string | null) => {
    setError(null);
    try {
      await switchBranch(branchId);
      onDone?.();
    } catch (err) {
      setError(normalizeApiError(err).message);
    }
  };

  const currentContextLabel =
    viewMode === 'global'
      ? 'العرض العام (كل الفروع)'
      : activeBranch?.name
        ? `\u2068${activeBranch.name}\u2069`
        : 'لم يُحدد فرع';

  return (
    <ListScreenLayout
      title="اختيار الفرع"
      subtitle="حدد سياق العمل قبل العمليات الحساسة"
      onBack={onDone}
      refreshing={loading}
      onRefresh={() => void loadBranches()}
      hero={{
        eyebrow: 'سياق التشغيل',
        title: 'اختيار الفرع أو العرض العام',
        subtitle: `السياق الحالي: ${currentContextLabel}`,
        stats: [{ label: 'الفروع المتاحة', value: branches.length }],
        compact: true,
      }}
    >
      <ScrollView
        contentContainerStyle={{
          width: '100%',
          maxWidth: 1280,
          alignSelf: 'center',
          gap: spacing.lg,
          paddingBottom: spacing.xxxl,
        }}
        showsVerticalScrollIndicator={false}
      >
        {error ? <AppInlineAlert tone="danger" message={error} /> : null}

        {canUseGlobalView(user) ? (
          <MadarSection title="نطاق المنشأة الكامل">
            <MadarSurface padded={false}>
              <EntityRow
                primary="العرض العام (كل الفروع)"
                secondary="مراجعة التقارير والإدارة عبر جميع فروع المنشأة"
                fallback={<AppIcon name="globe" size={18} color={c.accent} weight="duotone" />}
                badgeLabel={viewMode === 'global' ? 'نشط حالياً' : undefined}
                badgeTone="info"
                selected={viewMode === 'global'}
                showDivider={false}
                onPress={() => void handleSwitch(null)}
              />
            </MadarSurface>
          </MadarSection>
        ) : null}

        <MadarSection
          title="الفروع المتاحة"
          action={<AppBadge label={String(branches.length)} tone="neutral" />}
        >
          <MadarSurface style={styles.card} padded={false}>
            {branches.length === 0 ? (
              <AppEmptyState title="لا توجد فروع متاحة" message="تأكد من صلاحيات المستخدم أو إعدادات الفروع." />
            ) : null}
            {branches.map((branch, idx) => {
              const isSelected = activeBranch?.id === branch.id && viewMode === 'branch';
              return (
                <EntityRow
                  key={branch.id}
                  primary={`\u2068${branch.name}\u2069`}
                  secondary={branch.code ? `الكود: \u2066${branch.code}\u2069` : undefined}
                  fallback={<AppIcon name="store" size={18} color={isSelected ? c.accent : c.textMuted} weight="duotone" />}
                  badgeLabel={isSelected ? 'نشط' : undefined}
                  badgeTone="success"
                  selected={isSelected}
                  showDivider={idx < branches.length - 1}
                  onPress={() => void handleSwitch(branch.id)}
                />
              );
            })}
          </MadarSurface>
        </MadarSection>

        {onDone ? (
          <View style={{ alignSelf: 'flex-start' }}>
            <AppButton title="العودة إلى الإعدادات" variant="secondary" onPress={onDone} />
          </View>
        ) : null}
      </ScrollView>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  card: { gap: 0 },
});

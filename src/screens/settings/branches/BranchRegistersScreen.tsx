import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppScreen } from '@/components/layout';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { AppButton, AppInput } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import {
  SettingsNavigationRow,
  SettingsSection,
  SettingsStatusBanner,
  SettingsValueRow,
} from '@/components/settings/SettingsPrimitives';
import { posRegistersAPI, type MobilePosRegister } from '@/api/posRegisters';
import { money } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { usePermissions } from '@/hooks/usePermissions';
import { spacing } from '@/constants/spacing';
import { textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';

type Props = {
  route: { params: { branchId: string; branchName?: string } };
  navigation: { goBack: () => void; navigate: (name: string, params?: Record<string, unknown>) => void };
};

/** Mobile parity for web `/branches/:id/registers` (list + provision + activate/deactivate). */
export function BranchRegistersScreen({ route, navigation }: Props) {
  const { branchId, branchName } = route.params;
  const toast = useToast();
  const c = useColors();
  const { can, hasFeature } = usePermissions();
  const allowed =
    hasFeature('multi_register') &&
    (can('configure_pos_registers') || can('access_admin_routes') || can('manage_branches'));
  const [rows, setRows] = useState<MobilePosRegister[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [drawerName, setDrawerName] = useState('');
  const [creating, setCreating] = useState(false);
  const [toggleTarget, setToggleTarget] = useState<MobilePosRegister | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await posRegistersAPI.list(branchId));
    } catch (err) {
      setError(normalizeApiError(err).message);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async () => {
    if (!code.trim() || !name.trim()) {
      setError('أدخل رمز واسم نقطة البيع');
      return;
    }
    setCreating(true);
    setError(null);
    try {
      await posRegistersAPI.provisionWithDrawer(
        {
          code: code.trim(),
          name: name.trim(),
          drawer_name: drawerName.trim() || undefined,
          is_active: true,
        },
        branchId,
      );
      setCode('');
      setName('');
      setDrawerName('');
      toast.success('تمت إضافة نقطة البيع');
      await load();
    } catch (err) {
      setError(normalizeApiError(err).message);
      toast.error(normalizeApiError(err).message);
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async () => {
    if (!toggleTarget) return;
    setLoading(true);
    try {
      if (toggleTarget.is_active) {
        await posRegistersAPI.deactivate(toggleTarget.uuid, branchId);
      } else {
        await posRegistersAPI.activate(toggleTarget.uuid, branchId);
      }
      await load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setLoading(false);
      setToggleTarget(null);
    }
  };

  return (
    <AppScreen
      title="نقاط البيع والأدراج النقدية"
      subtitle={branchName ?? ''}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
    >
      <View style={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }}>
        <SettingsStatusBanner
          title="الفرق بين نقطة البيع ودرج النقدية وخزنة الفرع"
          message="لكل نقطة بيع درج نقدي مستقل تُفتح عليه جلسة الكاشير والوردية، بينما تبقى خزينة الفرع مخصصة للمصروفات والمشتريات والتسويات."
          tone="info"
        />

        {!allowed ? (
          <SettingsStatusBanner
            title="لا تملك الصلاحية"
            message="إدارة نقاط البيع والأدراج تتطلب صلاحية إدارة الفروع أو نقاط البيع وتفعيل هذه الميزة في الباقة."
            tone="danger"
          />
        ) : null}

        {error ? <SettingsStatusBanner title="تعذر إتمام الإجراء" message={error} tone="danger" /> : null}

        {rows.length === 0 && !loading ? (
          <SettingsStatusBanner
            title="الفرع يعمل حالياً بالدرج المشترك"
            message="لتخصيص درج نقدي مستقل لكل كاشير، أكمل معالج تفعيل نقاط البيع المستقلة أولاً."
            tone="warning"
            actionLabel={allowed ? 'تفعيل نقاط البيع المستقلة' : undefined}
            onAction={
              allowed
                ? () => navigation.navigate('BranchMultiRegisterUpgrade', { branchId, branchName })
                : undefined
            }
          />
        ) : null}

        <SettingsSection
          title="إضافة نقطة بيع ودرج نقدي"
          description="سيتم إنشاء درج نقدي مستقل لنقطة البيع الجديدة تلقائياً"
          icon="add-business"
        >
          <View style={{ padding: spacing.md, gap: spacing.sm }}>
            <AppInput label="رمز نقطة البيع (مثال: R3)" value={code} onChangeText={setCode} autoCapitalize="characters" />
            <AppInput label="اسم نقطة البيع (مثال: كاشير الصالة)" value={name} onChangeText={setName} />
            <AppInput label="اسم الدرج النقدي (اختياري)" value={drawerName} onChangeText={setDrawerName} />
            <AppButton
              title="إنشاء نقطة بيع مع درج مستقل"
              onPress={() => void handleCreate()}
              loading={creating}
              disabled={!allowed}
            />
          </View>
        </SettingsSection>

        <SettingsSection
          title="نقاط البيع المسجلة"
          icon="point-of-sale"
          badge={`${rows.length}`}
          badgeTone={rows.length > 0 ? 'success' : 'neutral'}
        >
          {rows.length === 0 && !loading ? (
            <SettingsValueRow label="لا توجد نقاط بيع مستقلة" value="—" showDivider={false} />
          ) : (
            rows.map((row, idx) => {
              const hasOpenSession = row.current_session?.status === 'open';
              return (
                <View
                  key={row.uuid}
                  style={{
                    padding: spacing.md,
                    gap: spacing.xs + 2,
                    borderBottomWidth: idx < rows.length - 1 ? 1 : 0,
                    borderBottomColor: c.borderSubtle,
                  }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ ...textStart, fontWeight: '700', color: c.text }}>
                      {`${row.code} · ${row.name}`}
                    </Text>
                    <Text style={{ fontWeight: '700', color: row.is_active ? c.success : c.textMuted }}>
                      {row.is_active ? 'نشطة' : 'معطّلة'}
                    </Text>
                  </View>
                  <Text style={{ ...textStart, color: c.textMuted, fontSize: 12.5 }}>
                    {row.drawer?.name
                      ? `الدرج: ${row.drawer.name}${row.drawer.current_balance != null ? ` (${money(row.drawer.current_balance)})` : ''}`
                      : 'درج غير محدد'}
                  </Text>
                  <Text style={{ ...textStart, color: c.textMuted, fontSize: 12.5 }}>
                    {row.current_session
                      ? `الجلسة الحالية: ${hasOpenSession ? 'مفتوحة' : row.current_session.status} · الكاشير: ${row.current_session.cashier?.name ?? '—'}`
                      : 'لا توجد جلسة كاشير مفتوحة حالياً'}
                  </Text>
                  {hasOpenSession ? (
                    <Text style={{ ...textStart, color: c.warning, fontSize: 11.5 }}>
                      لا يمكن تعطيل نقطة البيع أثناء وجود جلسة مفتوحة.
                    </Text>
                  ) : null}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 4 }}>
                    <AppButton
                      title={row.is_active ? 'تعطيل نقطة البيع' : 'تفعيل نقطة البيع'}
                      size="sm"
                      variant={row.is_active ? 'danger' : 'secondary'}
                      disabled={hasOpenSession && row.is_active}
                      onPress={() => setToggleTarget(row)}
                    />
                    {row.current_session?.uuid ? (
                      <AppButton
                        title="تفاصيل الجلسة"
                        size="sm"
                        onPress={() => navigation.navigate('RegisterSessionDetail', { id: row.current_session!.uuid })}
                      />
                    ) : null}
                  </View>
                </View>
              );
            })
          )}
        </SettingsSection>

        {rows.length > 0 && allowed ? (
          <SettingsSection title="إعدادات وضع التشغيل" icon="settings-applications">
            <SettingsNavigationRow
              title="التحويل بين أوضاع نقاط البيع"
              subtitle="مراجعة جاهزية الفرع وسجل التحولات بين الأوضاع"
              icon="swap-horiz"
              onPress={() => navigation.navigate('BranchMultiRegisterCutover', { branchId, branchName })}
              showDivider={false}
            />
          </SettingsSection>
        ) : null}
      </View>

      <ConfirmDialog
        visible={!!toggleTarget}
        title={toggleTarget?.is_active ? 'تعطيل نقطة البيع' : 'تفعيل نقطة البيع'}
        message={`هل تريد ${toggleTarget?.is_active ? 'تعطيل' : 'تفعيل'} نقطة البيع «${toggleTarget?.name ?? ''} (${toggleTarget?.code ?? ''})»؟`}
        confirmLabel="تأكيد"
        onConfirm={() => void handleToggle()}
        onCancel={() => setToggleTarget(null)}
      />
    </AppScreen>
  );
}

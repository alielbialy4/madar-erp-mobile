import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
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
import { branchesManageAPI } from '@/api/branchesManage';
import { posRegistersAPI, type MobilePosRegister } from '@/api/posRegisters';
import { extractData } from '@/utils/data';
import { money } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { emitDomainInvalidation } from '@/services/cache/domainInvalidation';
import { usePermissions } from '@/hooks/usePermissions';
import { useBranchSettingsLocale } from '@/utils/branchSettingsCopy';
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
  const { t } = useBranchSettingsLocale();
  const { can, hasFeature } = usePermissions();
  const allowed =
    hasFeature('multi_register') &&
    (can('configure_pos_registers') || can('access_admin_routes') || can('manage_branches'));
  const [rows, setRows] = useState<MobilePosRegister[]>([]);
  const [registerMode, setRegisterMode] = useState<'legacy_shared_drawer' | 'multi_register' | null>(null);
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
      const [list, branchRes] = await Promise.all([
        posRegistersAPI.list(branchId),
        branchesManageAPI.get(branchId).catch(() => null),
      ]);
      setRows(list);
      const branch = branchRes ? extractData<{ register_mode?: string | null }>(branchRes) : null;
      const detectedMode =
        branch?.register_mode === 'multi_register' || list.length > 0
          ? 'multi_register'
          : 'legacy_shared_drawer';
      setRegisterMode(detectedMode);
    } catch (err) {
      setError(normalizeApiError(err).message);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const isMultiRegisterMode = registerMode === 'multi_register' || rows.length > 0;

  const handleCreate = async () => {
    if (!code.trim() || !name.trim()) {
      setError(t('أدخل رمز واسم نقطة البيع', 'Enter register code and name'));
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
      toast.success(t('تمت إضافة نقطة البيع', 'POS register added'));
      emitDomainInvalidation('branches', 'shifts', 'vaults');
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
      emitDomainInvalidation('branches', 'shifts', 'vaults');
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
      title={t('نقاط البيع والأدراج النقدية', 'POS Registers & Cash Drawers')}
      subtitle={branchName ?? ''}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
    >
      <View style={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }}>
        <SettingsStatusBanner
          title={t('الفرق بين نقطة البيع ودرج النقدية وخزنة الفرع', 'POS Register vs Cash Drawer vs Branch Vault')}
          message={t(
            'لكل نقطة بيع درج نقدي مستقل تُفتح عليه جلسة الكاشير والوردية، بينما تبقى خزينة الفرع مخصصة للمصروفات والمشتريات والتسويات.',
            'Each POS register has its own cash drawer for cashier sessions, while the branch vault remains dedicated to expenses, purchases, and settlements.',
          )}
          tone="info"
        />

        {!allowed ? (
          <SettingsStatusBanner
            title={t('لا تملك الصلاحية', 'Permission required')}
            message={t(
              'إدارة نقاط البيع والأدراج تتطلب صلاحية إدارة الفروع أو نقاط البيع وتفعيل هذه الميزة في الباقة.',
              'Managing POS registers and drawers requires branch/register permissions and the multi-register plan feature.',
            )}
            tone="danger"
          />
        ) : null}

        {error ? <SettingsStatusBanner title={t('تعذر إتمام الإجراء', 'Action failed')} message={error} tone="danger" /> : null}

        {!isMultiRegisterMode && !loading ? (
          <SettingsStatusBanner
            title={t('الفرع يعمل حالياً بالدرج المشترك', 'Branch currently uses Shared Drawer mode')}
            message={t(
              'لتخصيص درج نقدي مستقل لكل كاشير، أكمل معالج تفعيل نقاط البيع المستقلة أولاً.',
              'To assign an independent cash drawer per cashier, complete the Independent Registers activation wizard first.',
            )}
            tone="warning"
            actionLabel={allowed ? t('تفعيل نقاط البيع المستقلة', 'Enable Independent Registers') : undefined}
            onAction={
              allowed
                ? () => navigation.navigate('BranchMultiRegisterUpgrade', { branchId, branchName })
                : undefined
            }
          />
        ) : null}

        {isMultiRegisterMode ? (
          <SettingsSection
            title={t('إضافة نقطة بيع ودرج نقدي', 'Add Register & Cash Drawer')}
            description={t('سيتم إنشاء درج نقدي مستقل لنقطة البيع الجديدة تلقائياً', 'A dedicated cash drawer is automatically created for the new register')}
            icon="add-business"
          >
            <View style={{ padding: spacing.md, gap: spacing.sm }}>
              <AppInput label={t('رمز نقطة البيع (مثال: R3)', 'Register Code (e.g. R3)')} value={code} onChangeText={setCode} autoCapitalize="characters" />
              <AppInput label={t('اسم نقطة البيع (مثال: كاشير الصالة)', 'Register Name (e.g. Main Counter)')} value={name} onChangeText={setName} />
              <AppInput label={t('اسم الدرج النقدي (اختياري)', 'Cash Drawer Name (optional)')} value={drawerName} onChangeText={setDrawerName} />
              <AppButton
                title={t('إنشاء نقطة بيع مع درج مستقل', 'Create Register & Drawer')}
                onPress={() => void handleCreate()}
                loading={creating}
                disabled={!allowed}
              />
            </View>
          </SettingsSection>
        ) : null}

        <SettingsSection
          title={t('نقاط البيع المسجلة', 'Registered POS Terminals')}
          icon="point-of-sale"
          badge={`${rows.length}`}
          badgeTone={rows.length > 0 ? 'success' : 'neutral'}
        >
          {rows.length === 0 && !loading ? (
            <SettingsValueRow label={t('لا توجد نقاط بيع مستقلة', 'No independent registers configured')} value="—" showDivider={false} />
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
                      {row.is_active ? t('نشطة', 'Active') : t('معطّلة', 'Inactive')}
                    </Text>
                  </View>
                  <Text style={{ ...textStart, color: c.textMuted, fontSize: 12.5 }}>
                    {row.drawer?.name
                      ? `${t('الدرج:', 'Drawer:')} ${row.drawer.name}${row.drawer.current_balance != null ? ` (${money(row.drawer.current_balance)})` : ''}`
                      : t('درج غير محدد', 'Unassigned drawer')}
                  </Text>
                  <Text style={{ ...textStart, color: c.textMuted, fontSize: 12.5 }}>
                    {row.current_session
                      ? `${t('الجلسة الحالية:', 'Current session:')} ${hasOpenSession ? t('مفتوحة', 'Open') : row.current_session.status} · ${t('الكاشير:', 'Cashier:')} ${row.current_session.cashier?.name ?? '—'}`
                      : t('لا توجد جلسة كاشير مفتوحة حالياً', 'No open cashier session')}
                  </Text>
                  {hasOpenSession ? (
                    <Text style={{ ...textStart, color: c.warning, fontSize: 11.5 }}>
                      {t('لا يمكن تعطيل نقطة البيع أثناء وجود جلسة مفتوحة.', 'Cannot deactivate a register while a session is open.')}
                    </Text>
                  ) : null}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 4 }}>
                    <AppButton
                      title={row.is_active ? t('تعطيل نقطة البيع', 'Deactivate') : t('تفعيل نقطة البيع', 'Activate')}
                      size="sm"
                      variant={row.is_active ? 'danger' : 'secondary'}
                      disabled={hasOpenSession && row.is_active}
                      onPress={() => setToggleTarget(row)}
                    />
                    {row.current_session?.uuid ? (
                      <AppButton
                        title={t('تفاصيل الجلسة', 'Session Details')}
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
          <SettingsSection title={t('إعدادات وضع التشغيل', 'Operating Mode Settings')} icon="settings-applications">
            <SettingsNavigationRow
              title={t('التحويل بين أوضاع نقاط البيع', 'Switch POS Register Mode')}
              subtitle={t('مراجعة جاهزية الفرع وسجل التحولات بين الأوضاع', 'Review branch readiness and mode transition history')}
              icon="swap-horiz"
              onPress={() => navigation.navigate('BranchMultiRegisterCutover', { branchId, branchName })}
              showDivider={false}
            />
          </SettingsSection>
        ) : null}
      </View>

      <ConfirmDialog
        visible={!!toggleTarget}
        title={toggleTarget?.is_active ? t('تعطيل نقطة البيع', 'Deactivate Register') : t('تفعيل نقطة البيع', 'Activate Register')}
        message={t(
          `هل تريد ${toggleTarget?.is_active ? 'تعطيل' : 'تفعيل'} نقطة البيع «${toggleTarget?.name ?? ''} (${toggleTarget?.code ?? ''})»؟`,
          `${toggleTarget?.is_active ? 'Deactivate' : 'Activate'} register "${toggleTarget?.name ?? ''} (${toggleTarget?.code ?? ''})"?`,
        )}
        confirmLabel={t('تأكيد', 'Confirm')}
        cancelLabel={t('إلغاء', 'Cancel')}
        onConfirm={() => void handleToggle()}
        onCancel={() => setToggleTarget(null)}
      />
    </AppScreen>
  );
}

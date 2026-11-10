import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { ListScreenLayout } from '@/components/layout';
import { AppBanner, ConfirmDialog, useToast } from '@/components/feedback';
import { AppButton, AppInput, AppListItem, AppSectionHeader, AppText as Text } from '@/components/ui';
import { MadarSurface } from '@/components/madar';
import { posRegistersAPI, type MobilePosRegister } from '@/api/posRegisters';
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
    <ListScreenLayout
      title="نقاط البيع (الأدراج)"
      subtitle={branchName ? `فرع: ${branchName}` : `فرع ${branchId}`}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
    >
      <View style={{ gap: spacing.md, paddingBottom: spacing.xxl }}>
        <AppBanner
          tone="info"
          message="مكافئ جوال لمسار الويب /branches/:id/registers مع روابط الترقية وقطع التفعيل."
        />
        {!allowed ? (
          <AppBanner
            tone="danger"
            message="يتطلب ميزة multi_register وصلاحية configure_pos_registers أو manage_branches."
          />
        ) : null}
        {error ? <AppBanner tone="danger" message={error} /> : null}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <AppButton
            title="معالج الترقية"
            size="sm"
            disabled={!allowed}
            onPress={() =>
              navigation.navigate('BranchMultiRegisterUpgrade', { branchId, branchName })
            }
          />
          <AppButton
            title="قطع التفعيل"
            size="sm"
            variant="secondary"
            disabled={!allowed}
            onPress={() =>
              navigation.navigate('BranchMultiRegisterCutover', { branchId, branchName })
            }
          />
        </View>

        <AppSectionHeader title="إضافة نقطة بيع" />
        <MadarSurface>
          <AppInput label="الرمز" value={code} onChangeText={setCode} autoCapitalize="characters" />
          <AppInput label="الاسم" value={name} onChangeText={setName} />
          <AppInput label="اسم الدرج (اختياري)" value={drawerName} onChangeText={setDrawerName} />
          <AppButton
            title="إنشاء مع درج"
            onPress={() => void handleCreate()}
            loading={creating}
            disabled={!allowed}
          />
        </MadarSurface>

        <AppSectionHeader title={`السجل (${rows.length})`} />
        {rows.length === 0 && !loading ? (
          <Text style={{ ...textStart, color: c.textMuted }}>لا توجد نقاط بيع لهذا الفرع.</Text>
        ) : (
          rows.map((row) => (
            <MadarSurface key={row.uuid} padded={false}>
              <AppListItem
                title={`${row.code} · ${row.name}`}
                subtitle={
                  row.current_session
                    ? `جلسة: ${row.current_session.status} · ${row.current_session.cashier?.name ?? '—'}`
                    : row.drawer?.name
                      ? `درج: ${row.drawer.name}`
                      : 'بدون جلسة نشطة'
                }
                meta={row.is_active ? 'نشط' : 'معطّل'}
              />
              <View style={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.md }}>
                <AppButton
                  title={row.is_active ? 'تعطيل' : 'تفعيل'}
                  size="sm"
                  variant={row.is_active ? 'danger' : 'secondary'}
                  onPress={() => setToggleTarget(row)}
                />
                {row.current_session?.uuid ? (
                  <AppButton
                    title="الجلسة"
                    size="sm"
                    onPress={() => navigation.navigate('RegisterSessionDetail', { id: row.current_session!.uuid })}
                  />
                ) : null}
              </View>
            </MadarSurface>
          ))
        )}
      </View>

      <ConfirmDialog
        visible={!!toggleTarget}
        title={toggleTarget?.is_active ? 'تعطيل نقطة البيع' : 'تفعيل نقطة البيع'}
        message={`تأكيد العملية على ${toggleTarget?.code ?? ''}؟`}
        confirmLabel="تأكيد"
        onConfirm={() => void handleToggle()}
        onCancel={() => setToggleTarget(null)}
      />
    </ListScreenLayout>
  );
}

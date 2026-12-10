import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { diningAPI } from '@/api/dining';
import { branchesManageAPI } from '@/api/branchesManage';
import { orderingAPI, type OrderingQrToken, type OrderingSettings } from '@/api/ordering';
import { FormScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppInput, AppSectionHeader, AppSelect, AppSegmentedControl } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { FormSection, SwitchRow } from '@/components/forms';
import { EntityRow, MadarSection, MadarSurface } from '@/components/madar';
import { AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { useBranchStore } from '@/store/branchStore';
import { useTu } from '@/i18n/useTu';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { spacing } from '@/constants/spacing';
import { flexRow, textStart } from '@/constants/layout';
import type { DiningTable } from '@/types/api';
import type { BranchManageRow } from '@/types/branches';

export function OrderingSettingsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const tx = useTu();
  const toast = useToast();
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);

  const [branches, setBranches] = useState<BranchManageRow[]>([]);
  const [workspaceBranchId, setWorkspaceBranchId] = useState<string>(activeBranch?.id ?? '');
  const [scope, setScope] = useState<'branch' | 'tenant'>(viewMode === 'global' ? 'tenant' : 'branch');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [isPublished, setIsPublished] = useState(false);
  const [dineInEnabled, setDineInEnabled] = useState(true);
  const [pickupEnabled, setPickupEnabled] = useState(false);
  const [deliveryEnabled, setDeliveryEnabled] = useState(false);
  const [displayNameAr, setDisplayNameAr] = useState('');
  const [displayNameEn, setDisplayNameEn] = useState('');
  const [slogan, setSlogan] = useState('');
  const [primaryColor, setPrimaryColor] = useState('');
  const [pickupPrepMinutes, setPickupPrepMinutes] = useState('15');
  const [deliveryPrepMinutes, setDeliveryPrepMinutes] = useState('30');
  const [deliveryMinOrder, setDeliveryMinOrder] = useState('0');

  const [tables, setTables] = useState<DiningTable[]>([]);
  const [tokens, setTokens] = useState<OrderingQrToken[]>([]);
  const [tokenChannel, setTokenChannel] = useState<'dine_in' | 'pickup' | 'delivery'>('dine_in');
  const [selectedTableId, setSelectedTableId] = useState('');
  const [tokenLabel, setTokenLabel] = useState('');
  const [tokenBusy, setTokenBusy] = useState(false);
  const [latestIssued, setLatestIssued] = useState<OrderingQrToken | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<OrderingQrToken | null>(null);

  useEffect(() => {
    void branchesManageAPI
      .list({ per_page: 100 } as never)
      .then((res) => {
        const list = extractArray<BranchManageRow>(res);
        setBranches(list);
        if (!workspaceBranchId && list[0]?.id) {
          setWorkspaceBranchId(String(list[0].id));
        }
      })
      .catch(() => {});
  }, [workspaceBranchId]);

  useEffect(() => {
    if (viewMode === 'branch' && activeBranch?.id) {
      setWorkspaceBranchId(activeBranch.id);
    }
  }, [viewMode, activeBranch?.id]);

  const applySettings = (s: OrderingSettings) => {
    setIsPublished(Boolean(s.is_published));
    setDineInEnabled(s.dine_in_enabled !== false);
    setPickupEnabled(Boolean(s.pickup_enabled));
    setDeliveryEnabled(Boolean(s.delivery_enabled));
    setDisplayNameAr(s.display_name_ar ?? '');
    setDisplayNameEn(s.display_name_en ?? '');
    setSlogan(s.slogan ?? '');
    setPrimaryColor(s.primary_color ?? '');
    setPickupPrepMinutes(String(s.pickup_prep_minutes ?? 15));
    setDeliveryPrepMinutes(String(s.delivery_prep_minutes ?? 30));
    setDeliveryMinOrder(String(s.delivery_min_order ?? 0));
  };

  const loadWorkspace = useCallback(async () => {
    if (!workspaceBranchId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [{ data }, qrRows, tblRes] = await Promise.all([
        orderingAPI.getSettings(workspaceBranchId),
        orderingAPI.listQrTokens(workspaceBranchId).catch(() => [] as OrderingQrToken[]),
        diningAPI.listTablesForBranch(workspaceBranchId).catch(() => ({ data: { tables: [] as DiningTable[] } })),
      ]);
      applySettings(data);
      setTokens(qrRows);
      const tblData = (tblRes as { data?: { tables?: DiningTable[] } })?.data?.tables ?? [];
      setTables(Array.isArray(tblData) ? tblData : []);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [workspaceBranchId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleSave = async () => {
    if (saving || !workspaceBranchId) return;
    setSaving(true);
    try {
      const updated = await orderingAPI.updateSettings(
        {
          scope,
          is_published: isPublished,
          dine_in_enabled: dineInEnabled,
          pickup_enabled: pickupEnabled,
          delivery_enabled: deliveryEnabled,
          display_name_ar: displayNameAr.trim() || null,
          display_name_en: displayNameEn.trim() || null,
          slogan: slogan.trim() || null,
          ...(primaryColor.trim() ? { primary_color: primaryColor.trim() } : {}),
          pickup_prep_minutes: Math.max(0, Number.parseInt(pickupPrepMinutes || '0', 10) || 0),
          delivery_prep_minutes: Math.max(0, Number.parseInt(deliveryPrepMinutes || '0', 10) || 0),
          delivery_min_order: Math.max(0, Number.parseFloat(deliveryMinOrder || '0') || 0),
        },
        workspaceBranchId,
      );
      applySettings(updated);
      toast.success(tx('تم حفظ إعدادات الطلب الذاتي'));
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const handleIssueToken = async () => {
    if (!workspaceBranchId || tokenBusy) return;
    if (tokenChannel === 'dine_in' && !selectedTableId) {
      toast.error(tx('اختر الطاولة أولاً'));
      return;
    }
    setTokenBusy(true);
    try {
      const issued = await orderingAPI.createQrToken(
        {
          channel: tokenChannel,
          ...(tokenChannel === 'dine_in' ? { dining_table_id: selectedTableId } : {}),
          ...(tokenLabel.trim() ? { label: tokenLabel.trim() } : {}),
        },
        workspaceBranchId,
      );
      setLatestIssued(issued);
      setTokenLabel('');
      await loadWorkspace();
      toast.success(tx('تم إصدار رمز QR بنجاح'));
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setTokenBusy(false);
    }
  };

  const handleRegenerate = async (token: OrderingQrToken) => {
    if (!workspaceBranchId || tokenBusy) return;
    setTokenBusy(true);
    try {
      const updated = await orderingAPI.regenerateQrToken(token.id, workspaceBranchId);
      setLatestIssued(updated);
      await loadWorkspace();
      toast.success(tx('تمت إعادة توليد الرمز'));
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setTokenBusy(false);
    }
  };

  const confirmRevoke = async () => {
    if (!revokeTarget || !workspaceBranchId) return;
    setTokenBusy(true);
    try {
      await orderingAPI.revokeQrToken(revokeTarget.id, workspaceBranchId);
      setRevokeTarget(null);
      await loadWorkspace();
      toast.success(tx('تم إلغاء الرمز'));
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setTokenBusy(false);
    }
  };

  return (
    <FormScreenLayout
      title={tx('إعدادات الطلب الذاتي QR')}
      onBack={navigation.goBack}
      saveLabel={tx('حفظ الإعدادات')}
      onSave={() => void handleSave()}
      saveLoading={saving}
      saveDisabled={!workspaceBranchId || loading}
    >
      {branches.length > 0 ? (
        <FormSection title={tx('نطاق الإعدادات')} icon="settings">
          <AppSelect
            label={tx('الفرع')}
            value={workspaceBranchId}
            onChange={setWorkspaceBranchId}
            options={branches.map((b) => ({ label: b.name, value: String(b.id) }))}
          />
          {viewMode === 'global' ? (
            <AppSegmentedControl
              value={scope}
              onChange={(v) => setScope(v as 'branch' | 'tenant')}
              options={[
                { value: 'branch', label: tx('الفرع المختار') },
                { value: 'tenant', label: tx('افتراضي المنشأة') },
              ]}
            />
          ) : null}
        </FormSection>
      ) : null}

      {loading ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={() => void loadWorkspace()} /> : null}

      {!loading && !error ? (
        <>
          <FormSection title={tx('القنوات والنشر')} icon="storefront">
            <SwitchRow label={tx('تفعيل القائمة العامة (منشور)')} value={isPublished} onValueChange={setIsPublished} />
            <SwitchRow label={tx('الطلب من الطاولة (صالة)')} value={dineInEnabled} onValueChange={setDineInEnabled} />
            <SwitchRow label={tx('الاستلام من الفرع')} value={pickupEnabled} onValueChange={setPickupEnabled} />
            <SwitchRow label={tx('طلب توصيل')} value={deliveryEnabled} onValueChange={setDeliveryEnabled} />
            {pickupEnabled ? (
              <AppInput
                label={tx('مدة تجهيز الاستلام (دقيقة)')}
                value={pickupPrepMinutes}
                onChangeText={setPickupPrepMinutes}
                keyboardType="number-pad"
              />
            ) : null}
            {deliveryEnabled ? (
              <View style={{ ...flexRow, gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <AppInput
                    label={tx('مدة تجهيز التوصيل (دقيقة)')}
                    value={deliveryPrepMinutes}
                    onChangeText={setDeliveryPrepMinutes}
                    keyboardType="number-pad"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <AppInput
                    label={tx('الحد الأدنى للتوصيل')}
                    value={deliveryMinOrder}
                    onChangeText={setDeliveryMinOrder}
                    keyboardType="decimal-pad"
                  />
                </View>
              </View>
            ) : null}
          </FormSection>

          <FormSection title={tx('الهوية والعلامة التجارية')} icon="palette">
            <AppInput label={tx('اسم العلامة بالعربية')} value={displayNameAr} onChangeText={setDisplayNameAr} />
            <AppInput label={tx('اسم العلامة بالإنجليزية')} value={displayNameEn} onChangeText={setDisplayNameEn} />
            <AppInput label={tx('الشعار النصي')} value={slogan} onChangeText={setSlogan} />
            <AppInput
              label={tx('لون العلامة الرئيسي (Hex)')}
              value={primaryColor}
              onChangeText={setPrimaryColor}
              placeholder="Hex RGB"
            />
          </FormSection>

          <MadarSection title={tx('رموز QR للطلب')}>
            <MadarSurface style={{ gap: spacing.sm }}>
              <AppSectionHeader title={tx('إصدار رمز جديد')} />
              <AppSegmentedControl
                value={tokenChannel}
                onChange={(v) => setTokenChannel(v as 'dine_in' | 'pickup' | 'delivery')}
                options={[
                  { value: 'dine_in', label: tx('طاولة') },
                  { value: 'pickup', label: tx('استلام') },
                  { value: 'delivery', label: tx('توصيل') },
                ]}
              />
              {tokenChannel === 'dine_in' ? (
                <AppSelect
                  label={tx('الطاولة')}
                  value={selectedTableId}
                  onChange={setSelectedTableId}
                  options={[
                    { label: tx('اختر الطاولة'), value: '' },
                    ...tables.map((t) => ({ label: t.name || `#${t.number}`, value: String(t.id) })),
                  ]}
                />
              ) : null}
              <AppInput
                label={tx('وصف اختياري')}
                value={tokenLabel}
                onChangeText={setTokenLabel}
                placeholder={tx('مثال: مدخل الصالة')}
              />
              <AppButton title={tx('إصدار رمز QR')} loading={tokenBusy} onPress={() => void handleIssueToken()} />

              {latestIssued?.ordering_path ? (
                <MadarSurface>
                  <Text style={{ ...textStart, color: c.success }}>{tx('تم إصدار الرمز — احفظ الرابط الآن')}:</Text>
                  <Text style={{ ...textStart, color: c.text }}>{latestIssued.ordering_path}</Text>
                </MadarSurface>
              ) : null}
            </MadarSurface>

            {tokens.length > 0 ? (
              <MadarSurface padded={false}>
                {tokens.map((tok, i) => (
                  <View key={tok.id}>
                    <EntityRow
                      primary={tok.label || tok.dining_table?.name || tok.channel || 'QR'}
                      secondary={tok.dining_table ? `${tx('طاولة')}: ${tok.dining_table.number ?? tok.dining_table.name}` : tok.channel}
                      badgeLabel={tok.status}
                      badgeTone={tok.status === 'active' ? 'success' : 'danger'}
                      showDivider={false}
                    />
                    {tok.status === 'active' ? (
                      <View style={{ ...flexRow, gap: spacing.xs, paddingHorizontal: spacing.md, paddingBottom: spacing.sm }}>
                        <AppButton
                          title={tx('تجديد')}
                          variant="outline"
                          disabled={tokenBusy}
                          onPress={() => void handleRegenerate(tok)}
                        />
                        <AppButton
                          title={tx('إلغاء')}
                          variant="danger"
                          disabled={tokenBusy}
                          onPress={() => setRevokeTarget(tok)}
                        />
                      </View>
                    ) : null}
                    {i < tokens.length - 1 ? <View style={{ height: 1, backgroundColor: c.border }} /> : null}
                  </View>
                ))}
              </MadarSurface>
            ) : null}
          </MadarSection>
        </>
      ) : null}

      <ConfirmDialog
        visible={Boolean(revokeTarget)}
        title={tx('إلغاء رمز QR')}
        message={tx('لن يتمكن العملاء من استخدام هذا الرمز بعد إلغائه.')}
        confirmLabel={tx('إلغاء الرمز')}
        loading={tokenBusy}
        onConfirm={() => void confirmRevoke()}
        onCancel={() => setRevokeTarget(null)}
      />
    </FormScreenLayout>
  );
}

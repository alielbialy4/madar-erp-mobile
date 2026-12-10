import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { categoriesAPI } from '@/api/categories';
import { diningAPI } from '@/api/dining';
import { branchesManageAPI } from '@/api/branchesManage';
import { orderingAPI, type OrderingQrToken, type OrderingSettings } from '@/api/ordering';
import { FormScreenLayout } from '@/components/layout';
import {
  AppBadge,
  AppButton,
  AppInput,
  AppSectionHeader,
  AppSelect,
  AppSegmentedControl,
} from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { FormSection, SwitchRow } from '@/components/forms';
import { DenseRow, EntityRow, MadarSection, MadarSurface } from '@/components/madar';
import {
  AppBanner,
  AppErrorState,
  AppLoadingState,
  ConfirmDialog,
  useToast,
} from '@/components/feedback';
import { TENANT_THEME_PRESETS } from '@/constants/colors';
import { useColors } from '@/hooks/useColors';
import { useBranchStore } from '@/store/branchStore';
import { useTu } from '@/i18n/useTu';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { radius, spacing } from '@/constants/spacing';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import type { Category, DiningTable, PickedImage } from '@/types/api';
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
  const [featureEnabled, setFeatureEnabled] = useState(true);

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
  const [menuCategoryOrder, setMenuCategoryOrder] = useState<string[]>([]);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [pickedLogo, setPickedLogo] = useState<PickedImage | null>(null);
  const [pickedCover, setPickedCover] = useState<PickedImage | null>(null);

  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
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
    setMenuCategoryOrder(Array.isArray(s.menu_category_order) ? s.menu_category_order.map(String) : []);
    setLogoUrl(s.logo_url ?? null);
    setCoverUrl(s.cover_url ?? null);
  };

  const loadWorkspace = useCallback(async () => {
    if (!workspaceBranchId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [{ data, meta }, qrRows, tblRes, catRes] = await Promise.all([
        orderingAPI.getSettings(workspaceBranchId),
        orderingAPI.listQrTokens(workspaceBranchId).catch(() => [] as OrderingQrToken[]),
        diningAPI
          .listTablesForBranch(workspaceBranchId)
          .catch(() => ({ data: { tables: [] as DiningTable[] } })),
        categoriesAPI.getAll({ active: 1, per_page: 100 } as never).catch(() => null),
      ]);
      applySettings(data);
      setFeatureEnabled(meta?.feature_enabled !== false);
      setTokens(qrRows);
      const tblData = (tblRes as { data?: { tables?: DiningTable[] } })?.data?.tables ?? [];
      setTables(Array.isArray(tblData) ? tblData : []);
      if (catRes) {
        const catRows = extractArray<Category>(catRes);
        setCategories(catRows.map((row) => ({ id: String(row.id), name: String(row.name) })));
      }
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [workspaceBranchId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const orderedCategories = useMemo(() => {
    const byId = new Map(categories.map((item) => [item.id, item]));
    const picked: { id: string; name: string }[] = [];
    for (const id of menuCategoryOrder) {
      const row = byId.get(String(id));
      if (row) {
        picked.push(row);
        byId.delete(String(id));
      }
    }
    byId.forEach((row) => picked.push(row));
    return picked;
  }, [categories, menuCategoryOrder]);

  const moveCategory = (catId: string, delta: -1 | 1) => {
    const ids = orderedCategories.map((item) => item.id);
    const idx = ids.indexOf(catId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= ids.length) return;
    const swapped = [...ids];
    const tmp = swapped[idx]!;
    swapped[idx] = swapped[target]!;
    swapped[target] = tmp;
    setMenuCategoryOrder(swapped);
  };

  const pickImageAsset = async (target: 'logo' | 'cover') => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    const picked: PickedImage = {
      uri: asset.uri,
      name: asset.fileName ?? `${target}_${Date.now()}.jpg`,
      mimeType: asset.mimeType ?? 'image/jpeg',
    };
    if (target === 'logo') setPickedLogo(picked);
    else setPickedCover(picked);
  };

  const handleSave = async () => {
    if (saving || !workspaceBranchId) return;
    setSaving(true);
    try {
      if (pickedLogo) {
        const up = await orderingAPI.uploadLogo(pickedLogo, scope, workspaceBranchId);
        setLogoUrl(up.meta?.logo_url ?? up.data.logo_url ?? null);
        setPickedLogo(null);
      }
      if (pickedCover) {
        const up = await orderingAPI.uploadCover(pickedCover, scope, workspaceBranchId);
        setCoverUrl(up.meta?.cover_url ?? up.data.cover_url ?? null);
        setPickedCover(null);
      }
      const updated = await orderingAPI.updateSettings(
        {
          scope,
          preview_branch_id: workspaceBranchId,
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
          menu_category_order:
            menuCategoryOrder.length > 0
              ? menuCategoryOrder
              : orderedCategories.map((item) => item.id),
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

  const tokenStatusLabel = (st: string) => {
    if (st === 'active') return tx('نشط');
    if (st === 'revoked') return tx('ملغى');
    return st;
  };

  const channelLabel = (ch?: string) => {
    if (ch === 'pickup') return tx('استلام');
    if (ch === 'delivery') return tx('توصيل');
    return tx('طاولة');
  };

  const issuedShareText =
    latestIssued?.ordering_path ||
    (latestIssued?.plain_token ? `/order/${latestIssued.plain_token}` : null);

  return (
    <FormScreenLayout
      title={tx('إعدادات الطلب الذاتي QR')}
      onBack={navigation.goBack}
      saveLabel={tx('حفظ الإعدادات')}
      onSave={() => void handleSave()}
      saveLoading={saving}
      saveDisabled={!workspaceBranchId || loading}
    >
      {!featureEnabled ? (
        <AppBanner tone="warning" message={tx('ميزة الطلب الذاتي QR غير مفعلة في خطة المنشأة الحالية.')} />
      ) : null}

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
            <SwitchRow
              label={tx('تفعيل القائمة العامة (منشور)')}
              value={isPublished}
              onValueChange={setIsPublished}
            />
            <SwitchRow
              label={tx('الطلب من الطاولة (صالة)')}
              value={dineInEnabled}
              onValueChange={setDineInEnabled}
            />
            <SwitchRow
              label={tx('الاستلام من الفرع')}
              value={pickupEnabled}
              onValueChange={setPickupEnabled}
            />
            <SwitchRow
              label={tx('طلب توصيل')}
              value={deliveryEnabled}
              onValueChange={setDeliveryEnabled}
            />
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
            <AppInput
              label={tx('اسم العلامة بالعربية')}
              value={displayNameAr}
              onChangeText={setDisplayNameAr}
            />
            <AppInput
              label={tx('اسم العلامة بالإنجليزية')}
              value={displayNameEn}
              onChangeText={setDisplayNameEn}
            />
            <AppInput label={tx('الشعار النصي')} value={slogan} onChangeText={setSlogan} />
            <AppInput
              label={tx('لون العلامة الرئيسي (Hex)')}
              value={primaryColor}
              onChangeText={setPrimaryColor}
              placeholder="Hex RGB"
            />
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
              {TENANT_THEME_PRESETS.slice(0, 8).map((preset) => {
                const selected = primaryColor.toLowerCase() === preset.hex.toLowerCase();
                return (
                  <Pressable
                    key={preset.name}
                    accessibilityRole="button"
                    accessibilityLabel={preset.hex}
                    onPress={() => setPrimaryColor(preset.hex)}
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: radius.pill,
                      backgroundColor: preset.hex,
                      borderWidth: selected ? 3 : 1,
                      borderColor: selected ? c.text : c.border,
                    }}
                  />
                );
              })}
            </View>
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
              <AppButton
                title={pickedLogo ? `${tx('شعار جديد')}: ${pickedLogo.name}` : logoUrl ? tx('تغيير الشعار') : tx('رفع الشعار')}
                variant="outline"
                size="sm"
                onPress={() => void pickImageAsset('logo')}
              />
              <AppButton
                title={pickedCover ? `${tx('غلاف جديد')}: ${pickedCover.name}` : coverUrl ? tx('تغيير صورة الغلاف') : tx('رفع صورة الغلاف')}
                variant="outline"
                size="sm"
                onPress={() => void pickImageAsset('cover')}
              />
            </View>
          </FormSection>

          {orderedCategories.length > 0 ? (
            <MadarSection title={tx('ترتيب أقسام القائمة')}>
              <MadarSurface padded={false}>
                {orderedCategories.map((cat, idx) => (
                  <DenseRow
                    key={cat.id}
                    primary={cat.name}
                    secondary={`#${idx + 1}`}
                    showDivider={idx < orderedCategories.length - 1}
                    trailing={
                      <View style={{ ...flexRow, gap: 4 }}>
                        <Pressable
                          accessibilityRole="button"
                          disabled={idx === 0}
                          onPress={() => moveCategory(cat.id, -1)}
                          style={{ opacity: idx === 0 ? 0.3 : 1, padding: 4 }}
                        >
                          <MaterialIcons name="arrow-upward" size={18} color={c.text} />
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          disabled={idx === orderedCategories.length - 1}
                          onPress={() => moveCategory(cat.id, 1)}
                          style={{ opacity: idx === orderedCategories.length - 1 ? 0.3 : 1, padding: 4 }}
                        >
                          <MaterialIcons name="arrow-downward" size={18} color={c.text} />
                        </Pressable>
                      </View>
                    }
                  />
                ))}
              </MadarSurface>
            </MadarSection>
          ) : null}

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
              <AppButton
                title={tx('إصدار رمز QR')}
                loading={tokenBusy}
                onPress={() => void handleIssueToken()}
              />

              {issuedShareText ? (
                <MadarSurface style={{ gap: spacing.xs }}>
                  <Text style={{ ...textStart, color: c.success }}>
                    {tx('تم إصدار الرمز — احفظ الرابط الآن')}:
                  </Text>
                  <Text translate={false} style={{ ...textLtr, color: c.text }}>
                    {issuedShareText}
                  </Text>
                  <AppButton
                    title={tx('مشاركة الرابط')}
                    size="sm"
                    variant="outline"
                    onPress={() => void Share.share({ message: issuedShareText })}
                  />
                </MadarSurface>
              ) : null}
            </MadarSurface>

            {tokens.length > 0 ? (
              <MadarSurface padded={false}>
                {tokens.map((tok, i) => (
                  <View key={tok.id}>
                    <EntityRow
                      primary={tok.label || tok.dining_table?.name || channelLabel(tok.channel)}
                      secondary={
                        tok.dining_table
                          ? `${tx('طاولة')}: ${tok.dining_table.number ?? tok.dining_table.name}`
                          : channelLabel(tok.channel)
                      }
                      badgeLabel={tokenStatusLabel(tok.status)}
                      badgeTone={tok.status === 'active' ? 'success' : 'danger'}
                      showDivider={false}
                    />
                    {tok.status === 'active' ? (
                      <View
                        style={{
                          ...flexRow,
                          gap: spacing.xs,
                          paddingHorizontal: spacing.md,
                          paddingBottom: spacing.sm,
                        }}
                      >
                        <AppButton
                          title={tx('تجديد')}
                          variant="outline"
                          size="sm"
                          disabled={tokenBusy}
                          onPress={() => void handleRegenerate(tok)}
                        />
                        <AppButton
                          title={tx('إلغاء')}
                          variant="danger"
                          size="sm"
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

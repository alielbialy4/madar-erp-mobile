import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import { categoriesAPI } from '@/api/categories';
import { diningAPI } from '@/api/dining';
import { branchesManageAPI } from '@/api/branchesManage';
import { orderingAPI, type OrderingQrToken, type OrderingSettings } from '@/api/ordering';
import { AppBottomSheet, FormScreenLayout } from '@/components/layout';
import {
  AppBadge,
  AppButton,
  AppIcon,
  AppInput,
  AppSectionHeader,
  AppSelect,
  AppSegmentedControl,
} from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { FormSection, SwitchRow } from '@/components/forms';
import { DenseRow, EntityRow, FinancialValue, MadarSection, MadarSurface } from '@/components/madar';
import {
  AppBanner,
  AppErrorState,
  AppLoadingState,
  ConfirmDialog,
  useToast,
} from '@/components/feedback';
import { TENANT_THEME_PRESETS } from '@/constants/colors';
import { useColors } from '@/hooks/useColors';
import { usePermissions } from '@/hooks/usePermissions';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { hasFeature } from '@/utils/permissions';
import { useTu } from '@/i18n/useTu';
import { env } from '@/config/env';
import { extractArray } from '@/utils/data';
import { money } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { radius, spacing } from '@/constants/spacing';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import type { Category, DiningTable, PickedImage } from '@/types/api';
import type { BranchManageRow } from '@/types/branches';

function resolveOrderingPublicOrigin(serverOrigin?: string | null): string {
  const configured =
    serverOrigin?.trim() ||
    process.env.EXPO_PUBLIC_ORDERING_PUBLIC_ORIGIN?.trim() ||
    process.env.EXPO_PUBLIC_WEB_ORIGIN?.trim() ||
    '';
  if (configured) return configured.replace(/\/+$/, '');
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  const apiBase = String(env.apiUrl || '').replace(/\/?api\/?$/i, '').replace(/\/+$/, '');
  return apiBase || 'https://app.madar-pos.com';
}

function buildFullOrderingUrl(pathOrToken: string | null | undefined, origin: string): string | null {
  if (!pathOrToken) return null;
  const trimmed = pathOrToken.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const rel = trimmed.startsWith('/') ? trimmed : `/order/${trimmed}`;
  return `${origin}${rel}`;
}

export function OrderingSettingsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const tx = useTu();
  const toast = useToast();
  const { can } = usePermissions();
  const user = useAuthStore((s) => s.user);
  const qrFeatureAllowed = hasFeature(user, 'qr_table_ordering');
  const canManageOrdering = can(['manage_ordering']) && qrFeatureAllowed;
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);

  const [branches, setBranches] = useState<BranchManageRow[]>([]);
  const [workspaceBranchId, setWorkspaceBranchId] = useState<string>(activeBranch?.id ?? '');
  const [scope, setScope] = useState<'branch' | 'tenant'>('branch');
  const [serverPublicOrigin, setServerPublicOrigin] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewData, setPreviewData] = useState<Record<string, unknown> | null>(null);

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
      setServerPublicOrigin(meta?.public_origin ?? null);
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
    if (!canManageOrdering || saving || !workspaceBranchId) return;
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
          primary_color: primaryColor.trim() || null,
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

  const selectedChannelEnabled =
    (tokenChannel === 'dine_in' && dineInEnabled) ||
    (tokenChannel === 'pickup' && pickupEnabled) ||
    (tokenChannel === 'delivery' && deliveryEnabled);

  const handleIssueToken = async () => {
    if (!canManageOrdering || !workspaceBranchId || tokenBusy || !selectedChannelEnabled) return;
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

  const publicOrigin = useMemo(() => resolveOrderingPublicOrigin(serverPublicOrigin), [serverPublicOrigin]);
  const issuedShareText = useMemo(
    () =>
      buildFullOrderingUrl(
        latestIssued?.ordering_path || (latestIssued?.plain_token ? `/order/${latestIssued.plain_token}` : null),
        publicOrigin,
      ),
    [latestIssued, publicOrigin],
  );

  const handleOpenPreview = async () => {
    if (!workspaceBranchId || previewBusy) return;
    setPreviewBusy(true);
    setPreviewOpen(true);
    try {
      const data = await orderingAPI.previewMenu(workspaceBranchId);
      setPreviewData(data);
    } catch (err) {
      toast.error(normalizeApiError(err).message);
      setPreviewOpen(false);
    } finally {
      setPreviewBusy(false);
    }
  };

  const handlePrintQrCard = async (url: string, label?: string | null) => {
    const brandTitle = displayNameAr.trim() || displayNameEn.trim() || 'قائمة الطلب الذاتي';
    const sub = label?.trim() || tx('امسح الرمز أو افتح الرابط للطلب المباشر');
    const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"/><style>body{font-family:'Tajawal',sans-serif;text-align:center;padding:32px;direction:rtl}.card{border:2px solid ${c.text};border-radius:16px;padding:24px;max-width:420px;margin:0 auto}h1{margin:0 0 8px}p{color:${c.textMuted}}.url{direction:ltr;word-break:break-all;font-family:'Tajawal',sans-serif;background:${c.surfaceMuted};padding:12px;border-radius:8px;margin-top:16px}</style></head><body><div class="card"><h1>${brandTitle}</h1><p>${sub}</p><div class="url">${url}</div></div></body></html>`;
    try {
      await Print.printAsync({ html });
    } catch {
      await Share.share({ message: url }).catch(() => {});
    }
  };

  return (
    <FormScreenLayout
      title={tx('إعدادات الطلب الذاتي')}
      heroTitle={tx('بوابة الطلب الذاتي ورموز QR')}
      heroSubtitle={tx('تخصيص قنوات الطلب والهوية البصرية وإصدار رموز QR للطاولات والاستلام والتوصيل.')}
      heroBadge={
        <AppBadge
          label={isPublished ? tx('القائمة منشورة') : tx('مسودة غير منشورة')}
          tone={isPublished ? 'success' : 'warning'}
          dot
        />
      }
      actions={
        <AppButton
          title={tx('معاينة القائمة الحية')}
          variant="secondary"
          size="sm"
          leftIcon="visibility"
          loading={previewBusy}
          onPress={() => void handleOpenPreview()}
        />
      }
      onBack={navigation.goBack}
      onCancel={navigation.goBack}
      saveLabel={tx('حفظ الإعدادات')}
      onSave={() => void handleSave()}
      saveLoading={saving}
      saveDisabled={!canManageOrdering || !workspaceBranchId || loading}
    >
      {!canManageOrdering ? (
        <AppBanner tone="info" message={tx('عرض للقراءة فقط — تعديل إعدادات الطلب الذاتي وإصدار رموز QR يتطلب صلاحية إدارة الطلب الذاتي.')} />
      ) : null}
      {!featureEnabled ? (
        <AppBanner tone="warning" message={tx('ميزة الطلب الذاتي QR غير مفعلة في خطة المنشأة الحالية.')} />
      ) : null}

      {branches.length > 0 ? (
        <FormSection title={tx('نطاق الإعدادات')} subtitle={tx('حدد الفرع ونطاق تطبيق الإعدادات الحالية')} icon="settings">
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.md, alignItems: 'flex-end' }}>
            <View style={{ flex: 1.2, minWidth: 220 }}>
              <AppSelect
                label={tx('الفرع')}
                value={workspaceBranchId}
                onChange={setWorkspaceBranchId}
                options={branches.map((b) => ({ label: b.name, value: String(b.id) }))}
              />
            </View>
            <View style={{ flex: 1, minWidth: 220 }}>
              <AppSegmentedControl
                value={scope}
                onChange={(v) => setScope(v as 'branch' | 'tenant')}
                options={[
                  { value: 'branch', label: tx('الفرع المختار') },
                  { value: 'tenant', label: tx('افتراضي المنشأة') },
                ]}
              />
            </View>
          </View>
        </FormSection>
      ) : null}

      {loading ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={() => void loadWorkspace()} /> : null}

      {!loading && !error ? (
        <>
          <FormSection title={tx('القنوات والنشر')} subtitle={tx('تفعيل القنوات المتاحة للعملاء عبر القائمة الرقمية')} icon="storefront">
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
              <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.md }}>
                <View style={{ flex: 1, minWidth: 180 }}>
                  <AppInput
                    label={tx('مدة تجهيز التوصيل (دقيقة)')}
                    value={deliveryPrepMinutes}
                    onChangeText={setDeliveryPrepMinutes}
                    keyboardType="number-pad"
                  />
                </View>
                <View style={{ flex: 1, minWidth: 180 }}>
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

          <FormSection title={tx('الهوية والعلامة التجارية')} subtitle={tx('الاسم والشعار والألوان المعروضة للعميل')} icon="palette">
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.md }}>
              <View style={{ flex: 1, minWidth: 220 }}>
                <AppInput
                  label={tx('اسم العلامة بالعربية')}
                  value={displayNameAr}
                  onChangeText={setDisplayNameAr}
                />
              </View>
              <View style={{ flex: 1, minWidth: 220 }}>
                <AppInput
                  label={tx('اسم العلامة بالإنجليزية')}
                  value={displayNameEn}
                  onChangeText={setDisplayNameEn}
                />
              </View>
            </View>
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.md }}>
              <View style={{ flex: 1.4, minWidth: 220 }}>
                <AppInput label={tx('الشعار النصي')} value={slogan} onChangeText={setSlogan} />
              </View>
              <View style={{ flex: 1, minWidth: 180 }}>
                <AppInput
                  label={tx('لون العلامة الرئيسي (Hex)')}
                  value={primaryColor}
                  onChangeText={setPrimaryColor}
                  placeholder="Hex RGB"
                />
              </View>
            </View>
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs, alignItems: 'center' }}>
              {TENANT_THEME_PRESETS.slice(0, 8).map((preset) => {
                const selected = primaryColor.toLowerCase() === preset.hex.toLowerCase();
                return (
                  <Pressable
                    key={preset.name}
                    accessibilityRole="button"
                    accessibilityLabel={preset.hex}
                    onPress={() => setPrimaryColor(preset.hex)}
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: radius.pill,
                      backgroundColor: preset.hex,
                      borderWidth: selected ? 3 : 1,
                      borderColor: selected ? c.text : c.border,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {selected ? <AppIcon name="check" size={15} color={c.onPrimary} weight="bold" /> : null}
                  </Pressable>
                );
              })}
            </View>
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
              <AppButton
                title={pickedLogo ? `${tx('شعار جديد')}: ${pickedLogo.name}` : logoUrl ? tx('تغيير الشعار') : tx('رفع الشعار')}
                variant="secondary"
                size="sm"
                leftIcon="image"
                onPress={() => void pickImageAsset('logo')}
              />
              <AppButton
                title={pickedCover ? `${tx('غلاف جديد')}: ${pickedCover.name}` : coverUrl ? tx('تغيير صورة الغلاف') : tx('رفع صورة الغلاف')}
                variant="secondary"
                size="sm"
                leftIcon="panorama"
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
                    secondary={`\u2066\u200E#${idx + 1}\u2069`}
                    showDivider={idx < orderedCategories.length - 1}
                    trailing={
                      <View style={{ ...flexRow, gap: 4 }}>
                        <Pressable
                          accessibilityRole="button"
                          disabled={idx === 0}
                          onPress={() => moveCategory(cat.id, -1)}
                          style={{ opacity: idx === 0 ? 0.3 : 1, padding: 6 }}
                        >
                          <AppIcon name="arrow-upward" size={18} color={c.text} />
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          disabled={idx === orderedCategories.length - 1}
                          onPress={() => moveCategory(cat.id, 1)}
                          style={{ opacity: idx === orderedCategories.length - 1 ? 0.3 : 1, padding: 6 }}
                        >
                          <AppIcon name="arrow-downward" size={18} color={c.text} />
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
              <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.md }}>
                {tokenChannel === 'dine_in' ? (
                  <View style={{ flex: 1, minWidth: 200 }}>
                    <AppSelect
                      label={tx('الطاولة')}
                      value={selectedTableId}
                      onChange={setSelectedTableId}
                      options={[
                        { label: tx('اختر الطاولة'), value: '' },
                        ...tables.map((t) => ({ label: t.name || `\u2066\u200E#${t.number}\u2069`, value: String(t.id) })),
                      ]}
                    />
                  </View>
                ) : null}
                <View style={{ flex: 1.2, minWidth: 220 }}>
                  <AppInput
                    label={tx('وصف اختياري')}
                    value={tokenLabel}
                    onChangeText={setTokenLabel}
                    placeholder={tx('مثال: مدخل الصالة')}
                  />
                </View>
              </View>
              {!selectedChannelEnabled ? (
                <Text style={{ ...textStart, color: c.warning, fontSize: 12 }}>
                  {tx('فعّل هذه القناة واحفظ الإعدادات أولاً قبل إصدار رمز QR لها.')}
                </Text>
              ) : null}
              <View style={{ alignSelf: 'flex-start' }}>
                <AppButton
                  title={tx('إصدار رمز QR جديد')}
                  leftIcon="qr-code-2"
                  loading={tokenBusy}
                  disabled={!canManageOrdering || !selectedChannelEnabled}
                  onPress={() => void handleIssueToken()}
                />
              </View>

              {issuedShareText ? (
                <MadarSurface style={{ gap: spacing.xs }}>
                  <Text style={{ ...textStart, color: c.success }}>
                    {tx('تم إصدار الرمز — احفظ الرابط الآن')}:
                  </Text>
                  <Text translate={false} style={{ ...textLtr, color: c.text }}>
                    {issuedShareText}
                  </Text>
                  <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
                    <AppButton
                      title={tx('مشاركة الرابط')}
                      size="sm"
                      variant="secondary"
                      onPress={() => void Share.share({ message: issuedShareText })}
                    />
                    <AppButton
                      title={tx('طباعة بطاقة الطاولة / QR')}
                      size="sm"
                      variant="secondary"
                      onPress={() => void handlePrintQrCard(issuedShareText, latestIssued?.label)}
                    />
                  </View>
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
                    {tok.status === 'active' && canManageOrdering ? (
                      <View
                        style={{
                          ...flexRow,
                          flexWrap: 'wrap',
                          gap: spacing.xs,
                          paddingHorizontal: spacing.md,
                          paddingBottom: spacing.sm,
                        }}
                      >
                        {tok.ordering_path || tok.plain_token ? (
                          <AppButton
                            title={tx('طباعة / مشاركة')}
                            variant="secondary"
                            size="sm"
                            onPress={() => {
                              const full = buildFullOrderingUrl(
                                tok.ordering_path || `/order/${tok.plain_token}`,
                                publicOrigin,
                              );
                              if (full) void handlePrintQrCard(full, tok.label);
                            }}
                          />
                        ) : null}
                        <AppButton
                          title={tx('تجديد')}
                          variant="secondary"
                          size="sm"
                          disabled={tokenBusy}
                          onPress={() => void handleRegenerate(tok)}
                        />
                        <AppButton
                          title={tx('إلغاء الرمز')}
                          variant="dangerGhost"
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

      <AppBottomSheet
        visible={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={tx('معاينة القائمة العامة')}
        size="wide"
      >
        {previewBusy ? (
          <AppLoadingState />
        ) : previewData ? (
          <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.lg }}>
            <Text style={{ ...textStart, fontWeight: '800', color: c.text }}>
              {String(
                (previewData.restaurant as { display_name_ar?: string } | undefined)?.display_name_ar ??
                  displayNameAr ??
                  tx('القائمة العامة'),
              )}
            </Text>
            {Array.isArray(previewData.categories) && previewData.categories.length > 0 ? (
              (previewData.categories as Record<string, unknown>[]).map((cat, cIdx) => {
                const prods = Array.isArray(cat.products) ? (cat.products as Record<string, unknown>[]) : [];
                return (
                  <MadarSection key={String(cat.id ?? cIdx)} title={String(cat.name ?? 'قسم')}>
                    <MadarSurface padded={false}>
                      {prods.length === 0 ? (
                        <Text style={{ ...textStart, padding: spacing.md, color: c.textMuted }}>
                          {tx('لا توجد أصناف معروضة في هذا القسم')}
                        </Text>
                      ) : (
                        prods.map((p, pIdx) => (
                          <DenseRow
                            key={String(p.id ?? pIdx)}
                            primary={String(p.name ?? 'صنف')}
                            secondary={p.description ? String(p.description) : undefined}
                            trailing={<FinancialValue amount={Number(p.price ?? p.selling_price ?? 0)} currency="ج.م" level="inline" />}
                            showDivider={pIdx < prods.length - 1}
                          />
                        ))
                      )}
                    </MadarSurface>
                  </MadarSection>
                );
              })
            ) : (
              <Text style={{ ...textStart, color: c.textMuted }}>{tx('لا توجد أقسام متاحة للمعاينة حالياً.')}</Text>
            )}
          </ScrollView>
        ) : null}
      </AppBottomSheet>
    </FormScreenLayout>
  );
}

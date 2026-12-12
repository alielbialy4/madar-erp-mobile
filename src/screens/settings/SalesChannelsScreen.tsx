import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppScreen, ModuleHeader } from '@/components/layout';
import { SwitchRow } from '@/components/forms/FormSection';
import {
  AppBadge,
  AppButton,
  AppDecimalValueInput,
  AppIcon,
  AppIconButton,
  AppInput,
  AppSelect,
  AppText as Text,
} from '@/components/ui';
import { AppBanner, AppEmptyState, AppInlineAlert, AppLoadingState, useToast } from '@/components/feedback';
import { DenseRow, FinancialValue, MadarSurface } from '@/components/madar';
import { productsAPI } from '@/api/products';
import {
  salesChannelsAPI,
  type SalesChannelBranchSettings,
  type SalesChannelSettingsRow,
} from '@/api/salesChannels';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { canUseGlobalView, hasFeature, hasPermission } from '@/utils/permissions';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { Product } from '@/types/api';

type SettingsDraft = Omit<SalesChannelBranchSettings, 'pricing_version'>;

type ChannelSummary = Pick<SalesChannelSettingsRow, 'id' | 'slug' | 'name' | 'is_active'>;

type BranchChannelState = {
  branchId: string;
  branchName: string;
  channel: SalesChannelSettingsRow | null;
  draft: SettingsDraft;
};

const INITIAL_DRAFT: SettingsDraft = {
  is_enabled: false,
  markup_percent: 0,
  rounding_increment: 0,
  rounding_mode: 'nearest',
  requires_external_reference: false,
  delivery_responsibility: 'platform',
};

function draftKey(channelId: string, branchId: string): string {
  return `${channelId}:${branchId}`;
}

function slugifyChannelName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function SalesChannelsScreen({
  navigation,
}: {
  navigation: { goBack: () => void; canGoBack?: () => boolean };
}) {
  const c = useColors();
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const branches = useBranchStore((s) => s.branches);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);

  const canManageChannels = hasPermission(user, 'manage_sales_channels');
  const featureAllowed = hasFeature(user, 'sales_channels');
  const canAccess = canManageChannels && featureAllowed;
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const canSeeGlobal = canUseGlobalView(user);
  const useMultiBranchView = Boolean(viewMode === 'global' && canSeeGlobal);

  const accessibleBranches = useMemo(
    () => (branches ?? []).filter((b) => Boolean(b?.id)),
    [branches],
  );

  const scopedBranches = useMemo(() => {
    if (useMultiBranchView) return accessibleBranches;
    if (!activeBranch?.id) return [];
    const found = accessibleBranches.find((b) => String(b.id) === String(activeBranch.id));
    return found ? [found] : [activeBranch];
  }, [accessibleBranches, activeBranch, useMultiBranchView]);

  const seedBranchId = useMultiBranchView
    ? String(accessibleBranches[0]?.id ?? '') || null
    : activeBranch?.id
      ? String(activeBranch.id)
      : null;

  const [channels, setChannels] = useState<ChannelSummary[]>([]);
  const [branchRows, setBranchRows] = useState<Record<string, BranchChannelState[]>>({});
  const [drafts, setDrafts] = useState<Record<string, SettingsDraft>>({});
  const [products, setProducts] = useState<Array<{ id: number; name: string; code?: string | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [priceBranchByChannel, setPriceBranchByChannel] = useState<Record<string, string>>({});
  const [productIds, setProductIds] = useState<Record<string, string>>({});
  const [productPrices, setProductPrices] = useState<Record<string, string>>({});
  const loadRequestIdRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++loadRequestIdRef.current;
    if (!canAccess || scopedBranches.length === 0) {
      setChannels([]);
      setBranchRows({});
      setDrafts({});
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const productBranchId = String(scopedBranches[0]!.id);
      const [productResult, ...settingsResults] = await Promise.all([
        productsAPI.getAll({ per_page: 1000, page: 1, active: 1, branch_id: productBranchId }),
        ...scopedBranches.map((b) => salesChannelsAPI.getSettings(String(b.id))),
      ]);

      if (requestId !== loadRequestIdRef.current) return;

      const productRows = extractArray<Product>(productResult);
      setProducts(
        productRows
          .map((row) => {
            const rawCode = (row as { code?: string | null }).code ?? row.barcode ?? null;
            return {
              id: Number(row.id),
              name: String(row.name ?? ''),
              code: rawCode ? String(rawCode) : null,
            };
          })
          .filter((r) => r.id > 0),
      );

      const channelMap = new Map<string, ChannelSummary>();
      const nextBranchRows: Record<string, BranchChannelState[]> = {};
      const nextDrafts: Record<string, SettingsDraft> = {};
      const nextPriceBranches: Record<string, string> = {};

      scopedBranches.forEach((_branch, idx) => {
        const settings = settingsResults[idx];
        for (const ch of settings?.channels ?? []) {
          if (!channelMap.has(ch.id)) {
            channelMap.set(ch.id, {
              id: ch.id,
              slug: ch.slug,
              name: ch.name,
              is_active: ch.is_active,
            });
          }
        }
      });

      const channelList = Array.from(channelMap.values()).sort((a, b) => a.name.localeCompare(b.name));

      for (const ch of channelList) {
        nextBranchRows[ch.id] = scopedBranches.map((branch, idx) => {
          const bId = String(branch.id);
          const match = (settingsResults[idx]?.channels ?? []).find((r: SalesChannelSettingsRow) => r.id === ch.id) ?? null;
          const draft: SettingsDraft = {
            ...INITIAL_DRAFT,
            ...(match?.branch_settings ?? {}),
          };
          nextDrafts[draftKey(ch.id, bId)] = draft;
          return {
            branchId: bId,
            branchName: branch.name || branch.code || bId,
            channel: match,
            draft,
          };
        });
        nextPriceBranches[ch.id] = String(scopedBranches[0]!.id);
      }

      setChannels(channelList);
      setBranchRows(nextBranchRows);
      setDrafts(nextDrafts);
      setPriceBranchByChannel(nextPriceBranches);
    } catch (err) {
      if (requestId === loadRequestIdRef.current) {
        toast.error(normalizeApiError(err).message);
      }
    } finally {
      if (requestId === loadRequestIdRef.current) setLoading(false);
    }
  }, [canAccess, scopedBranches, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateDraft = (channelId: string, branchId: string, patch: Partial<SettingsDraft>) => {
    const key = draftKey(channelId, branchId);
    setDrafts((prev) => ({
      ...prev,
      [key]: { ...INITIAL_DRAFT, ...prev[key], ...patch },
    }));
  };

  const handleCreateChannel = async () => {
    if (!seedBranchId) {
      toast.error(t('salesChannels.selectBranch', { defaultValue: 'اختر فرعاً أولاً' }));
      return;
    }
    const name = newName.trim();
    const slug = (newSlug.trim() || slugifyChannelName(name)).toLowerCase();
    if (!name || !slug) {
      toast.error(t('salesChannels.createFailed', { defaultValue: 'أدخل اسم القناة والمعرّف النصي (Slug)' }));
      return;
    }
    setBusyId('create');
    try {
      await salesChannelsAPI.create({ slug, name, ...INITIAL_DRAFT }, seedBranchId);
      toast.success(t('salesChannels.created', { defaultValue: 'تم إنشاء قناة البيع بنجاح' }));
      setNewName('');
      setNewSlug('');
      setSlugTouched(false);
      await load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveBranchSettings = async (channelId: string, branchId: string) => {
    const key = draftKey(channelId, branchId);
    const draft = drafts[key] ?? INITIAL_DRAFT;
    setBusyId(key);
    try {
      await salesChannelsAPI.updateSettings(channelId, draft, branchId);
      toast.success(t('salesChannels.saved', { defaultValue: 'تم حفظ إعدادات القناة' }));
      await load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveOverridePrice = async (channelId: string) => {
    const branchId = priceBranchByChannel[channelId] || String(scopedBranches[0]?.id ?? '');
    const prodId = Number(productIds[channelId]);
    const price = Number(productPrices[channelId]);
    if (!branchId || !prodId || !Number.isFinite(price) || price < 0) {
      toast.error(t('salesChannels.chooseProductAndPrice', { defaultValue: 'اختر المنتج وأدخل سعراً صحيحاً' }));
      return;
    }
    setBusyId(`price:${channelId}`);
    try {
      await salesChannelsAPI.setProductPrice(channelId, prodId, price, branchId);
      toast.success(t('salesChannels.priceSaved', { defaultValue: 'تم حفظ سعر المنتج الخاص بالقناة' }));
      setProductPrices((prev) => ({ ...prev, [channelId]: '' }));
      await load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleClearOverridePrice = async (channelId: string, prodId: number) => {
    const branchId = priceBranchByChannel[channelId] || String(scopedBranches[0]?.id ?? '');
    if (!branchId) return;
    setBusyId(`price:${channelId}`);
    try {
      await salesChannelsAPI.clearProductPrice(channelId, prodId, branchId);
      toast.success(t('salesChannels.priceRemoved', { defaultValue: 'تم حذف السعر المخصص' }));
      await load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );

  const productOptions = useMemo(
    () => [
      { value: '', label: t('salesChannels.chooseProduct', { defaultValue: 'اختر منتجاً...' }) },
      ...products.map((p) => ({
        value: String(p.id),
        label: p.code ? `\u2068${p.name}\u2069 · \u2066${p.code}\u2069` : p.name,
      })),
    ],
    [products, t],
  );

  const singleBranchRaw = scopedBranches[0]?.name?.trim() ?? '—';
  const singleBranchClean = singleBranchRaw.startsWith('فرع ')
    ? `\u2068${singleBranchRaw}\u2069`
    : `فرع \u2068${singleBranchRaw}\u2069`;

  const subtitleText = useMultiBranchView
    ? lang.startsWith('fr')
      ? `Gestion des canaux de vente sur ${scopedBranches.length} succursales`
      : lang.startsWith('en')
        ? `Manage sales channels and custom prices across ${scopedBranches.length} branches`
        : `إدارة قنوات البيع والأسعار المخصصة عبر \u2066${scopedBranches.length}\u2069 فروع`
    : lang.startsWith('fr')
      ? `Gestion des canaux pour ${singleBranchRaw}`
      : lang.startsWith('en')
        ? `Manage sales channels for ${singleBranchRaw}`
        : `إدارة قنوات البيع — ${singleBranchClean}`;

  if (!canAccess) {
    return (
      <AppScreen title={t('salesChannels.title', { defaultValue: 'قنوات البيع' })} noHeader>
        <ModuleHeader
          eyebrow={t('nav.system', { defaultValue: 'النظام والإعدادات' })}
          title={t('salesChannels.title', { defaultValue: 'قنوات البيع' })}
          subtitle={subtitleText}
          onBack={navigation.canGoBack?.() !== false ? navigation.goBack : undefined}
          compact
        />
        <AppBanner
          tone="warning"
          message={
            !featureAllowed
              ? t('salesChannels.featureUnavailable', {
                  defaultValue: 'ميزة قنوات البيع غير مفعّلة في باقة الاشتراك الحالية.',
                })
              : t('salesChannels.permissionDenied', {
                  defaultValue: 'تتطلب هذه الشاشة صلاحية إدارة قنوات البيع.',
                })
          }
        />
      </AppScreen>
    );
  }

  return (
    <AppScreen
      title={t('salesChannels.title', { defaultValue: 'قنوات البيع' })}
      noHeader
      refreshing={loading}
      onRefresh={() => void load()}
    >
      <ModuleHeader
        eyebrow={t('nav.system', { defaultValue: 'النظام والإعدادات' })}
        title={t('salesChannels.title', { defaultValue: 'قنوات البيع' })}
        subtitle={subtitleText}
        onBack={navigation.canGoBack?.() !== false ? navigation.goBack : undefined}
        onRefresh={() => void load()}
        refreshing={loading}
        compact
      />

      {scopedBranches.length === 0 ? (
        <AppInlineAlert
          tone="warning"
          message={t('salesChannels.selectBranch', { defaultValue: 'اختر فرعاً لإدارة قنوات البيع.' })}
        />
      ) : null}

      {/* Add Sales Channel Card */}
      <MadarSurface style={styles.addCard}>
        <Text style={[styles.cardTitle, { color: c.text }]}>
          {t('salesChannels.addChannel', { defaultValue: 'إضافة قناة بيع خارجية أو مخصصة' })}
        </Text>
        <View style={styles.addFields}>
          <View style={styles.fieldCol}>
            <AppInput
              label={t('salesChannels.name', { defaultValue: 'اسم القناة' })}
              value={newName}
              onChangeText={(txt) => {
                setNewName(txt);
                if (!slugTouched) setNewSlug(slugifyChannelName(txt));
              }}
              placeholder={t('salesChannels.namePlaceholder', { defaultValue: 'مثال: Talabat / HungerStation' })}
              required
            />
          </View>
          <View style={styles.fieldCol}>
            <AppInput
              label={t('salesChannels.identifier', { defaultValue: 'المعرّف (Slug)' })}
              value={newSlug}
              onChangeText={(txt) => {
                setSlugTouched(true);
                setNewSlug(txt.toLowerCase().replace(/[^a-z0-9_-]/g, '-'));
              }}
              placeholder="talabat"
              autoCapitalize="none"
              required
            />
          </View>
          <AppButton
            title={t('salesChannels.add', { defaultValue: 'إضافة القناة' })}
            onPress={() => void handleCreateChannel()}
            loading={busyId === 'create'}
            disabled={!seedBranchId || !newName.trim()}
            leftIcon="add"
          />
        </View>
      </MadarSurface>

      {loading ? (
        <AppLoadingState />
      ) : channels.length === 0 ? (
        <MadarSurface>
          <AppEmptyState
            title={t('salesChannels.empty', { defaultValue: 'لا توجد قنوات بيع مضافة بعد' })}
          />
        </MadarSurface>
      ) : (
        channels.map((channel) => {
          const rows = branchRows[channel.id] ?? [];
          const priceBranchId = priceBranchByChannel[channel.id] || rows[0]?.branchId || '';
          const priceRow = rows.find((r) => r.branchId === priceBranchId);
          const overrides = priceRow?.channel?.product_prices ?? [];
          const enabledCount = rows.filter(
            (r) => (drafts[draftKey(channel.id, r.branchId)] ?? r.draft).is_enabled,
          ).length;

          return (
            <MadarSurface key={channel.id} style={styles.channelCard}>
              <View style={[styles.channelHeader, { borderBottomColor: c.borderSubtle }]}>
                <View style={styles.channelIdentity}>
                  <View
                    style={[
                      styles.channelIconWell,
                      { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder },
                    ]}
                  >
                    <AppIcon name="storefront" size={19} color={c.accent} weight="duotone" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <Text style={[styles.channelName, { color: c.text }]}>
                      {`\u2068${channel.name}\u2069`}
                    </Text>
                    <View
                      style={[
                        styles.slugPill,
                        { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
                      ]}
                    >
                      <Text translate={false} style={[styles.channelSlug, { color: c.textMuted }]}>
                        {`\u2066${channel.slug}\u2069`}
                      </Text>
                    </View>
                  </View>
                </View>

                <AppBadge
                  label={
                    useMultiBranchView
                      ? `\u2066${enabledCount}/${rows.length}\u2069 ${t('salesChannels.enabled', { defaultValue: 'مفعل' })}`
                      : enabledCount > 0
                        ? t('salesChannels.enabled', { defaultValue: 'مفعلة' })
                        : t('salesChannels.disabled', { defaultValue: 'معطلة' })
                  }
                  tone={enabledCount > 0 ? 'success' : 'neutral'}
                  dot
                />
              </View>

              <View style={styles.channelBody}>
                {rows.map((row) => {
                  const key = draftKey(channel.id, row.branchId);
                  const draft = drafts[key] ?? row.draft;
                  const saving = busyId === key;
                  return (
                    <View
                      key={row.branchId}
                      style={[
                        styles.branchSettingBox,
                        { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
                      ]}
                    >
                      <Text style={[styles.branchTitle, { color: c.text }]}>
                        {`\u2068${row.branchName}\u2069`}
                      </Text>
                      <SwitchRow
                        label={t('salesChannels.enabled', { defaultValue: 'تفعيل القناة في الفرع' })}
                        value={draft.is_enabled}
                        onValueChange={(is_enabled) => updateDraft(channel.id, row.branchId, { is_enabled })}
                      />
                      <View style={styles.markupRow}>
                        <View style={styles.markupFieldWrap}>
                          <AppDecimalValueInput
                            label={t('salesChannels.markupPercent', { defaultValue: 'نسبة الزيادة (%)' })}
                            value={draft.markup_percent}
                            onChangeValue={(v) =>
                              updateDraft(channel.id, row.branchId, {
                                markup_percent: Math.max(0, Math.min(1000, v ?? 0)),
                              })
                            }
                          />
                        </View>
                        <AppButton
                          title={t('Save', { defaultValue: 'حفظ' })}
                          size="default"
                          loading={saving}
                          leftIcon="check"
                          onPress={() => void handleSaveBranchSettings(channel.id, row.branchId)}
                        />
                      </View>
                    </View>
                  );
                })}

                {/* Product Price Overrides */}
                <View style={[styles.overridesSection, { borderTopColor: c.borderSubtle }]}>
                  <View style={styles.subHeaderRow}>
                    <Text style={[styles.subSectionTitle, { color: c.text }]}>
                      {t('salesChannels.productOverrides', { defaultValue: 'أسعار مخصصة للأصناف على القناة' })}
                    </Text>
                    {overrides.length > 0 ? (
                      <AppBadge label={String(overrides.length)} tone="info" />
                    ) : null}
                  </View>

                  {useMultiBranchView ? (
                    <View style={{ maxWidth: 340 }}>
                      <AppSelect
                        label={t('salesChannels.priceBranch', { defaultValue: 'فرع التسعير' })}
                        value={priceBranchId}
                        options={rows.map((r) => ({ value: r.branchId, label: r.branchName }))}
                        onChange={(val) =>
                          setPriceBranchByChannel((prev) => ({ ...prev, [channel.id]: val }))
                        }
                      />
                    </View>
                  ) : null}

                  <View style={styles.overrideFormRow}>
                    <View style={{ flex: 1.5, minWidth: 200 }}>
                      <AppSelect
                        label={t('salesChannels.chooseProduct', { defaultValue: 'المنتج' })}
                        value={productIds[channel.id] ?? ''}
                        options={productOptions}
                        onChange={(val) =>
                          setProductIds((prev) => ({ ...prev, [channel.id]: val }))
                        }
                      />
                    </View>
                    <View style={{ width: 170 }}>
                      <AppInput
                        label={t('salesChannels.exactPrice', { defaultValue: 'السعر المخصص' })}
                        value={productPrices[channel.id] ?? ''}
                        onChangeText={(val) =>
                          setProductPrices((prev) => ({ ...prev, [channel.id]: val }))
                        }
                        placeholder="0.00"
                        keyboardType="decimal-pad"
                      />
                    </View>
                    <AppButton
                      title={t('salesChannels.setOverride', { defaultValue: 'تعيين السعر' })}
                      variant="secondary"
                      size="default"
                      leftIcon="sell"
                      loading={busyId === `price:${channel.id}`}
                      onPress={() => void handleSaveOverridePrice(channel.id)}
                    />
                  </View>

                  {overrides.length > 0 ? (
                    <View style={[styles.overridesList, { borderColor: c.borderSubtle }]}>
                      {overrides.map((ov, idx) => (
                        <DenseRow
                          key={ov.product_id}
                          showDivider={idx < overrides.length - 1}
                          leading={
                            <View
                              style={[
                                styles.overrideIconWell,
                                { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
                              ]}
                            >
                              <AppIcon name="sell" size={16} color={c.accent} weight="duotone" />
                            </View>
                          }
                          primary={`\u2068${ov.product_name || productById.get(ov.product_id)?.name || `#${ov.product_id}`}\u2069`}
                          trailing={
                            <View style={styles.overrideTrailing}>
                              <FinancialValue amount={ov.price} currency="ج.م" level="inline" />
                              <AppIconButton
                                icon="delete-outline"
                                variant="danger"
                                size={18}
                                accessibilityLabel={t('salesChannels.removeOverride', { defaultValue: 'حذف السعر المخصص' })}
                                onPress={() => void handleClearOverridePrice(channel.id, ov.product_id)}
                              />
                            </View>
                          }
                        />
                      ))}
                    </View>
                  ) : (
                    <Text style={[styles.emptyOverrides, { color: c.textMuted }]}>
                      {t('salesChannels.noOverrides', {
                        defaultValue: 'لا توجد أسعار مخصصة؛ يُطبّق سعر الفرع مع نسبة الزيادة.',
                      })}
                    </Text>
                  )}
                </View>
              </View>
            </MadarSurface>
          );
        })
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  addCard: {
    gap: spacing.md,
  },
  cardTitle: {
    ...textStart,
    fontSize: typography.cardTitle,
    fontFamily: fonts.bold,
  },
  addFields: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: spacing.md,
  },
  fieldCol: {
    flex: 1,
    minWidth: 190,
  },
  channelCard: {
    padding: 0,
  },
  channelHeader: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  channelIdentity: {
    ...flexRow,
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    gap: spacing.md,
  },
  channelIconWell: {
    width: 42,
    height: 42,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  channelName: {
    ...textStart,
    fontSize: typography.h4,
    fontFamily: fonts.bold,
  },
  slugPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.badge,
    borderWidth: 1,
  },
  channelSlug: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.medium,
  },
  channelBody: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  branchSettingBox: {
    padding: spacing.md,
    borderRadius: radius.button,
    borderWidth: 1,
    gap: spacing.sm + 2,
  },
  branchTitle: {
    ...textStart,
    fontSize: typography.body,
    fontFamily: fonts.bold,
  },
  markupRow: {
    ...flexRow,
    alignItems: 'flex-end',
    gap: spacing.md,
    flexWrap: 'wrap',
  },
  markupFieldWrap: {
    width: 220,
    maxWidth: '100%',
  },
  overridesSection: {
    borderTopWidth: 1,
    paddingTop: spacing.md,
    gap: spacing.sm + 2,
  },
  subHeaderRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
  },
  subSectionTitle: {
    ...textStart,
    fontSize: typography.controlLabel,
    fontFamily: fonts.bold,
  },
  overrideFormRow: {
    ...flexRow,
    alignItems: 'flex-end',
    flexWrap: 'wrap',
    gap: spacing.sm + 2,
  },
  overridesList: {
    borderWidth: 1,
    borderRadius: radius.button,
    overflow: 'hidden',
  },
  overrideIconWell: {
    width: 34,
    height: 34,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  overrideTrailing: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  emptyOverrides: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.regular,
  },
});

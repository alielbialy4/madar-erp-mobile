import React, { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import type { CartLineSelectedOption, Product } from '@/types/api';
import { AppBottomSheet } from '@/components/layout';
import { AppButton, AppIcon } from '@/components/ui';
import { PosSheetHeader, usePosSheetStyles } from '@/components/pos/posSheetUi';
import { useColors } from '@/hooks/useColors';
import { FinancialValue } from '@/components/madar';
import { flexRow, textLtr, textStart, appWritingDirection } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { money, numberText } from '@/utils/format';
import { resolveMediaUrl } from '@/utils/media';
import { unitSellingPrice } from '@/utils/posUnitPrice';
import { buildCatalogLinePricing } from '@/utils/cartPricing';

type Props = {
  visible: boolean;
  product: Product | null;
  variant?: { id: string; name?: string | null } | null;
  unitId?: number | null;
  salesChannelId?: string | null;
  onClose: () => void;
  onConfirm: (options: CartLineSelectedOption[]) => void;
};

export function ModifierPickerSheet({ visible, product, variant, unitId, salesChannelId, onClose, onConfirm }: Props) {
  const c = useColors();
  const s = usePosSheetStyles();
  const [selected, setSelected] = useState<Record<number, number[]>>({});
  const [errors, setErrors] = useState<string[]>([]);

  const activeGroups = useMemo(() => {
    if (!product?.option_groups) return [];
    return [...product.option_groups]
      .filter((g) => g.is_active !== false && g.options && g.options.some((o) => o.is_active !== false))
      .map((g) => ({
        ...g,
        options: [...(g.options ?? [])]
          .filter((o) => o.is_active !== false)
          .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
      }))
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  }, [product]);

  const thumb = product?.image ? resolveMediaUrl(product.image) : null;

  const selectedOptionGroups = useMemo<CartLineSelectedOption[]>(() => {
    if (!product) return [];
    return activeGroups
      .filter((group) => selected[group.id]?.length)
      .map((group) => ({
        product_option_group_id: group.id,
        group_title: group.title,
        pricing_type: group.pricing_type,
        price_behavior: group.price_behavior ?? 'additive',
        group_price: group.group_price ? Number(group.group_price) : undefined,
        options: (selected[group.id] ?? []).map((optionId, idx) => {
          const option = group.options!.find((candidate) => candidate.id === optionId)!;
          const rawPrice = Number(option.price ?? 0) || 0;
          return {
            product_option_id: option.id,
            name: option.name,
            option_price: rawPrice,
            applied_price:
              group.price_behavior === 'defines_base_price' || group.pricing_type === 'free'
                ? 0
                : group.pricing_type === 'group_price'
                  ? idx === 0
                    ? Number(group.group_price ?? 0) || 0
                    : 0
                  : rawPrice,
          };
        }),
      }));
  }, [activeGroups, product, selected]);

  const hasRequiredPriceSelection = !activeGroups.some(
    (group) => group.price_behavior === 'defines_base_price' && group.is_required && !selected[group.id]?.length,
  );
  const previewUnitPrice = product
    ? buildCatalogLinePricing(product, variant?.id, unitId, selectedOptionGroups, salesChannelId).fullUnitPrice
    : 0;

  useEffect(() => {
    if (!visible) return;
    setSelected({});
    setErrors([]);
  }, [product?.id, visible]);

  const toggleSingle = (groupId: number, optionId: number) => {
    setSelected((prev) => {
      const current = prev[groupId] ?? [];
      return { ...prev, [groupId]: current.includes(optionId) ? [] : [optionId] };
    });
    setErrors([]);
  };

  const toggleMultiple = (groupId: number, optionId: number) => {
    setSelected((prev) => {
      const current = prev[groupId] ?? [];
      return {
        ...prev,
        [groupId]: current.includes(optionId) ? current.filter((id) => id !== optionId) : [...current, optionId],
      };
    });
    setErrors([]);
  };

  const validate = (): string[] => {
    const msgs: string[] = [];
    for (const group of activeGroups) {
      const count = selected[group.id]?.length ?? 0;
      if (group.is_required && count === 0) {
        msgs.push(`«${group.title}» مطلوب — اختر خياراً واحداً على الأقل`);
        continue;
      }
      if (count === 0) continue;
      if (group.selection_type === 'single' && count > 1) {
        msgs.push(`«${group.title}» — اختيار واحد فقط`);
      }
      if (group.min_selections != null && count < group.min_selections) {
        msgs.push(`«${group.title}» — اختر ${group.min_selections} على الأقل`);
      }
      if (group.max_selections != null && count > group.max_selections) {
        msgs.push(`«${group.title}» — الحد الأقصى ${group.max_selections}`);
      }
    }
    return msgs;
  };

  const handleConfirm = () => {
    const validationErrors = validate();
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }
    onConfirm(selectedOptionGroups);
    setSelected({});
    setErrors([]);
  };

  const handleClose = () => {
    setSelected({});
    setErrors([]);
    onClose();
  };

  return (
    <AppBottomSheet
      visible={visible}
      onClose={handleClose}
      footer={
        <View style={{ gap: spacing.sm }}>
          <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ ...textStart, color: c.textMuted, fontSize: typography.small, fontFamily: fonts.medium }}>
              {hasRequiredPriceSelection ? 'سعر الوحدة قبل الخصم والضريبة' : 'اختر السعر أولاً'}
            </Text>
            {hasRequiredPriceSelection ? (
              <FinancialValue amount={previewUnitPrice} currency="ج.م" level="value" />
            ) : null}
          </View>
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <AppButton title="إلغاء" variant="secondary" onPress={handleClose} fullWidth />
            </View>
            <View style={{ flex: 2 }}>
              <AppButton title="إضافة إلى السلة" onPress={handleConfirm} fullWidth />
            </View>
          </View>
        </View>
      }
    >
      <View style={{ gap: spacing.md }}>
        {product ? (
          <View
            style={[
              flexRow,
              {
                alignItems: 'center',
                gap: spacing.md,
                padding: spacing.sm,
                borderRadius: radius.xxl,
                backgroundColor: c.surfaceMuted,
                borderWidth: 1,
                borderColor: c.borderSubtle,
              },
            ]}
          >
            {thumb ? (
              <Image source={{ uri: thumb }} style={{ width: 56, height: 56, borderRadius: radius.xl }} resizeMode="cover" />
            ) : (
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: radius.xl,
                  backgroundColor: c.surfaceMuted,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppIcon name="fastfood" size={28} color={c.textCaption} />
              </View>
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ ...textStart, fontSize: typography.sectionTitle, fontFamily: fonts.bold, color: c.text }}>
                {product.name}
              </Text>
              <Text style={{ ...textStart, fontSize: typography.small, fontFamily: fonts.medium, color: c.textMuted }}>
                {product.option_groups?.some((group) => group.price_behavior === 'defines_base_price')
                  ? `السعر حسب الاختيار${variant?.name ? ` · ${variant.name}` : ''} · اختر الخيارات`
                  : `${money(unitSellingPrice(product, variant?.id, unitId))} · اختر الخيارات`}
              </Text>
            </View>
          </View>
        ) : (
          <PosSheetHeader title="خيارات المنتج" />
        )}

        {errors.length > 0 ? (
          <View style={s.errorBanner}>
            {errors.map((e, i) => (
              <Text key={i} style={s.errorText}>
                {e}
              </Text>
            ))}
          </View>
        ) : null}

        <View style={{ gap: spacing.md }}>
          {activeGroups.length > 0 ? (
            activeGroups.map((group) => {
              const groupSelection = selected[group.id] ?? [];
              return (
                <View key={group.id} style={[s.sectionCard, { backgroundColor: c.surface }]}>
                  <View style={[flexRow, { alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }]}>
                    <Text style={{ fontSize: typography.body, fontFamily: fonts.bold, color: c.text, ...textStart }}>
                      {group.title}
                    </Text>
                    {group.is_required ? (
                      <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: c.softDanger }}>
                        <Text style={{ fontSize: 10, fontFamily: fonts.bold, color: c.danger }}>مطلوب</Text>
                      </View>
                    ) : (
                      <Text style={{ fontSize: typography.tiny, color: c.textCaption }}>اختياري</Text>
                    )}
                    <Text style={{ fontSize: typography.tiny, color: c.textMuted }}>
                      {group.selection_type === 'single' ? 'اختيار واحد' : 'متعدد'}
                    </Text>
                    {groupSelection.length > 0 ? (
                      <Text style={{ fontSize: typography.tiny, fontFamily: fonts.bold, color: c.accent }}>
                        محدد: {numberText(groupSelection.length)}
                      </Text>
                    ) : null}
                  </View>
                  {group.pricing_type === 'group_price' && Number(group.group_price ?? 0) > 0 ? (
                    <Text style={{ ...textStart, color: c.textMuted, fontSize: typography.tiny, fontFamily: fonts.medium }}>
                      سعر المجموعة: {money(group.group_price)}
                    </Text>
                  ) : null}
                  <View style={[flexRow, { flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm }]}>
                    {group.options!.map((opt) => {
                      const isSelected = groupSelection.includes(opt.id);
                      const rawOptionPrice = Number(opt.price ?? 0) || 0;
                      const choiceUnitPrice = group.price_behavior === 'defines_base_price' && product
                        ? buildCatalogLinePricing(
                            product,
                            variant?.id,
                            unitId,
                            [
                              {
                                product_option_group_id: group.id,
                                group_title: group.title,
                                pricing_type: group.pricing_type,
                                price_behavior: 'defines_base_price',
                                options: [{ product_option_id: opt.id, name: opt.name, option_price: rawOptionPrice, applied_price: 0 }],
                              },
                            ],
                            salesChannelId,
                          ).baseUnitPrice
                        : rawOptionPrice;
                      const priceDelta = rawOptionPrice;
                      return (
                        <Pressable
                          key={opt.id}
                          onPress={() =>
                            group.selection_type === 'single'
                              ? toggleSingle(group.id, opt.id)
                              : toggleMultiple(group.id, opt.id)
                          }
                          style={{
                            minHeight: 44,
                            minWidth: 112,
                            flexGrow: 1,
                            flexBasis: '46%',
                            paddingHorizontal: spacing.md,
                            paddingVertical: spacing.sm,
                            borderRadius: radius.lg,
                            borderWidth: 1.5,
                            borderColor: isSelected ? c.accent : c.border,
                            backgroundColor: isSelected ? c.accentSoft : c.surfaceMuted,
                            ...flexRow,
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: spacing.sm,
                          }}
                        >
                          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                            <Text
                              style={{
                                fontSize: typography.small,
                                fontFamily: fonts.bold,
                                color: isSelected ? c.accent : c.text,
                                writingDirection: appWritingDirection,
                              }}
                              numberOfLines={2}
                            >
                              {opt.name}
                            </Text>
                            {(priceDelta > 0 || group.price_behavior === 'defines_base_price') && group.pricing_type !== 'group_price' ? (
                              group.price_behavior === 'defines_base_price' ? (
                                <Text style={{ ...textStart, color: c.textMuted, fontSize: typography.tiny, fontFamily: fonts.medium }}>
                                  {`سعر ${money(choiceUnitPrice)}`}
                                </Text>
                              ) : (
                                <FinancialValue
                                  amount={priceDelta}
                                  currency="ج.م"
                                  level="mini"
                                  tone="muted"
                                  showSign
                                  align="start"
                                />
                              )
                            ) : null}
                          </View>
                          <AppIcon
                            name={isSelected ? 'check-circle' : 'radio-button-unchecked'}
                            size={20}
                            color={isSelected ? c.accent : c.textCaption}
                            weight={isSelected ? 'fill' : 'regular'}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })
          ) : (
            <Text style={{ ...textStart, color: c.textMuted, paddingVertical: spacing.lg }}>لا توجد خيارات لهذا المنتج</Text>
          )}
        </View>
      </View>
    </AppBottomSheet>
  );
}

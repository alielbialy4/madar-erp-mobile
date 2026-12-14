import React, { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { AppBadge, AppButton, AppDecimalValueInput, AppIcon, AppInput, AppSelect, AppSwitch } from '@/components/ui';
import { AppEmptyState } from '@/components/feedback';
import { MadarSurface } from '@/components/madar';
import { OPTION_GROUPS_HELPER_AR } from './productFormLabels';
import { flexRow, appTextAlignStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { ProductOptionGroupInput, ProductOptionInput } from '@/types/api';
import { useColors } from '@/hooks/useColors';
import { money, numberText } from '@/utils/format';

type Props = {
  value: ProductOptionGroupInput[];
  onChange: (next: ProductOptionGroupInput[]) => void;
};

const newOption = (): ProductOptionInput => ({ name: '', price: 0, is_active: true });
const newGroup = (): ProductOptionGroupInput => ({
  title: '',
  selection_type: 'single',
  pricing_type: 'free',
  price_behavior: 'additive',
  is_required: false,
  is_active: true,
  options: [newOption()],
});

function moveItem<T>(arr: T[], from: number, to: number): T[] {
  if (to < 0 || to >= arr.length) return arr;
  const next = [...arr];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function ProductOptionGroupsEditor({ value, onChange }: Props) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const twoCol = width >= 720;
  const groups = value.length > 0 ? value : [];
  const [expandedIndex, setExpandedIndex] = useState<number | null>(() => (value.length === 1 ? 0 : null));

  const updateGroup = (idx: number, patch: Partial<ProductOptionGroupInput>) => {
    onChange(
      groups.map((g, i) => {
        if (i !== idx) return g;
        const updated = { ...g, ...patch };
        return updated.price_behavior === 'defines_base_price'
          ? {
              ...updated,
              selection_type: 'single',
              pricing_type: 'per_option',
              group_price: null,
              is_required: true,
              min_selections: 1,
              max_selections: 1,
              is_active: true,
            }
          : updated;
      }),
    );
  };

  const addGroup = () => {
    const next = [...groups, newGroup()];
    onChange(next);
    setExpandedIndex(next.length - 1);
  };

  return (
    <View style={{ gap: spacing.md }}>
      <MadarSurface style={styles.toolbarCard}>
        <Text style={{ flex: 1, color: c.textMuted, fontSize: typography.small, textAlign: appTextAlignStart }}>
          {OPTION_GROUPS_HELPER_AR}
        </Text>
        <AppButton title="إضافة مجموعة" leftIcon="add" size="sm" onPress={addGroup} />
      </MadarSurface>

      {groups.length === 0 ? (
        <MadarSurface>
          <AppEmptyState
            title="لا توجد مجموعات خيارات أو إضافات"
            message="أضف مجموعة خيارات (مثل الحجم، صوص إضافي، أو اختيارات التحضير) لتظهر عند البيع."
            ctaLabel="إضافة أول مجموعة"
            onCtaPress={addGroup}
          />
        </MadarSurface>
      ) : null}

      {groups.map((group, gi) => {
        const expanded = expandedIndex === gi;
        const groupLabel = group.title.trim() || `مجموعة ${numberText(gi + 1)}`;
        const optList = group.options ?? [];

        return (
          <MadarSurface key={gi} style={{ gap: spacing.md }}>
            <Pressable
              onPress={() => setExpandedIndex(expanded ? null : gi)}
              style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}
            >
              <View style={{ ...flexRow, alignItems: 'center', gap: spacing.sm, flex: 1 }}>
                <View
                  style={[
                    styles.groupWell,
                    { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder },
                  ]}
                >
                  <AppIcon name="tune" size={18} color={c.primary} weight="duotone" />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ ...flexRow, flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs }}>
                    <Text style={{ color: c.text, fontFamily: fonts.bold, fontSize: typography.body, textAlign: appTextAlignStart }}>
                      {groupLabel}
                    </Text>
                    <AppBadge
                      label={group.is_required ? 'إلزامي' : 'اختياري'}
                      tone={group.is_required ? 'warning' : 'neutral'}
                    />
                    {group.is_active === false ? <AppBadge label="معطل" tone="danger" /> : null}
                  </View>
                  <Text style={{ color: c.textMuted, fontSize: typography.caption, fontFamily: fonts.medium, textAlign: appTextAlignStart }}>
                    {`${numberText(optList.length)} خيار · ${group.selection_type === 'multiple' ? 'اختيار متعدد' : 'اختيار واحد'}`}
                  </Text>
                </View>
              </View>

              <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs }}>
                <Pressable
                  onPress={() => onChange(moveItem(groups, gi, gi - 1))}
                  disabled={gi === 0}
                  style={[styles.orderBtn, { borderColor: c.borderSubtle, backgroundColor: c.surfaceMuted }, gi === 0 && { opacity: 0.35 }]}
                >
                  <AppIcon name="keyboard-arrow-up" size={18} color={c.text} />
                </Pressable>
                <Pressable
                  onPress={() => onChange(moveItem(groups, gi, gi + 1))}
                  disabled={gi === groups.length - 1}
                  style={[styles.orderBtn, { borderColor: c.borderSubtle, backgroundColor: c.surfaceMuted }, gi === groups.length - 1 && { opacity: 0.35 }]}
                >
                  <AppIcon name="keyboard-arrow-down" size={18} color={c.text} />
                </Pressable>
                <AppIcon name={expanded ? 'expand-less' : 'expand-more'} size={22} color={c.textMuted} />
              </View>
            </Pressable>

            {!expanded && optList.length > 0 ? (
              <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
                {optList.map((opt, oi) => (
                  <View
                    key={oi}
                    style={[styles.optPreviewPill, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}
                  >
                    <Text style={{ fontFamily: fonts.bold, fontSize: typography.caption, color: c.textSecondary }}>
                      {opt.name.trim() || `خيار ${numberText(oi + 1)}`}
                      {group.pricing_type === 'per_option' && Number(opt.price ?? 0) > 0
                        ? ` (+${money(opt.price ?? 0)})`
                        : ''}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            {expanded ? (
              <View style={{ gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.borderSubtle }}>
                <View style={{ flexDirection: twoCol ? 'row' : 'column', gap: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <AppInput
                      label="عنوان المجموعة *"
                      value={group.title}
                      onChangeText={(title) => updateGroup(gi, { title })}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppSelect
                      label="طريقة احتساب السعر"
                      value={group.price_behavior ?? 'additive'}
                      options={[
                        { label: 'تضاف إلى سعر المنتج', value: 'additive' },
                        { label: 'الاختيار يحدد سعر المنتج', value: 'defines_base_price' },
                      ]}
                      onChange={(price_behavior) =>
                        updateGroup(gi, { price_behavior: price_behavior as ProductOptionGroupInput['price_behavior'] })
                      }
                    />
                  </View>
                </View>

                {group.price_behavior === 'defines_base_price' ? (
                  <Text style={{ color: c.textMuted, fontSize: typography.caption, textAlign: appTextAlignStart }}>
                    هذا الاختيار الإجباري الواحد يحدد سعر الصنف الأساسي؛ الإضافات الأخرى تظل مبالغ تضاف إليه.
                  </Text>
                ) : (
                  <View style={{ flexDirection: twoCol ? 'row' : 'column', gap: spacing.sm }}>
                    <View style={{ flex: 1 }}>
                      <AppSelect
                        label="نوع الاختيار"
                        value={group.selection_type}
                        options={[
                          { label: 'اختيار واحد', value: 'single' },
                          { label: 'اختيار متعدد', value: 'multiple' },
                        ]}
                        onChange={(selection_type) =>
                          updateGroup(gi, { selection_type: selection_type as 'single' | 'multiple' })
                        }
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppSelect
                        label="التسعير"
                        value={group.pricing_type}
                        options={[
                          { label: 'مجاني', value: 'free' },
                          { label: 'سعر لكل خيار', value: 'per_option' },
                          { label: 'سعر موحد للمجموعة', value: 'group_price' },
                        ]}
                        onChange={(pricing_type) =>
                          updateGroup(gi, { pricing_type: pricing_type as ProductOptionGroupInput['pricing_type'] })
                        }
                      />
                    </View>
                  </View>
                )}

                {group.price_behavior !== 'defines_base_price' && group.pricing_type === 'group_price' ? (
                  <AppDecimalValueInput
                    label="سعر المجموعة"
                    value={group.group_price ?? null}
                    allowNull
                    onChangeValue={(group_price) => updateGroup(gi, { group_price })}
                  />
                ) : null}

                {group.price_behavior !== 'defines_base_price' && group.selection_type === 'multiple' ? (
                  <View style={{ ...flexRow, gap: spacing.sm }}>
                    <View style={{ flex: 1 }}>
                      <AppInput
                        label="الحد الأدنى للاختيار"
                        value={String(group.min_selections ?? '')}
                        onChangeText={(t) => updateGroup(gi, { min_selections: t ? Number(t) : null })}
                        keyboardType="number-pad"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppInput
                        label="الحد الأقصى للاختيار"
                        value={String(group.max_selections ?? '')}
                        onChangeText={(t) => updateGroup(gi, { max_selections: t ? Number(t) : null })}
                        keyboardType="number-pad"
                      />
                    </View>
                  </View>
                ) : null}

                <View style={{ flexDirection: twoCol ? 'row' : 'column', gap: spacing.sm }}>
                  <View style={[styles.switchPill, { flex: 1, backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                    <Text style={{ color: c.text, fontFamily: fonts.bold, fontSize: typography.small }}>اختيار إلزامي</Text>
                    <AppSwitch
                      disabled={group.price_behavior === 'defines_base_price'}
                      value={Boolean(group.is_required)}
                      onValueChange={(is_required) => updateGroup(gi, { is_required })}
                      accessibilityLabel="إلزامي"
                    />
                  </View>
                  <View style={[styles.switchPill, { flex: 1, backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                    <Text style={{ color: c.text, fontFamily: fonts.bold, fontSize: typography.small }}>المجموعة نشطة</Text>
                    <AppSwitch
                      disabled={group.price_behavior === 'defines_base_price'}
                      value={group.is_active !== false}
                      onValueChange={(is_active) => updateGroup(gi, { is_active })}
                      accessibilityLabel="نشط"
                    />
                  </View>
                </View>

                {optList.map((opt, oi) => (
                  <View
                    key={oi}
                    style={[
                      styles.optionCard,
                      { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
                    ]}
                  >
                    <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs }}>
                      <Text style={{ color: c.textSecondary, fontFamily: fonts.bold, fontSize: typography.small }}>
                        {`خيار رقم ${numberText(oi + 1)}`}
                      </Text>
                      <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs }}>
                        <Pressable
                          onPress={() => updateGroup(gi, { options: moveItem(optList, oi, oi - 1) })}
                          disabled={oi === 0}
                          style={[styles.orderBtn, { borderColor: c.borderSubtle, backgroundColor: c.surface }, oi === 0 && { opacity: 0.35 }]}
                        >
                          <AppIcon name="keyboard-arrow-up" size={16} color={c.text} />
                        </Pressable>
                        <Pressable
                          onPress={() => updateGroup(gi, { options: moveItem(optList, oi, oi + 1) })}
                          disabled={oi === optList.length - 1}
                          style={[styles.orderBtn, { borderColor: c.borderSubtle, backgroundColor: c.surface }, oi === optList.length - 1 && { opacity: 0.35 }]}
                        >
                          <AppIcon name="keyboard-arrow-down" size={16} color={c.text} />
                        </Pressable>
                        <AppSwitch
                          value={opt.is_active !== false}
                          accessibilityLabel="نشط"
                          onValueChange={(is_active) => {
                            const options = [...optList];
                            options[oi] = { ...options[oi], is_active };
                            updateGroup(gi, { options });
                          }}
                        />
                        {optList.length > 1 ? (
                          <AppButton
                            title="حذف"
                            size="sm"
                            variant="dangerGhost"
                            onPress={() => updateGroup(gi, { options: optList.filter((_, i) => i !== oi) })}
                          />
                        ) : null}
                      </View>
                    </View>

                    <View style={{ flexDirection: twoCol && group.pricing_type === 'per_option' ? 'row' : 'column', gap: spacing.sm }}>
                      <View style={{ flex: 1 }}>
                        <AppInput
                          label="اسم الخيار"
                          value={opt.name}
                          onChangeText={(name) => {
                            const options = [...optList];
                            options[oi] = { ...options[oi], name };
                            updateGroup(gi, { options });
                          }}
                        />
                      </View>
                      {group.pricing_type === 'per_option' ? (
                        <View style={{ flex: 1 }}>
                          <AppDecimalValueInput
                            label={group.price_behavior === 'defines_base_price' ? 'سعر البيع لهذا الاختيار' : 'السعر الإضافي'}
                            value={opt.price ?? 0}
                            fallbackValue={0}
                            onChangeValue={(price) => {
                              const options = [...optList];
                              options[oi] = { ...options[oi], price: price ?? 0 };
                              updateGroup(gi, { options });
                            }}
                          />
                        </View>
                      ) : null}
                    </View>
                  </View>
                ))}

                <View style={{ ...flexRow, flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.sm, paddingTop: spacing.xs }}>
                  <AppButton
                    title="إضافة خيار جديد"
                    leftIcon="add"
                    size="sm"
                    variant="secondary"
                    onPress={() => updateGroup(gi, { options: [...optList, newOption()] })}
                  />
                  <AppButton
                    title="حذف المجموعة"
                    leftIcon="delete-outline"
                    size="sm"
                    variant="dangerGhost"
                    onPress={() => {
                      onChange(groups.filter((_, i) => i !== gi));
                      if (expandedIndex === gi) setExpandedIndex(null);
                    }}
                  />
                </View>
              </View>
            ) : null}
          </MadarSurface>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  toolbarCard: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  groupWell: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  orderBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optPreviewPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  switchPill: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  optionCard: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
});

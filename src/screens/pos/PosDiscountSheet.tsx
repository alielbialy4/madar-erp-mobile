import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppBottomSheet } from '@/components/layout';
import { AppButton, AppText as Text } from '@/components/ui';
import { flexRow, rtlDirection, textLtr, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { money, numberText } from '@/utils/format';
import { parseLocalizedNumber, sanitizeNumericText } from '@/utils/numericInput';

type Props = {
  visible: boolean;
  onClose: () => void;
  allowManualDiscount: boolean;
  maxManualDiscountPercent: number;
  maxDiscountable: number;
  effectiveMaxDiscountAmount: number;
  currentPercent: string;
  currentAmount: string;
  onApplyPercent: (val: string) => void;
  onApplyAmount: (val: string) => void;
};

const QUICK_PERCENTS = [5, 10, 15, 20];

export function PosDiscountSheet({
  visible,
  onClose,
  allowManualDiscount,
  maxManualDiscountPercent,
  maxDiscountable,
  effectiveMaxDiscountAmount,
  currentPercent,
  currentAmount,
  onApplyPercent,
  onApplyAmount,
}: Props) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const [mode, setMode] = useState<'percent' | 'amount'>('percent');
  const [draft, setDraft] = useState('');

  useEffect(() => {
    if (!visible) return;
    if (currentPercent && Number(currentPercent) > 0) {
      setMode('percent');
      setDraft(currentPercent);
    } else if (currentAmount && Number(currentAmount) > 0) {
      setMode('amount');
      setDraft(currentAmount);
    } else {
      setMode('percent');
      setDraft('');
    }
  }, [visible, currentPercent, currentAmount]);

  const parsed = parseLocalizedNumber(draft);
  const validNum = parsed !== null && parsed > 0 ? parsed : 0;

  const previewAmount = useMemo(() => {
    if (!allowManualDiscount || maxManualDiscountPercent <= 0 || validNum <= 0) return 0;
    if (mode === 'percent') {
      const clampedPct = Math.min(validNum, maxManualDiscountPercent);
      return Math.min(
        Math.round(((maxDiscountable * clampedPct) / 100) * 100) / 100,
        effectiveMaxDiscountAmount,
      );
    }
    return Math.min(validNum, effectiveMaxDiscountAmount);
  }, [allowManualDiscount, effectiveMaxDiscountAmount, maxDiscountable, maxManualDiscountPercent, mode, validNum]);

  const exceedsCap =
    validNum > 0 &&
    (mode === 'percent'
      ? validNum > maxManualDiscountPercent + 0.001
      : validNum > effectiveMaxDiscountAmount + 0.001);

  const hasCurrentDiscount = Number(currentAmount || '0') > 0;
  const discountDisabled = !allowManualDiscount || maxManualDiscountPercent <= 0;

  const handleApply = () => {
    if (discountDisabled) return;
    if (validNum <= 0) {
      onApplyAmount('0');
      onClose();
      return;
    }
    if (mode === 'percent') {
      onApplyPercent(String(validNum));
    } else {
      onApplyAmount(String(validNum));
    }
    onClose();
  };

  const handleRemove = () => {
    onApplyAmount('0');
    onClose();
  };

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title="خصم على الطلب"
      subtitle="أضف خصماً بنسبة مئوية أو مبلغ ثابت"
      size="form"
    >
      <View style={[styles.container, rtlDirection]}>
        {discountDisabled ? (
          <View style={styles.disabledCard}>
            <MaterialIcons name="block" size={20} color={c.warning} />
            <Text style={styles.disabledText}>
              {!allowManualDiscount
                ? 'الخصم اليدوي غير مفعّل في إعدادات هذا الفرع.'
                : 'الحد الأقصى للخصم اليدوي في هذا الفرع 0%. يمكنك استخدام الكوبون إن كان مسموحاً.'}
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.capRow}>
              <MaterialIcons name="info-outline" size={16} color={c.textMuted} />
              <Text style={styles.capText}>
                {maxManualDiscountPercent < 100
                  ? `الحد الأقصى المسموح بالفرع: ${numberText(maxManualDiscountPercent)}% (${money(effectiveMaxDiscountAmount)})`
                  : `الرصيد الخاضع للخصم: ${money(maxDiscountable)}`}
              </Text>
            </View>

            <View style={styles.modeSwitch}>
              <Pressable
                onPress={() => {
                  setMode('percent');
                  setDraft(currentPercent || '');
                }}
                style={[styles.modeBtn, mode === 'percent' && styles.modeBtnActive]}
                accessibilityRole="button"
              >
                <Text style={[styles.modeBtnText, mode === 'percent' && styles.modeBtnTextActive]}>
                  نسبة مئوية (%)
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setMode('amount');
                  setDraft(currentAmount || '');
                }}
                style={[styles.modeBtn, mode === 'amount' && styles.modeBtnActive]}
                accessibilityRole="button"
              >
                <Text style={[styles.modeBtnText, mode === 'amount' && styles.modeBtnTextActive]}>
                  مبلغ ثابت (ج.م)
                </Text>
              </Pressable>
            </View>

            {mode === 'percent' ? (
              <View style={styles.presetsRow}>
                <Pressable
                  onPress={() => setDraft('')}
                  style={[styles.presetChip, validNum === 0 && styles.presetChipActive]}
                >
                  <Text style={[styles.presetText, validNum === 0 && styles.presetTextActive]}>
                    بدون خصم
                  </Text>
                </Pressable>
                {QUICK_PERCENTS.map((pct) => {
                  const locked = pct > maxManualDiscountPercent;
                  const active = validNum === pct;
                  return (
                    <Pressable
                      key={pct}
                      disabled={locked}
                      onPress={() => setDraft(String(pct))}
                      style={[
                        styles.presetChip,
                        active && styles.presetChipActive,
                        locked && styles.presetChipDisabled,
                      ]}
                    >
                      <Text style={[styles.presetText, active && styles.presetTextActive]}>
                        {numberText(pct)}%
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <View style={styles.fieldWrap}>
              <Text style={styles.fieldLabel}>
                {mode === 'percent' ? 'نسبة الخصم (%)' : 'قيمة الخصم (ج.م)'}
              </Text>
              <View style={styles.inputShell}>
                <TextInput
                  value={draft}
                  onChangeText={(raw) => setDraft(sanitizeNumericText(raw, { allowDecimal: true, maxDecimals: 2 }))}
                  placeholder={mode === 'percent' ? 'مثال: 10' : 'مثال: 25.00'}
                  placeholderTextColor={c.textCaption}
                  keyboardType="decimal-pad"
                  style={styles.input}
                  returnKeyType="done"
                  onSubmitEditing={handleApply}
                />
                <Text style={styles.inputSuffix}>{mode === 'percent' ? '%' : 'ج.م'}</Text>
              </View>
              {exceedsCap ? (
                <Text style={styles.capWarning}>
                  سيتم تطبيق الحد الأقصى المسموح ({numberText(maxManualDiscountPercent)}% — {money(effectiveMaxDiscountAmount)}).
                </Text>
              ) : null}
            </View>

            <View style={styles.previewCard}>
              <View style={styles.previewRow}>
                <Text style={styles.previewLabel}>قيمة الخصم</Text>
                <Text style={[styles.previewValue, previewAmount > 0 && { color: c.brandAccent }]}>
                  {previewAmount > 0 ? `−${money(previewAmount)}` : money(0)}
                </Text>
              </View>
              <View style={styles.previewRow}>
                <Text style={styles.previewLabel}>الصافي قبل الضريبة</Text>
                <Text style={styles.previewNet}>
                  {money(Math.max(0, maxDiscountable - previewAmount))}
                </Text>
              </View>
            </View>

            <View style={styles.actionsRow}>
              <AppButton title="تطبيق الخصم" onPress={handleApply} style={styles.primaryAction} />
              {hasCurrentDiscount ? (
                <AppButton title="إزالة الخصم" variant="dangerGhost" onPress={handleRemove} />
              ) : null}
              <AppButton title="إلغاء" variant="outline" onPress={onClose} />
            </View>
          </>
        )}
      </View>
    </AppBottomSheet>
  );
}

function createStyles(c: AppColors) {
  return StyleSheet.create({
    container: { gap: spacing.md, paddingBottom: spacing.sm },
    disabledCard: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.card,
      backgroundColor: c.softWarning,
      borderWidth: 1,
      borderColor: c.softWarningBorder,
    },
    disabledText: { ...textStart, flex: 1, color: c.warning, fontFamily: fonts.bold, fontSize: typography.small },
    capRow: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs + 2,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs + 2,
      borderRadius: radius.md,
      backgroundColor: c.surfaceMuted,
    },
    capText: { ...textStart, flex: 1, color: c.textMuted, fontFamily: fonts.medium, fontSize: typography.caption },
    modeSwitch: {
      ...flexRow,
      padding: 4,
      borderRadius: radius.lg,
      backgroundColor: c.surfaceMuted,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      gap: 4,
    },
    modeBtn: {
      flex: 1,
      height: 44,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modeBtnActive: {
      backgroundColor: c.signatureNavy,
    },
    modeBtnText: {
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.small,
      color: c.textMuted,
    },
    modeBtnTextActive: {
      color: c.onPrimary,
    },
    presetsRow: {
      ...flexRow,
      flexWrap: 'wrap',
      gap: spacing.xs + 2,
    },
    presetChip: {
      minHeight: 42,
      paddingHorizontal: spacing.md,
      borderRadius: radius.pill,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    presetChipActive: {
      backgroundColor: c.brandAccent,
      borderColor: c.brandAccent,
    },
    presetChipDisabled: {
      opacity: 0.4,
    },
    presetText: {
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.small,
      color: c.text,
    },
    presetTextActive: {
      color: c.onPrimary,
    },
    fieldWrap: { gap: spacing.xs },
    fieldLabel: {
      ...textStart,
      color: c.text,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.small,
    },
    inputShell: {
      ...flexRow,
      alignItems: 'center',
      height: 50,
      paddingHorizontal: spacing.md,
      borderRadius: radius.input,
      borderWidth: 1.5,
      borderColor: c.border,
      backgroundColor: c.surface,
      gap: spacing.sm,
    },
    input: {
      ...textLtr,
      flex: 1,
      color: c.text,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: typography.sectionTitle + 2,
      paddingVertical: 0,
    },
    inputSuffix: {
      color: c.textMuted,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.body,
    },
    capWarning: {
      ...textStart,
      color: c.warning,
      fontFamily: fonts.bold,
      fontSize: typography.caption,
    },
    previewCard: {
      padding: spacing.md,
      borderRadius: radius.card,
      backgroundColor: c.background,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      gap: spacing.xs + 2,
    },
    previewRow: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    previewLabel: {
      ...textStart,
      color: c.textMuted,
      fontFamily: fonts.medium,
      fontSize: typography.small,
    },
    previewValue: {
      ...textLtr,
      color: c.text,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: typography.body + 1,
      fontVariant: ['tabular-nums'],
    },
    previewNet: {
      ...textLtr,
      color: c.text,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.body,
      fontVariant: ['tabular-nums'],
    },
    actionsRow: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      paddingTop: spacing.xs,
    },
    primaryAction: { flex: 1 },
  });
}

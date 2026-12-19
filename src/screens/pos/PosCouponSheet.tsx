import React, { useMemo, useRef, useState } from 'react';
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
import { money } from '@/utils/format';

type AppliedCouponSummary = {
  coupon: {
    code: string;
    name?: string | null;
    type?: string | null;
    value?: number | string | null;
  };
  discount: number;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  allowCoupons: boolean;
  isOnline: boolean;
  couponCode: string;
  onCouponCodeChange: (v: string) => void;
  appliedCoupon: AppliedCouponSummary | null;
  couponMessage: string | null;
  manualDiscountAmount: number;
  onValidateCoupon: () => Promise<void> | void;
  onRemoveCoupon: () => void;
};

export function PosCouponSheet({
  visible,
  onClose,
  allowCoupons,
  isOnline,
  couponCode,
  onCouponCodeChange,
  appliedCoupon,
  couponMessage,
  manualDiscountAmount,
  onValidateCoupon,
  onRemoveCoupon,
}: Props) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const [validating, setValidating] = useState(false);
  const validatingRef = useRef(false);

  const handleValidate = async () => {
    if (!couponCode.trim() || validating || validatingRef.current) return;
    validatingRef.current = true;
    setValidating(true);
    try {
      await onValidateCoupon();
    } finally {
      validatingRef.current = false;
      setValidating(false);
    }
  };

  const isErrorMessage = Boolean(couponMessage) && !appliedCoupon;

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title="كوبون الخصم"
      subtitle="أدخل كود الكوبون للتحقق وتطبيقه على الطلب"
      size="form"
    >
      <View style={[styles.container, rtlDirection]}>
        {!allowCoupons ? (
          <View style={styles.infoCard}>
            <MaterialIcons name="block" size={20} color={c.warning} />
            <Text style={styles.infoText}>الكوبونات غير مفعّلة في إعدادات هذا الفرع.</Text>
          </View>
        ) : (
          <>
            {manualDiscountAmount > 0 ? (
              <View style={styles.stackingNotice}>
                <MaterialIcons name="info-outline" size={16} color={c.textMuted} />
                <Text style={styles.stackingText}>
                  يوجد خصم يدوي مطبّق ({money(manualDiscountAmount)}) — يُحسب الكوبون على الرصيد المتبقي.
                </Text>
              </View>
            ) : null}

            {appliedCoupon ? (
              <View style={styles.appliedCard}>
                <View style={styles.appliedTop}>
                  <View style={styles.appliedBadge}>
                    <MaterialIcons name="verified" size={18} color={c.success} />
                    <Text style={styles.appliedCode} translate={false}>
                      {appliedCoupon.coupon.code}
                    </Text>
                  </View>
                  <Text style={styles.appliedAmount}>−{money(appliedCoupon.discount)}</Text>
                </View>
                {appliedCoupon.coupon.name ? (
                  <Text style={styles.appliedName} translate={false}>
                    {appliedCoupon.coupon.name}
                  </Text>
                ) : null}
                {!isOnline ? (
                  <Text style={styles.offlineVerifyNote}>
                    وضع أوفلاين: سيتم التحقق النهائي من الكوبون عند المزامنة.
                  </Text>
                ) : null}
                <View style={styles.appliedActions}>
                  <AppButton
                    title="إزالة الكوبون"
                    variant="dangerGhost"
                    size="sm"
                    onPress={onRemoveCoupon}
                  />
                  <AppButton title="تم" size="sm" onPress={onClose} style={styles.doneBtn} />
                </View>
              </View>
            ) : (
              <View style={styles.fieldWrap}>
                <Text style={styles.fieldLabel}>كود الكوبون</Text>
                <View style={styles.inputRow}>
                  <TextInput
                    value={couponCode}
                    onChangeText={onCouponCodeChange}
                    placeholder="أدخل الكود (مثال: SAVE10)"
                    placeholderTextColor={c.textCaption}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    style={styles.input}
                    returnKeyType="done"
                    onSubmitEditing={() => void handleValidate()}
                  />
                  {couponCode.trim() ? (
                    <Pressable
                      onPress={() => onCouponCodeChange('')}
                      hitSlop={8}
                      accessibilityRole="button"
                      style={styles.clearInputBtn}
                      accessibilityLabel="مسح الكود"
                    >
                      <MaterialIcons name="close" size={18} color={c.textMuted} />
                    </Pressable>
                  ) : null}
                </View>

                {couponMessage ? (
                  <View style={[styles.feedbackCard, isErrorMessage ? styles.feedbackError : styles.feedbackSuccess]}>
                    <MaterialIcons
                      name={isErrorMessage ? 'error-outline' : 'check-circle-outline'}
                      size={18}
                      color={isErrorMessage ? c.danger : c.success}
                    />
                    <Text
                      style={[
                        styles.feedbackText,
                        { color: isErrorMessage ? c.danger : c.success },
                      ]}
                    >
                      {couponMessage}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.actionsRow}>
                  <AppButton
                    title="تحقق وتطبيق"
                    onPress={() => void handleValidate()}
                    loading={validating}
                    disabled={!couponCode.trim() || validating}
                    style={styles.primaryAction}
                  />
                  <AppButton title="إغلاق" variant="outline" onPress={onClose} />
                </View>
              </View>
            )}
          </>
        )}
      </View>
    </AppBottomSheet>
  );
}

function createStyles(c: AppColors) {
  return StyleSheet.create({
    container: { gap: spacing.md, paddingBottom: spacing.sm },
    infoCard: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.card,
      backgroundColor: c.softWarning,
      borderWidth: 1,
      borderColor: c.softWarningBorder,
    },
    infoText: { ...textStart, flex: 1, color: c.warning, fontFamily: fonts.bold, fontSize: typography.small },
    stackingNotice: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs + 2,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs + 2,
      borderRadius: radius.md,
      backgroundColor: c.surfaceMuted,
    },
    stackingText: { ...textStart, flex: 1, color: c.textMuted, fontFamily: fonts.medium, fontSize: typography.caption },
    appliedCard: {
      padding: spacing.md,
      borderRadius: radius.card,
      backgroundColor: c.softSuccess,
      borderWidth: 1,
      borderColor: c.softSuccessBorder,
      gap: spacing.sm,
    },
    appliedTop: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    appliedBadge: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs + 2,
    },
    appliedCode: {
      ...textLtr,
      color: c.success,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: typography.sectionTitle,
    },
    appliedAmount: {
      ...textLtr,
      color: c.success,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: typography.sectionTitle,
      fontVariant: ['tabular-nums'],
    },
    appliedName: {
      ...textStart,
      color: c.text,
      fontFamily: fonts.medium,
      fontSize: typography.small,
    },
    offlineVerifyNote: {
      ...textStart,
      color: c.warning,
      fontFamily: fonts.bold,
      fontSize: typography.caption,
    },
    appliedActions: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      paddingTop: spacing.xs,
    },
    doneBtn: { flex: 1 },
    fieldWrap: { gap: spacing.sm },
    fieldLabel: {
      ...textStart,
      color: c.text,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.small,
    },
    inputRow: {
      ...flexRow,
      alignItems: 'center',
      height: 50,
      paddingHorizontal: spacing.md,
      borderRadius: radius.input,
      borderWidth: 1.5,
      borderColor: c.border,
      backgroundColor: c.surface,
      gap: spacing.xs,
    },
    input: {
      ...textLtr,
      flex: 1,
      color: c.text,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: typography.body + 1,
      paddingVertical: 0,
    },
    clearInputBtn: {
      width: 34,
      height: 34,
      alignItems: 'center',
      justifyContent: 'center',
    },
    feedbackCard: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.sm + 2,
      borderRadius: radius.md,
      borderWidth: 1,
    },
    feedbackError: {
      backgroundColor: c.softDanger,
      borderColor: c.softDangerBorder,
    },
    feedbackSuccess: {
      backgroundColor: c.softSuccess,
      borderColor: c.softSuccessBorder,
    },
    feedbackText: {
      ...textStart,
      flex: 1,
      fontFamily: fonts.bold,
      fontSize: typography.caption,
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

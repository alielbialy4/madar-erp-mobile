import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText as Text } from '@/components/ui/AppText';
import { flexRow, isRtl, textLtr, textStart } from '@/constants/layout';
import type { AppColors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { useThemeStore } from '@/store/themeStore';
import { usePosStore } from '@/store/posStore';
import type { Product } from '@/types/api';
import { money } from '@/utils/format';
import { hapticLight } from '@/utils/haptics';
import { resolveMediaUrl } from '@/utils/media';
import {
  resolvePosProductAvailability,
  type PosAvailabilityTone,
} from '@/utils/posProductAvailability';
import { priceDefiningRange, unitSellingPrice } from '@/utils/posUnitPrice';
import { channelUnitPriceFromProduct } from '@/utils/salesChannelPricing';
import {
  formatSelectedQtyBadge,
  selectCartProductQuantity,
} from './posCartQuantitySelector';
import {
  formatPosCardAvailability,
  resolvePosCardAction,
} from './posProductCardModel';

type Props = {
  product: Product;
  /**
   * Optional explicit selected quantity for callers that own a separate local cart
   * (e.g. WaiterOrderPickerSheet). When omitted on POS, subscribes directly to
   * `usePosStore` via O(1) WeakMap selector so only this card re-renders on change.
   */
  explicitQuantity?: number;
  isOnline: boolean;
  tablet: boolean;
  colors: AppColors;
  salesChannelId?: string | null;
  onPress: (product: Product) => void;
};

function availabilityToneColors(tone: PosAvailabilityTone, c: AppColors) {
  switch (tone) {
    case 'success':
      return { bg: c.softSuccess, border: c.softSuccessBorder, fg: c.success };
    case 'warning':
      return { bg: c.softWarning, border: c.softWarningBorder, fg: c.warning };
    case 'danger':
      return { bg: c.softDanger, border: c.softDangerBorder, fg: c.danger };
    case 'info':
      return { bg: c.softInfo, border: c.softInfoBorder, fg: c.info };
    default:
      return { bg: c.softNeutral, border: c.softNeutralBorder, fg: c.textMuted };
  }
}

function PosProductCardInner({
  product,
  explicitQuantity,
  isOnline,
  tablet,
  colors,
  salesChannelId,
  onPress,
}: Props) {
  const isDark = useThemeStore((s) => s.theme === 'dark');
  const storeQuantity = usePosStore(
    useCallback(
      (s) => (explicitQuantity !== undefined ? 0 : selectCartProductQuantity(s.cart, product.id)),
      [explicitQuantity, product.id],
    ),
  );
  const inCart = explicitQuantity !== undefined ? explicitQuantity : storeQuantity;
  const selected = inCart > 0;
  const selectedBadgeText = formatSelectedQtyBadge(inCart);

  const thumb = useMemo(() => resolveMediaUrl(product.image), [product.image]);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [thumb]);

  const showThumbnail = Boolean(thumb) && !imgFailed;

  const availability = useMemo(
    () => resolvePosProductAvailability(product, isOnline),
    [product, isOnline],
  );
  const availabilityBadge = useMemo(
    () => formatPosCardAvailability(availability, isRtl),
    [availability],
  );
  const availPalette = availabilityToneColors(availabilityBadge.tone, colors);

  const action = useMemo(() => resolvePosCardAction(product, isRtl), [product]);
  const channelPrepared =
    !salesChannelId || Boolean(product.sales_channel_pricing?.[salesChannelId]?.token);

  const displayPrice = useMemo(() => {
    if (!channelPrepared) return isRtl ? 'غير مسعّر' : 'Unpriced';
    const priceRange = salesChannelId ? null : priceDefiningRange(product);
    if (priceRange) {
      return priceRange.min === priceRange.max
        ? money(priceRange.min)
        : isRtl
          ? `من ${money(priceRange.min)}`
          : `From ${money(priceRange.min)}`;
    }
    return money(
      salesChannelId
        ? channelUnitPriceFromProduct(product, salesChannelId)
        : unitSellingPrice(product),
    );
  }, [channelPrepared, product, salesChannelId]);

  const styles = useMemo(() => getCachedStyles(colors, tablet, isDark), [colors, tablet, isDark]);
  const accentOrange = colors.brandAccent;

  const handlePress = useCallback(() => {
    if (!channelPrepared) return;
    void hapticLight();
    onPress(product);
  }, [channelPrepared, onPress, product]);

  const a11yLabel = useMemo(() => {
    const parts = [product.name, displayPrice, availabilityBadge.label];
    if (selectedBadgeText) {
      parts.push(isRtl ? `${selectedBadgeText} مختار` : `${selectedBadgeText} selected`);
    }
    if (action.kind !== 'add') {
      parts.push(action.label);
    }
    return parts.join(isRtl ? '، ' : ', ');
  }, [action.kind, action.label, availabilityBadge.label, displayPrice, product.name, selectedBadgeText]);

  return (
    <Pressable
      onPress={handlePress}
      disabled={!channelPrepared}
      style={({ pressed }) => [
        styles.card,
        selected && styles.cardSelected,
        availability.unavailable && !selected && styles.cardUnavailable,
        !channelPrepared && styles.cardDisabled,
        pressed && channelPrepared && styles.cardPressed,
      ]}
      accessibilityRole="button"
      accessibilityState={{ disabled: !channelPrepared, selected }}
      accessibilityLabel={a11yLabel}
    >
      {/* Top Row: Start = Stock Availability Badge | End = Selected Quantity Navy Badge */}
      <View style={styles.topRow}>
        <View
          style={[
            styles.stockPill,
            { backgroundColor: availPalette.bg, borderColor: availPalette.border },
          ]}
        >
          <View style={[styles.stockDot, { backgroundColor: availPalette.fg }]} />
          <Text
            style={[styles.stockLabel, { color: availPalette.fg }]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.25}
            translate={false}
          >
            {availabilityBadge.label}
          </Text>
        </View>

        {selectedBadgeText ? (
          <View style={styles.qtyBadge}>
            <Text
              style={styles.qtyBadgeText}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
              translate={false}
            >
              {selectedBadgeText}
            </Text>
          </View>
        ) : (
          <View style={styles.qtyBadgePlaceholder} />
        )}
      </View>

      {/* Middle Row: Text-First Product Name (or Compact 48dp Thumbnail + Name when image exists) */}
      <View style={showThumbnail ? styles.middleRowWithThumb : styles.middleRowTextOnly}>
        {showThumbnail && thumb ? (
          <Image
            source={{ uri: thumb }}
            style={styles.compactThumb}
            contentFit="cover"
            transition={100}
            recyclingKey={thumb}
            onError={() => setImgFailed(true)}
          />
        ) : null}
        <Text
          style={[
            styles.productName,
            availability.unavailable && !selected && styles.mutedContent,
          ]}
          numberOfLines={2}
          maxFontSizeMultiplier={1.3}
          translate={false}
        >
          {product.name}
        </Text>
      </View>

      {/* Bottom Row: Start = Prominent Price | End = Add (+) or Variant/Modifier Indicator */}
      <View style={[styles.bottomRow, selected && styles.bottomRowSelected]}>
        <Text
          style={[
            styles.priceText,
            selected && { color: accentOrange },
            availability.unavailable && !selected && styles.mutedContent,
          ]}
          numberOfLines={1}
          maxFontSizeMultiplier={1.25}
          translate={false}
        >
          {displayPrice}
        </Text>

        {action.kind === 'add' ? (
          <View
            style={[
              styles.addIndicator,
              selected && styles.addIndicatorSelected,
              availability.unavailable && !selected && styles.addIndicatorMuted,
            ]}
          >
            <MaterialIcons
              name="add"
              size={19}
              color={selected ? colors.onPrimary : isDark ? colors.text : colors.signatureNavy}
            />
          </View>
        ) : (
          <View style={[styles.optionPill, selected && styles.optionPillSelected]}>
            <Text
              style={[styles.optionPillText, selected && styles.optionPillTextSelected]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
              translate={false}
            >
              {action.label}
            </Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

export const PosProductCard = React.memo(PosProductCardInner);

type CardStyles = ReturnType<typeof createStyles>;
const styleCache = new WeakMap<AppColors, Record<string, CardStyles>>();

function getCachedStyles(c: AppColors, tablet: boolean, isDark: boolean): CardStyles {
  let bucket = styleCache.get(c);
  if (!bucket) {
    bucket = {};
    styleCache.set(c, bucket);
  }
  const key = `${tablet ? 't' : 'p'}:${isDark ? 'd' : 'l'}`;
  if (!bucket[key]) {
    bucket[key] = createStyles(c, tablet, isDark);
  }
  return bucket[key];
}

function createStyles(c: AppColors, tablet: boolean, isDark: boolean) {
  return StyleSheet.create({
    card: {
      flex: 1,
      minHeight: tablet ? 140 : 130,
      paddingHorizontal: tablet ? 14 : 12,
      paddingVertical: tablet ? 12 : 11,
      borderRadius: 15,
      borderWidth: 1.5,
      borderColor: c.border,
      backgroundColor: c.surface,
      justifyContent: 'space-between',
      gap: spacing.sm,
      overflow: 'hidden',
    },
    cardSelected: {
      borderColor: c.brandAccent,
      backgroundColor: c.primarySoftMuted,
    },
    cardUnavailable: {
      borderColor: c.softDangerBorder,
    },
    cardDisabled: {
      opacity: 0.5,
    },
    cardPressed: {
      opacity: 0.9,
      transform: [{ scale: 0.985 }],
    },
    topRow: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.xs,
      minHeight: 24,
    },
    stockPill: {
      ...flexRow,
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radius.pill,
      borderWidth: 1,
      flexShrink: 1,
      minWidth: 0,
    },
    stockDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      flexShrink: 0,
    },
    stockLabel: {
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: 11.5,
      lineHeight: 15,
      flexShrink: 1,
    },
    qtyBadge: {
      minWidth: 30,
      height: 24,
      paddingHorizontal: 8,
      borderRadius: radius.pill,
      backgroundColor: isDark ? c.elevatedNavy : c.signatureNavy,
      borderWidth: isDark ? 1 : 0,
      borderColor: isDark ? c.brandAccent : 'transparent',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    qtyBadgeText: {
      color: c.onPrimary,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: 12,
      lineHeight: 15,
      writingDirection: 'ltr',
      fontVariant: ['tabular-nums'],
    },
    qtyBadgePlaceholder: {
      height: 24,
      width: 1,
    },
    middleRowTextOnly: {
      flex: 1,
      justifyContent: 'center',
      minHeight: tablet ? 46 : 42,
    },
    middleRowWithThumb: {
      ...flexRow,
      flex: 1,
      alignItems: 'center',
      gap: 10,
      minHeight: 48,
    },
    compactThumb: {
      width: 48,
      height: 48,
      borderRadius: 10,
      backgroundColor: c.surfaceMuted,
      flexShrink: 0,
    },
    productName: {
      ...textStart,
      flexShrink: 1,
      color: c.text,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: tablet ? 16.5 : 15,
      lineHeight: tablet ? 22 : 20,
    },
    mutedContent: {
      opacity: 0.72,
    },
    bottomRow: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.xs + 2,
      paddingTop: 9,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.borderSubtle,
    },
    bottomRowSelected: {
      borderTopColor: c.softPrimaryBorder,
    },
    priceText: {
      ...textLtr,
      color: c.text,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: tablet ? 18.5 : 16.5,
      lineHeight: tablet ? 23 : 21,
      fontVariant: ['tabular-nums'],
      flexShrink: 1,
    },
    addIndicator: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: c.surfaceMuted,
      borderWidth: 1,
      borderColor: c.border,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    addIndicatorSelected: {
      backgroundColor: c.brandAccent,
      borderColor: c.brandAccent,
    },
    addIndicatorMuted: {
      opacity: 0.6,
    },
    optionPill: {
      height: 32,
      paddingHorizontal: 10,
      borderRadius: 10,
      backgroundColor: c.surfaceMuted,
      borderWidth: 1,
      borderColor: c.border,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    optionPillSelected: {
      backgroundColor: c.brandAccent,
      borderColor: c.brandAccent,
    },
    optionPillText: {
      color: isDark ? c.text : c.signatureNavy,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: 11.5,
      lineHeight: 15,
    },
    optionPillTextSelected: {
      color: c.onPrimary,
    },
  });
}

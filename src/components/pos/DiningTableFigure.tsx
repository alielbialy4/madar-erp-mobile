import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText as Text } from '@/components/ui/AppText';
import { flexRow } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { numberText } from '@/utils/format';

export type DiningTableShape = 'square' | 'round' | 'rectangle';
export type DiningTableStatus = 'available' | 'occupied' | 'reserved' | 'closed';

export type SeatPlacement = {
  key: string;
  leftPercent: number;
  topPercent: number;
  rotateDeg: number;
};

const MAX_RENDERED_CHAIRS = 12;

export function normalizeTableShape(shape?: string | null): DiningTableShape {
  if (shape === 'round' || shape === 'rectangle' || shape === 'square') return shape;
  return 'square';
}

export function normalizeTableStatus(status?: string | null): DiningTableStatus {
  if (status === 'available' || status === 'occupied' || status === 'reserved' || status === 'closed') {
    return status;
  }
  return 'available';
}

/**
 * Distributes chair coordinates cleanly around the perimeter of a tabletop figure.
 */
export function computeSeatPlacements(
  shape: DiningTableShape,
  capacity: number,
  compact = false,
): SeatPlacement[] {
  const safeCap = Number.isFinite(Number(capacity)) ? Math.max(1, Math.round(Number(capacity))) : 4;
  const count = Math.min(safeCap, MAX_RENDERED_CHAIRS);

  if (shape === 'round') {
    const seats: SeatPlacement[] = [];
    for (let i = 0; i < count; i += 1) {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / count;
      const deg = (angle * 180) / Math.PI + 90;
      seats.push({
        key: `round-${i}`,
        leftPercent: 50 + Math.cos(angle) * 45.5,
        topPercent: 50 + Math.sin(angle) * 45.5,
        rotateDeg: deg,
      });
    }
    return seats;
  }

  let topCount = 0;
  let rightCount = 0;
  let bottomCount = 0;
  let leftCount = 0;

  if (shape === 'rectangle') {
    if (count === 1) {
      topCount = 1;
    } else if (count === 2) {
      topCount = 1;
      bottomCount = 1;
    } else if (count === 3) {
      topCount = 2;
      bottomCount = 1;
    } else if (count === 4) {
      topCount = 2;
      bottomCount = 2;
    } else {
      rightCount = 1;
      leftCount = count >= 6 ? 1 : 0;
      const remaining = count - rightCount - leftCount;
      topCount = Math.ceil(remaining / 2);
      bottomCount = Math.floor(remaining / 2);
    }
  } else {
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < count; i += 1) {
      counts[i % 4] += 1;
    }
    topCount = counts[0];
    bottomCount = counts[1];
    rightCount = counts[2];
    leftCount = counts[3];
  }

  const seats: SeatPlacement[] = [];
  const edgeOffset = compact ? 5.5 : 5.2;

  for (let i = 0; i < topCount; i += 1) {
    seats.push({
      key: `top-${i}`,
      leftPercent: ((i + 1) / (topCount + 1)) * 100,
      topPercent: edgeOffset,
      rotateDeg: 0,
    });
  }
  for (let i = 0; i < rightCount; i += 1) {
    seats.push({
      key: `right-${i}`,
      leftPercent: 100 - edgeOffset,
      topPercent: ((i + 1) / (rightCount + 1)) * 100,
      rotateDeg: 90,
    });
  }
  for (let i = 0; i < bottomCount; i += 1) {
    seats.push({
      key: `bottom-${i}`,
      leftPercent: ((i + 1) / (bottomCount + 1)) * 100,
      topPercent: 100 - edgeOffset,
      rotateDeg: 180,
    });
  }
  for (let i = 0; i < leftCount; i += 1) {
    seats.push({
      key: `left-${i}`,
      leftPercent: edgeOffset,
      topPercent: ((i + 1) / (leftCount + 1)) * 100,
      rotateDeg: 270,
    });
  }

  return seats;
}

function getStatusPalette(c: AppColors, status: DiningTableStatus) {
  switch (status) {
    case 'available':
      return {
        border: c.success,
        bg: c.surface,
        badgeBg: c.softSuccess,
        badgeBorder: c.softSuccessBorder,
        badgeText: c.success,
        chairBg: c.softSuccess,
        chairBorder: c.softSuccessBorder,
        chairTop: c.success,
      };
    case 'occupied':
      return {
        border: c.danger,
        bg: c.softDanger,
        badgeBg: c.softDanger,
        badgeBorder: c.softDangerBorder,
        badgeText: c.danger,
        chairBg: c.softDanger,
        chairBorder: c.softDangerBorder,
        chairTop: c.danger,
      };
    case 'reserved':
      return {
        border: c.warning,
        bg: c.softWarning,
        badgeBg: c.softWarning,
        badgeBorder: c.softWarningBorder,
        badgeText: c.warning,
        chairBg: c.softWarning,
        chairBorder: c.softWarningBorder,
        chairTop: c.warning,
      };
    case 'closed':
      return {
        border: c.border,
        bg: c.surfaceMuted,
        badgeBg: c.surfaceMuted,
        badgeBorder: c.borderSubtle,
        badgeText: c.textMuted,
        chairBg: c.surfaceMuted,
        chairBorder: c.border,
        chairTop: c.textMuted,
      };
  }
}

export interface DiningTableFigureProps {
  name: string;
  capacity: number;
  shape?: DiningTableShape | string | null;
  status: DiningTableStatus | string;
  statusLabel: string;
  orderTotalLabel?: string | null;
  orderItemsLabel?: string | null;
  customerName?: string | null;
  hasGroup?: boolean;
  mergeLabel?: string;
  linkedLabel?: string | null;
  disabled?: boolean;
  isCurrent?: boolean;
  compact?: boolean;
  onOpen: () => void;
}

const CHAIR_W = 22;
const CHAIR_H = 9;
const CHAIR_PAD = 14;

export const DiningTableFigure: React.FC<DiningTableFigureProps> = ({
  name,
  capacity,
  shape: rawShape,
  status: rawStatus,
  statusLabel,
  orderTotalLabel,
  orderItemsLabel,
  customerName,
  hasGroup = false,
  mergeLabel = 'دمج',
  linkedLabel,
  disabled = false,
  isCurrent = false,
  compact = false,
  onOpen,
}) => {
  const c = useColors();
  const shape = normalizeTableShape(rawShape);
  const status = normalizeTableStatus(rawStatus);
  const palette = useMemo(() => getStatusPalette(c, status), [c, status]);
  const seats = useMemo(() => computeSeatPlacements(shape, capacity, compact), [shape, capacity, compact]);

  const tableW =
    shape === 'round'
      ? compact
        ? 114
        : 128
      : shape === 'rectangle'
        ? compact
          ? 138
          : 156
        : compact
          ? 114
          : 128;
  const tableH =
    shape === 'round'
      ? compact
        ? 114
        : 128
      : shape === 'rectangle'
        ? compact
          ? 100
          : 112
        : compact
          ? 112
          : 126;

  const figW = tableW + CHAIR_PAD * 2;
  const figH = tableH + CHAIR_PAD * 2;
  const tableRadius = shape === 'round' ? tableW / 2 : 16;

  const s = useMemo(
    () =>
      StyleSheet.create({
        root: {
          width: '100%',
          alignItems: 'center',
        },
        figure: {
          width: figW,
          height: figH,
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
        },
        chair: {
          position: 'absolute',
          width: CHAIR_W,
          height: CHAIR_H,
          borderTopLeftRadius: 5,
          borderTopRightRadius: 5,
          borderBottomLeftRadius: 3,
          borderBottomRightRadius: 3,
          borderWidth: 1,
          borderTopWidth: 3,
          borderColor: palette.chairBorder,
          borderTopColor: palette.chairTop,
          backgroundColor: palette.chairBg,
          opacity: status === 'closed' ? 0.55 : 1,
        },
        tabletop: {
          width: tableW,
          height: tableH,
          borderRadius: tableRadius,
          borderWidth: 2,
          borderStyle: hasGroup ? 'dashed' : 'solid',
          borderColor: isCurrent ? c.primary : palette.border,
          backgroundColor: palette.bg,
          paddingHorizontal: 8,
          paddingVertical: 6,
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1,
          ...Platform.select({
            web: {
              boxShadow: isCurrent
                ? `0 0 0 2px ${c.primary}, 0 8px 18px -10px rgba(16,22,50,0.28)`
                : '0 6px 16px -10px rgba(16,22,50,0.22)',
            },
            ios: {
              shadowColor: c.signatureNavy,
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.12,
              shadowRadius: 8,
            },
            android: { elevation: 2 },
            default: {},
          }),
        },
        statusBadge: {
          ...flexRow,
          alignItems: 'center',
          gap: 4,
          paddingHorizontal: 7,
          paddingVertical: 2,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: palette.badgeBorder,
          backgroundColor: palette.badgeBg,
          maxWidth: '100%',
        },
        statusDot: {
          width: 5,
          height: 5,
          borderRadius: 3,
          backgroundColor: palette.badgeText,
        },
        statusText: {
          fontSize: 9.5,
          fontFamily: fonts.bold,
          fontWeight: '700',
          color: palette.badgeText,
        },
        tableName: {
          marginTop: 4,
          fontSize: compact ? 12.5 : 13.5,
          fontFamily: fonts.extraBold,
          fontWeight: '800',
          color: c.text,
          textAlign: 'center',
          lineHeight: 16,
        },
        capacityInline: {
          ...flexRow,
          alignItems: 'center',
          gap: 3,
          marginTop: 4,
        },
        capacityText: {
          fontSize: 10.5,
          fontFamily: fonts.bold,
          color: c.textMuted,
        },
        orderBox: {
          marginTop: 4,
          width: '100%',
          borderRadius: 8,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.borderSubtle,
          paddingHorizontal: 6,
          paddingVertical: 3,
          alignItems: 'center',
        },
        orderTotal: {
          fontSize: 11,
          fontFamily: fonts.extraBold,
          fontWeight: '800',
          color: c.text,
        },
        orderItems: {
          fontSize: 9.5,
          fontFamily: fonts.medium,
          color: c.textMuted,
        },
        customerName: {
          fontSize: 9,
          fontFamily: fonts.medium,
          color: c.textMuted,
        },
        footerMeta: {
          ...flexRow,
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 5,
          marginTop: 2,
          paddingHorizontal: 4,
        },
        mergeChip: {
          ...flexRow,
          alignItems: 'center',
          gap: 3,
          paddingHorizontal: 6,
          paddingVertical: 2,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: c.primarySoftBorder,
          backgroundColor: c.primarySoftMuted,
        },
        mergeText: {
          fontSize: 9.5,
          fontFamily: fonts.bold,
          color: c.primary,
        },
        linkedText: {
          fontSize: 10,
          fontFamily: fonts.medium,
          color: c.textMuted,
        },
      }),
    [c, palette, status, figW, figH, tableW, tableH, tableRadius, hasGroup, isCurrent, compact],
  );

  return (
    <View style={s.root}>
      <View style={s.figure}>
        {seats.map((seat) => {
          const leftPx = (seat.leftPercent / 100) * figW - CHAIR_W / 2;
          const topPx = (seat.topPercent / 100) * figH - CHAIR_H / 2;
          return (
            <View
              key={seat.key}
              pointerEvents="none"
              style={[
                s.chair,
                {
                  left: leftPx,
                  top: topPx,
                  transform: [{ rotate: `${seat.rotateDeg}deg` }],
                },
              ]}
            />
          );
        })}

        <Pressable
          onPress={onOpen}
          disabled={disabled}
          style={s.tabletop}
          accessibilityRole="button"
          accessibilityLabel={name}
        >
          <View style={s.statusBadge}>
            <View style={s.statusDot} />
            <Text style={s.statusText} numberOfLines={1}>
              {statusLabel}
            </Text>
          </View>

          <Text style={s.tableName} numberOfLines={2}>
            {name}
          </Text>

          {orderTotalLabel ? (
            <View style={s.orderBox}>
              <Text style={s.orderTotal} numberOfLines={1}>
                {orderTotalLabel}
              </Text>
              {orderItemsLabel ? (
                <Text style={s.orderItems} numberOfLines={1}>
                  {orderItemsLabel}
                </Text>
              ) : null}
              {customerName ? (
                <Text style={s.customerName} numberOfLines={1}>
                  {customerName}
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={s.capacityInline}>
              <MaterialIcons name="people-outline" size={12} color={c.textMuted} />
              <Text style={s.capacityText}>{numberText(Number(capacity) || 0)}</Text>
            </View>
          )}
        </Pressable>
      </View>

      {orderTotalLabel || hasGroup || linkedLabel ? (
        <View style={s.footerMeta}>
          {orderTotalLabel ? (
            <View style={s.capacityInline}>
              <MaterialIcons name="people-outline" size={11} color={c.textMuted} />
              <Text style={s.capacityText}>{numberText(Number(capacity) || 0)}</Text>
            </View>
          ) : null}
          {hasGroup ? (
            <View style={s.mergeChip}>
              <MaterialIcons name="link" size={10} color={c.primary} />
              <Text style={s.mergeText}>{mergeLabel}</Text>
            </View>
          ) : null}
          {linkedLabel ? (
            <Text style={s.linkedText} numberOfLines={1}>
              + {linkedLabel}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

import React, { useMemo, useRef } from 'react';
import { Platform, Pressable, StyleSheet, View, type GestureResponderEvent, type View as RNView } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText as Text } from '@/components/ui/AppText';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { money, numberText } from '@/utils/format';
import { tableStatusLabel } from '@/utils/diningTableStatus';
import { collectLinkedTableSources, sumGroupedCapacity } from '@/utils/tableLinkedSources';
import type { TableDragMode } from '@/utils/tableDropRules';
import { canStartDrag } from '@/utils/tableDropRules';
import type { LayoutRect } from '@/hooks/useTableCardDragDrop';
import { DiningTableFigure } from './DiningTableFigure';

export type MergedTableSource = { id: string; name: string; capacity?: number };

type OrderPreview = {
  orderId?: number | string | null;
  itemCount: number;
  total: number;
  customerName?: string | null;
  isLocalOnly: boolean;
} | null;

type Props = {
  tableId: string;
  name: string;
  hallLine?: string;
  capacity?: number;
  shape?: string | null;
  effectiveStatus: string;
  hasServerOrder: boolean;
  linkedTableSources?: MergedTableSource[] | null;
  isSelected: boolean;
  isCurrent?: boolean;
  disabled: boolean;
  isOnline: boolean;
  orderPreview: OrderPreview;
  mergedSources?: MergedTableSource[];
  pendingSync?: boolean;
  compact?: boolean;
  showHallLine?: boolean;
  dragMode: TableDragMode | null;
  isValidDrop: boolean;
  isDimmed: boolean;
  isActionSource?: boolean;
  onSelect: () => void;
  onRegisterLayout: (tableId: string, rect: LayoutRect) => void;
  onStartDrag: (
    mode: TableDragMode,
    sourceId: string,
    sourceName: string,
    event: GestureResponderEvent,
  ) => void;
  onTapAction?: (mode: TableDragMode, sourceId: string, sourceName: string) => void;
  onRelease?: () => void;
};

export function TablePosCard({
  tableId,
  name,
  hallLine = '',
  capacity = 0,
  shape = 'square',
  effectiveStatus,
  hasServerOrder,
  linkedTableSources,
  isSelected,
  isCurrent = false,
  disabled,
  isOnline,
  orderPreview,
  mergedSources = [],
  pendingSync = false,
  compact = true,
  showHallLine = false,
  dragMode,
  isValidDrop,
  isDimmed,
  isActionSource = false,
  onSelect,
  onRegisterLayout,
  onStartDrag,
  onTapAction,
  onRelease,
}: Props) {
  const c = useColors();
  const rootRef = useRef<RNView>(null);
  const highlighted = isSelected || isCurrent;

  const linked = useMemo(
    () =>
      collectLinkedTableSources(
        { id: tableId, linked_table_sources: linkedTableSources ?? null },
        mergedSources ?? [],
      ),
    [tableId, linkedTableSources, mergedSources],
  );
  const hasGroup = linked.length > 0;
  const displayCapacity = sumGroupedCapacity(capacity, linked);
  const linkedLabel = useMemo(
    () => linked.map((source) => source.name).filter(Boolean).join(' · '),
    [linked],
  );
  const showOrderBlock = Boolean(orderPreview && (orderPreview.itemCount > 0 || orderPreview.total > 0));

  const participant = {
    id: tableId,
    effectiveStatus: effectiveStatus as 'available' | 'occupied' | 'reserved' | 'closed',
    hasServerOrder,
  };
  const showMerge = effectiveStatus !== 'closed' && isOnline && !disabled;
  const showTransfer = effectiveStatus === 'occupied' && isOnline && !disabled;
  const canTransfer = canStartDrag('transfer', participant);
  const canMerge = canStartDrag('merge', participant);
  const showRelease = Boolean(onRelease) && (effectiveStatus === 'occupied' || hasGroup);

  const s = useMemo(
    () =>
      StyleSheet.create({
        card: {
          borderRadius: radius.xl,
          borderWidth: isValidDrop || highlighted ? 2 : 1,
          overflow: 'hidden',
          borderColor: isValidDrop
            ? c.primary
            : highlighted
              ? c.primary
              : hasGroup
                ? c.primarySoftBorder
                : c.borderSubtle,
          backgroundColor: isValidDrop ? c.primarySoftMuted : c.surface,
          borderStyle: isValidDrop ? 'dashed' : 'solid',
          opacity: disabled ? 0.6 : isDimmed ? 0.3 : 1,
          minHeight: compact ? 196 : 218,
          paddingBottom: compact ? spacing.xs : spacing.sm,
          ...Platform.select({
            web: {
              boxShadow: highlighted
                ? `0 0 0 1px ${c.primary}, 0 6px 16px -8px rgba(16,22,50,0.22)`
                : '0 2px 8px -4px rgba(16,22,50,0.08)',
            },
            ios: {
              shadowColor: c.signatureNavy,
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: highlighted ? 0.14 : 0.06,
              shadowRadius: 6,
            },
            android: { elevation: highlighted ? 3 : 1 },
            default: {},
          }),
        },
        pendingBadge: {
          position: 'absolute',
          top: 7,
          alignSelf: 'center',
          zIndex: 10,
          paddingHorizontal: 7,
          paddingVertical: 2,
          borderRadius: radius.pill,
          backgroundColor: c.softWarning,
          borderWidth: 1,
          borderColor: c.softWarningBorder,
        },
        pendingText: { fontSize: 8.5, fontFamily: fonts.bold, color: c.warning },
        toolbar: {
          ...flexRow,
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: compact ? 8 : 10,
          paddingTop: compact ? 7 : 9,
          minHeight: compact ? 32 : 36,
        },
        handles: { ...flexRow, alignItems: 'center', gap: 5 },
        handleBtn: {
          width: compact ? 28 : 32,
          height: compact ? 28 : 32,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: c.borderSubtle,
          backgroundColor: c.surfaceMuted,
          alignItems: 'center',
          justifyContent: 'center',
        },
        handleDisabled: { opacity: 0.35 },
        releaseBtn: {
          backgroundColor: c.softDanger,
          borderColor: c.softDangerBorder,
        },
        currentCheck: {
          width: 22,
          height: 22,
          borderRadius: radius.pill,
          backgroundColor: c.primary,
          alignItems: 'center',
          justifyContent: 'center',
        },
        body: {
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: compact ? 6 : 8,
          paddingTop: 2,
        },
        hallRow: {
          ...flexRow,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 3,
          marginTop: 4,
          paddingHorizontal: 6,
        },
        hallText: {
          ...textStart,
          fontSize: 10,
          fontFamily: fonts.medium,
          color: c.textMuted,
        },
      }),
    [c, compact, hasGroup, highlighted, isValidDrop, isDimmed, disabled],
  );

  const measure = () => {
    rootRef.current?.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) onRegisterLayout(tableId, { x, y, width, height });
    });
  };

  return (
    <View ref={rootRef} onLayout={measure} collapsable={false}>
      <Pressable onPress={onSelect} disabled={disabled} style={s.card}>
        {pendingSync ? (
          <View style={s.pendingBadge}>
            <Text style={s.pendingText}>قيد المزامنة</Text>
          </View>
        ) : null}

        <View style={s.toolbar}>
          <View style={s.handles}>
            {showTransfer ? (
              <Pressable
                style={[
                  s.handleBtn,
                  isActionSource && dragMode === 'transfer' && { backgroundColor: c.primary, borderColor: c.primary },
                  !canTransfer && s.handleDisabled,
                ]}
                disabled={!canTransfer}
                onPress={(e) => {
                  e.stopPropagation?.();
                  if (canTransfer) onTapAction?.('transfer', tableId, name);
                }}
                onPressIn={
                  Platform.OS === 'web'
                    ? undefined
                    : (e) => canTransfer && onStartDrag('transfer', tableId, name, e)
                }
                accessibilityLabel="نقل الطلب لطاولة أخرى"
              >
                <MaterialIcons
                  name="swap-horiz"
                  size={compact ? 15 : 17}
                  color={isActionSource && dragMode === 'transfer' ? c.primaryForeground : c.text}
                />
              </Pressable>
            ) : null}
            {showMerge ? (
              <Pressable
                style={[
                  s.handleBtn,
                  isActionSource && dragMode === 'merge' && { backgroundColor: c.primary, borderColor: c.primary },
                  !canMerge && s.handleDisabled,
                ]}
                disabled={!canMerge}
                onPress={(e) => {
                  e.stopPropagation?.();
                  if (canMerge) onTapAction?.('merge', tableId, name);
                }}
                onPressIn={
                  Platform.OS === 'web'
                    ? undefined
                    : (e) => canMerge && onStartDrag('merge', tableId, name, e)
                }
                accessibilityLabel="دمج مع طاولة أخرى"
              >
                <MaterialIcons
                  name="link"
                  size={compact ? 15 : 17}
                  color={isActionSource && dragMode === 'merge' ? c.primaryForeground : c.text}
                />
              </Pressable>
            ) : null}
          </View>
          {showRelease ? (
            <Pressable
              onPress={(e) => {
                e.stopPropagation?.();
                onRelease?.();
              }}
              style={[s.handleBtn, s.releaseBtn]}
              accessibilityLabel={hasGroup && effectiveStatus !== 'occupied' ? 'فك الدمج' : 'تحرير الطاولة'}
            >
              <MaterialIcons name="cancel" size={compact ? 15 : 17} color={c.danger} />
            </Pressable>
          ) : highlighted ? (
            <View style={s.currentCheck}>
              <MaterialIcons name="check" size={14} color={c.primaryForeground} />
            </View>
          ) : (
            <View style={{ width: compact ? 28 : 32 }} />
          )}
        </View>

        <View style={s.body}>
          <DiningTableFigure
            name={name}
            capacity={displayCapacity}
            shape={shape}
            status={effectiveStatus}
            statusLabel={tableStatusLabel(effectiveStatus)}
            orderTotalLabel={showOrderBlock && orderPreview ? money(orderPreview.total) : null}
            orderItemsLabel={
              showOrderBlock && orderPreview ? `${numberText(orderPreview.itemCount)} أصناف` : null
            }
            customerName={showOrderBlock && orderPreview ? orderPreview.customerName : null}
            hasGroup={hasGroup}
            mergeLabel="دمج"
            linkedLabel={linkedLabel || null}
            disabled={disabled}
            isCurrent={highlighted}
            compact={compact}
            onOpen={onSelect}
          />

          {showHallLine && hallLine ? (
            <View style={s.hallRow}>
              <MaterialIcons name="place" size={11} color={c.textMuted} />
              <Text style={s.hallText} numberOfLines={1}>
                {hallLine}
              </Text>
            </View>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

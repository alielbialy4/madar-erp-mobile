import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from 'react-i18next';
import { AppText as Text } from '@/components/ui/AppText';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { RtlModalRoot } from '@/components/layout/RtlModalRoot';
import { flexRow, inputTextAlign, textStart } from '@/constants/layout';
import type { AppColors } from '@/constants/colors';
import { elevation } from '@/constants/elevation';
import { useColors } from '@/hooks/useColors';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { resolveSidebarIcon } from '@/constants/sidebarIcons';
import { filterNavCatalog, type NavCatalogEntry } from '@/navigation/navCatalog';
import type { SidebarNavAction } from '@/navigation/sidebarNavMap';
import { chevronForwardIcon } from '@/utils/rtl';

type Props = {
  visible: boolean;
  onClose: () => void;
  entries: NavCatalogEntry[];
  onSelect: (entry: NavCatalogEntry) => void;
};

function getPaletteCopy(lang: string) {
  if (lang.startsWith('fr')) {
    return {
      placeholder: 'Rechercher un module, un écran ou un rapport...',
      empty: 'Aucun résultat trouvé — essayez un autre terme',
      close: 'Fermer',
    };
  }
  if (lang.startsWith('en')) {
    return {
      placeholder: 'Search modules, screens, or reports...',
      empty: 'No matching screens — try another keyword',
      close: 'Close',
    };
  }
  return {
    placeholder: 'ابحث عن وحدة، شاشة أو تقرير...',
    empty: 'لا توجد نتائج مطابقة — جرّب كلمة أخرى',
    close: 'إغلاق',
  };
}

export function CommandPalette({ visible, onClose, entries, onSelect }: Props) {
  const c = useColors();
  const { i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const copy = useMemo(() => getPaletteCopy(lang), [lang]);
  const styles = useMemo(() => createStyles(c), [c]);
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!visible) setQuery('');
  }, [visible]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose]);

  const filtered = useMemo(() => filterNavCatalog(entries, query), [entries, query]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <RtlModalRoot
        style={StyleSheet.flatten([
          styles.overlay,
          { paddingTop: Math.max(insets.top + spacing.xl, 56) },
        ])}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.dialog, elevation(c, 'lg')]}>
          <View style={styles.searchHeader}>
            <MaterialIcons name="search" size={20} color={c.accent} />
            <AppTextInput
              value={query}
              onChangeText={setQuery}
              placeholder={copy.placeholder}
              placeholderTextColor={c.textCaption}
              autoFocus
              returnKeyType="search"
              style={styles.searchInput}
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityRole="button">
                <MaterialIcons name="cancel" size={18} color={c.textCaption} />
              </Pressable>
            ) : null}
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={copy.close}
              style={styles.escBadge}
            >
              <Text translate={false} style={styles.escText}>
                ESC
              </Text>
            </Pressable>
          </View>

          <FlatList
            data={filtered.slice(0, 48)}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            style={styles.list}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <MaterialIcons name="manage-search" size={28} color={c.textCaption} />
                <Text style={styles.empty}>{copy.empty}</Text>
              </View>
            }
            renderItem={({ item }) => (
              <PaletteRow
                entry={item}
                styles={styles}
                c={c}
                onPress={() => {
                  onSelect(item);
                  onClose();
                }}
              />
            )}
          />
        </View>
      </RtlModalRoot>
    </Modal>
  );
}

function PaletteRow({
  entry,
  onPress,
  styles,
  c,
}: {
  entry: NavCatalogEntry;
  onPress: () => void;
  styles: ReturnType<typeof createStyles>;
  c: AppColors;
}) {
  const icon = resolveSidebarIcon(entry.icon);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      <View style={styles.rowIcon}>
        <MaterialIcons name={icon} size={18} color={c.accent} />
      </View>
      <View style={styles.rowBody}>
        <Text style={styles.rowLabel} numberOfLines={1}>
          {entry.label}
        </Text>
        {entry.section ? (
          <Text style={styles.rowSection} numberOfLines={1}>
            {entry.section}
          </Text>
        ) : null}
      </View>
      <MaterialIcons name={chevronForwardIcon()} size={18} color={c.textCaption} />
    </Pressable>
  );
}

function createStyles(c: AppColors) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: c.overlay,
      paddingHorizontal: spacing.md,
      alignItems: 'center',
    },
    backdrop: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    dialog: {
      width: '100%',
      maxWidth: 560,
      backgroundColor: c.surface,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: c.border,
      maxHeight: '76%',
      overflow: 'hidden',
    },
    searchHeader: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm + 2,
      paddingHorizontal: spacing.lg,
      height: 52,
      borderBottomWidth: 1,
      borderBottomColor: c.borderSubtle,
      backgroundColor: c.surface,
    },
    searchInput: {
      flex: 1,
      minWidth: 0,
      fontSize: typography.body,
      fontFamily: fonts.medium,
      color: c.text,
      paddingVertical: 0,
      textAlign: inputTextAlign,
    },
    escBadge: {
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: radius.xs,
      backgroundColor: c.surfaceMuted,
      borderWidth: 1,
      borderColor: c.border,
    },
    escText: {
      fontSize: 10,
      fontFamily: fonts.bold,
      color: c.textMuted,
    },
    list: {
      flexGrow: 0,
    },
    listContent: {
      padding: spacing.xs + 2,
    },
    row: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.sm + 2,
      paddingHorizontal: spacing.sm + 2,
      borderRadius: radius.md,
    },
    rowPressed: {
      backgroundColor: c.surfaceMuted,
    },
    rowIcon: {
      width: 34,
      height: 34,
      borderRadius: radius.md,
      backgroundColor: c.softPrimary,
      borderWidth: 1,
      borderColor: c.softPrimaryBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowBody: {
      flex: 1,
      minWidth: 0,
      gap: 1,
    },
    rowLabel: {
      ...textStart,
      fontSize: typography.body,
      fontFamily: fonts.bold,
      color: c.text,
    },
    rowSection: {
      ...textStart,
      fontSize: typography.caption,
      fontFamily: fonts.regular,
      color: c.textMuted,
    },
    emptyBox: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.xxl,
      paddingHorizontal: spacing.lg,
    },
    empty: {
      textAlign: 'center',
      fontSize: typography.small,
      fontFamily: fonts.medium,
      color: c.textMuted,
    },
  });
}

export type { SidebarNavAction };

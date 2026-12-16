import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { vaultsAPI, type VaultTransaction } from '@/api/vaults';
import { AppScreen } from '@/components/layout';
import { AppBadge, AppInput, AppListItem } from '@/components/ui';
import { ResourceList } from '@/components/lists';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { useLocaleStore } from '@/store/localeStore';
import { asText, dateText, money } from '@/utils/format';
import { spacing } from '@/constants/spacing';
import {
  vaultTransactionAccountLabel,
  vaultTransactionBadgeTone,
  vaultTransactionReferenceLabel,
  vaultTransactionTimestamp,
  vaultTransactionTitle,
  vaultTransactionTypeLabel,
} from './vaultTransactionFormat';

export function VaultTransactionsScreen({ navigation }: { navigation: any }) {
  const { t } = useTranslation();
  const isArabic = useLocaleStore((s) => s.language === 'ar');
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query);
  const params = useMemo(() => ({ search: debounced, per_page: 20 }), [debounced]);
  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<VaultTransaction>(
    vaultsAPI.transactionsAll,
    params,
  );
  const styles = useMemo(() => StyleSheet.create({
    searchWrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  }), []);

  return (
    <AppScreen
      title={isArabic ? 'حركات الخزن' : 'Treasury Transactions'}
      subtitle={isArabic ? 'سجل مالي للقراءة والتتبع' : 'Read-only audit ledger'}
      scroll={false}
      onBack={navigation.goBack}
    >
      <View style={styles.searchWrap}>
        <AppInput
          value={query}
          onChangeText={setQuery}
          placeholder={
            isArabic
              ? 'بحث بالمبلغ أو الملاحظة أو الحساب أو النوع...'
              : 'Search by amount, note, account, or type...'
          }
        />
      </View>
      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle={isArabic ? 'لا توجد حركات خزنة' : 'No treasury transactions'}
        keyExtractor={(item, index) => `${asText(item.id, 'tx')}-${index}`}
        renderItem={({ item }) => {
          const accountLabel = vaultTransactionAccountLabel(item, isArabic);
          const branchLabel = typeof item.branch_name === 'string' && item.branch_name.trim()
            ? item.branch_name.trim()
            : null;
          const subtitleParts = [accountLabel, branchLabel, dateText(vaultTransactionTimestamp(item))].filter(Boolean);
          const sign = item.direction === 'out' ? '-' : '+';

          return (
            <AppListItem
              title={vaultTransactionTitle(item, t, isArabic)}
              subtitle={subtitleParts.join(' • ')}
              meta={`${sign}${money(item.amount ?? 0)} • ${vaultTransactionReferenceLabel(item, isArabic)}`}
              badge={
                <AppBadge
                  label={vaultTransactionTypeLabel(item.type, t, isArabic)}
                  tone={vaultTransactionBadgeTone(item.type, item.direction)}
                />
              }
              onPress={() => navigation.navigate('VaultTransactionDetail', { id: String(item.id) })}
            />
          );
        }}
      />
    </AppScreen>
  );
}

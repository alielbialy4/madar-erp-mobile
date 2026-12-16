import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppButton, AppChip, AppDatePicker, AppInput } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { flexRow } from '@/constants/layout';
import { AppBadge } from '@/components/ui/AppBadge';
import { FinancialRow } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import { useToast } from '@/components/feedback';
import { giftCardsAPI } from '@/api/giftCards';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { emitDomainInvalidation } from '@/services/cache/domainInvalidation';
import { useFocusReload } from '@/hooks/useFocusReload';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { hasPermission } from '@/utils/permissions';
import { extractData } from '@/utils/data';
import { asText, money } from '@/utils/format';
import { giftCardStatusLabel, giftCardStatusTone } from '@/utils/marketingLabels';
import { normalizeApiError } from '@/utils/errors';
import { spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';

export function GiftCardsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const branch = useBranchStore((s) => s.activeBranch);
  const canManage = hasPermission(user, 'manage_gift_cards');
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query);
  const [stats, setStats] = useState<Record<string, unknown> | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [balance, setBalance] = useState('');
  const [code, setCode] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [notes, setNotes] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkOpen, setCheckOpen] = useState(false);
  const [checkCode, setCheckCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [checkedCard, setCheckedCard] = useState<Record<string, unknown> | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);

  const listParams = useMemo(
    () => ({
      ...(debounced ? { search: debounced } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
    }),
    [debounced, statusFilter],
  );

  const { items, loading, refreshing, error: listError, refresh, loadMore } = useListResource<Record<string, unknown>>(
    giftCardsAPI.getAll as never,
    listParams,
    { refreshOnFocus: true, invalidateDomains: ['marketing', 'sales'] },
  );

  const loadStats = useCallback(() => {
    void giftCardsAPI.statistics().then((res) => setStats(extractData(res) as Record<string, unknown> | null)).catch(() => setStats(null));
  }, []);

  const didFocusRef = useRef(false);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useFocusEffect(
    useCallback(() => {
      if (!didFocusRef.current) {
        didFocusRef.current = true;
        return;
      }
      loadStats();
    }, [loadStats]),
  );

  useFocusReload(loadStats, ['marketing', 'sales']);

  const createCard = async () => {
    if (!canManage) {
      setError('ليس لديك صلاحية لتنفيذ هذه العملية.');
      return;
    }
    const amt = Number(balance);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('أدخل رصيداً موجباً');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await giftCardsAPI.create({
        initial_balance: amt,
        branch_id: branch?.id ?? null,
        ...(code.trim() ? { code: code.trim() } : {}),
        ...(expiresAt.trim() ? { expires_at: expiresAt.trim() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      toast.success('تم إنشاء بطاقة الهدية');
      emitDomainInvalidation('marketing');
      setCreateOpen(false);
      setBalance('');
      setCode('');
      setExpiresAt('');
      setNotes('');
      await refresh();
      loadStats();
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const runCheck = async () => {
    const trimmed = checkCode.trim();
    if (!trimmed) {
      setCheckError('أدخل كود البطاقة');
      return;
    }
    setCheckError(null);
    setChecking(true);
    try {
      const res = await giftCardsAPI.check(trimmed);
      setCheckedCard((extractData(res) as Record<string, unknown> | null) ?? null);
    } catch (err) {
      setCheckedCard(null);
      setCheckError(normalizeApiError(err).message);
    } finally {
      setChecking(false);
    }
  };

  const activeCount = stats ? stats.total_active ?? stats.active_count ?? stats.active ?? items.length : items.length;
  const outstandingBalance = stats
    ? stats.total_outstanding_balance ?? stats.total_balance ?? stats.total_remaining ?? 0
    : 0;

  return (
    <ListScreenLayout
      title="بطاقات الهدايا"
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث بالكود..."
      onRefresh={() => {
        loadStats();
        void refresh();
      }}
      refreshing={refreshing}
      fab={canManage ? { onPress: () => { setError(null); setCreateOpen(true); }, label: 'إنشاء بطاقة' } : undefined}
      hero={{
        eyebrow: 'التسويق',
        title: 'بطاقات الهدايا',
        stats: stats
          ? [
              { label: 'نشطة', value: String(activeCount) },
              { label: 'رصيد متبقٍ', value: money(outstandingBalance) },
            ]
          : [{ label: 'البطاقات', value: items.length }],
        actions: (
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
            <AppButton
              title="فحص كود"
              variant="outline"
              onPress={() => {
                setCheckError(null);
                setCheckedCard(null);
                setCheckOpen(true);
              }}
            />
            <AppButton title="تقرير بطاقات الهدايا" variant="secondary" onPress={() => navigation.navigate('ReportViewer', { reportId: 'gift-cards' })} />
          </View>
        ),
        compact: true,
      }}
    >
      <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs, paddingHorizontal: spacing.md, marginBottom: spacing.sm }}>
        {[
          { label: 'الكل', value: '' },
          { label: 'نشطة', value: 'active' },
          { label: 'مستخدمة جزئياً', value: 'partially_used' },
          { label: 'مستخدمة', value: 'used' },
          { label: 'منتهية', value: 'expired' },
          { label: 'ملغاة', value: 'cancelled' },
        ].map((opt) => (
          <AppChip
            key={opt.value || 'all'}
            label={opt.label}
            active={statusFilter === opt.value}
            onPress={() => setStatusFilter(opt.value)}
          />
        ))}
      </View>

      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={listError}
        onRefresh={() => {
          loadStats();
          void refresh();
        }}
        onEndReached={loadMore}
        emptyTitle="لا بطاقات"
        emptyCtaLabel={canManage ? 'إنشاء بطاقة' : undefined}
        onEmptyCta={canManage ? () => { setError(null); setCreateOpen(true); } : undefined}
        keyExtractor={(item, i) => String(item.id ?? i)}
        renderItem={({ item }) => {
          const current = Number(item.current_balance ?? item.remaining_balance ?? 0);
          return (
            <FinancialRow
              primary={asText(item.code)}
              secondary={`${money(current)} / ${money(item.initial_balance ?? 0)}`}
              amount={current}
              currency="ج.م"
              status={<AppBadge label={giftCardStatusLabel(item.status)} tone={giftCardStatusTone(item.status)} />}
              onPress={() => navigation.navigate('GiftCardDetail', { id: String(item.id) })}
            />
          );
        }}
      />

      <AppBottomSheet visible={createOpen} onClose={() => setCreateOpen(false)} title="إنشاء بطاقة هدية">
        <View style={{ gap: spacing.md }}>
          <AppInput label="الرصيد" value={balance} onChangeText={setBalance} keyboardType="decimal-pad" required />
          <AppInput label="كود (اختياري)" value={code} onChangeText={setCode} />
          <AppDatePicker label="تاريخ الانتهاء (اختياري)" value={expiresAt} onChange={setExpiresAt} />
          <AppInput label="ملاحظات (اختياري)" value={notes} onChangeText={setNotes} />
          {error ? <Text style={{ color: c.danger }}>{error}</Text> : null}
          <AppButton title="إنشاء" onPress={() => void createCard()} loading={busy} />
        </View>
      </AppBottomSheet>

      <AppBottomSheet visible={checkOpen} onClose={() => setCheckOpen(false)} title="فحص رصيد بطاقة الهدية">
        <View style={{ gap: spacing.md }}>
          <AppInput label="كود البطاقة" value={checkCode} onChangeText={setCheckCode} autoCapitalize="characters" required />
          {checkError ? <Text style={{ color: c.danger }}>{checkError}</Text> : null}
          {checkedCard ? (
            <View style={{ gap: spacing.xs, padding: spacing.md, borderRadius: 12, backgroundColor: c.surfaceMuted }}>
              <Text style={{ fontWeight: '700', color: c.text }}>{asText(checkedCard.code)}</Text>
              <Text style={{ color: c.text }}>الحالة: {giftCardStatusLabel(checkedCard.status)}</Text>
              <Text style={{ color: c.primary, fontWeight: '700' }}>
                الرصيد الحالي: {money(checkedCard.current_balance ?? 0)} / {money(checkedCard.initial_balance ?? 0)}
              </Text>
              {checkedCard.id ? (
                <AppButton
                  title="فتح تفاصيل البطاقة"
                  variant="outline"
                  size="sm"
                  onPress={() => {
                    setCheckOpen(false);
                    navigation.navigate('GiftCardDetail', { id: String(checkedCard.id) });
                  }}
                />
              ) : null}
            </View>
          ) : null}
          <AppButton title="فحص الكود" onPress={() => void runCheck()} loading={checking} />
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

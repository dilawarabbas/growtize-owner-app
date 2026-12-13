import { Pressable, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { BILLS_MAX, getVendorBills, type IdName, type PayFor } from '@/api/money';
import { rs, toNumber } from '@/lib/format';
import { CheckBox } from '@/features/couriers/ui';
import { ymdToDmy } from '@/features/couriers/util';
import { ErrorState, Loading, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { ChoiceChips } from './ui';

/**
 * What a wallet payment pays (Send money, Book it): an account, or a vendor's bills (§8.10, 13-12-2026). With a vendor
 * the bills ticked are paid, or with none ticked their oldest first, so the bills are marked paid in Growtize.
 */
export function PayForPicker({ bookTo, vendors, value, onChange, accountLabel, amount }: { bookTo: IdName[]; vendors: IdName[]; value: PayFor; onChange: (v: PayFor) => void; accountLabel: string; amount?: number | null }) {
  return (
    <Stack gap={12}>
      {vendors.length ? (
        <ChoiceChips
          label="It pays"
          items={[
            { key: 'vendor', label: 'A vendor’s bills' },
            { key: 'account', label: 'Something else' },
          ]}
          value={value.kind}
          onChange={(k) => onChange(k === 'vendor' ? { kind: 'vendor', supplierId: null, billIds: [] } : { kind: 'account', accountId: null })}
        />
      ) : null}
      {value.kind === 'account' ? (
        <ChoiceChips label={accountLabel} items={bookTo.map((a) => ({ key: a.id, label: a.name }))} value={value.accountId} onChange={(id) => onChange({ kind: 'account', accountId: id })} help={value.accountId === null ? 'The account this payment is for.' : undefined} />
      ) : (
        <>
          <ChoiceChips label="Vendor" items={vendors.map((v) => ({ key: v.id, label: v.name }))} value={value.supplierId} onChange={(id) => onChange({ kind: 'vendor', supplierId: id, billIds: [] })} />
          {value.supplierId !== null ? <Bills supplierId={value.supplierId} ticked={value.billIds} onChange={(billIds) => onChange({ ...value, billIds })} amount={amount ?? null} /> : null}
        </>
      )}
    </Stack>
  );
}

function Bills({ supplierId, ticked, onChange, amount }: { supplierId: number; ticked: number[]; onChange: (ids: number[]) => void; amount: number | null }) {
  const q = useQuery({ queryKey: ['money', 'vendor-bills', supplierId], queryFn: () => getVendorBills(supplierId) });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const rows = q.data;
  if (!rows.length) return <T v="xs" muted>This vendor has no bills left to pay.</T>;
  const on = new Set(ticked);
  const left = rows.filter((b) => on.has(b.id)).reduce((a, b) => a + toNumber(b.left), 0);
  const toggle = (id: number) => onChange(on.has(id) ? ticked.filter((x) => x !== id) : ticked.length < BILLS_MAX ? [...ticked, id] : ticked);
  return (
    <Stack gap={6}>
      <T v="sm" b color={colors.fg2}>Bills to pay</T>
      <View style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 12, overflow: 'hidden' }}>
        {rows.map((b, i) => (
          <Pressable
            key={b.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on.has(b.id) }}
            accessibilityLabel={`${b.code}, ${rs(b.left)} left`}
            onPress={() => toggle(b.id)}
            style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10, minHeight: 48, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }, pressed && { backgroundColor: colors.surface2 }]}
          >
            <CheckBox on={on.has(b.id)} />
            <View style={{ flex: 1 }}>
              <T v="sm" b>{b.code}</T>
              <T v="xs" muted>{[ymdToDmy(b.billDate), b.supplierRef].filter(Boolean).join(' · ')}{toNumber(b.paid) > 0 ? ` · ${rs(b.paid)} of ${rs(b.total)} paid` : ''}</T>
            </View>
            <T v="sm" b num>{rs(b.left)}</T>
          </Pressable>
        ))}
      </View>
      {ticked.length ? (
        <T v="xs" b tone={amount !== null && amount > left ? 'warn' : undefined} muted={!(amount !== null && amount > left)}>
          {`${ticked.length === 1 ? '1 bill' : `${ticked.length} bills`} ticked, ${rs(left)} left on them.${amount !== null && amount > left ? ` The payment is ${rs(amount - left)} more than that.` : ''}`}
        </T>
      ) : (
        <T v="xs" muted>None ticked: the payment pays their oldest bills first.</T>
      )}
    </Stack>
  );
}

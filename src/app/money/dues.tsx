import { useState } from 'react';
import { Pressable, ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DUE_BUCKETS, getCash, getDues, isSupplierBill, payDue, type Due, type DueDirection, type Dues, type IdName } from '@/api/money';
import { rs, toNumber } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { ymdToDmy } from '@/features/couriers/util';
import { afterPaying, BUCKET_LABEL } from '@/features/money/logic';
import { AmountField, ChoiceChips, DayField, ErrorNote, FootNote, grouped, rupees, useDay, useKey } from '@/features/money/ui';
import { AppBar, Button, Card, ErrorState, Grid, List, ListRow, Loading, Row, Screen, SectionLabel, Sheet, Stack, Tabs } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

/** Dues: what the business owes (bills, salaries) and what is owed to it, by pay-by date. */
export default function DuesScreen() {
  const p = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<DueDirection>(p.tab === 'receive' ? 'receive' : 'pay');
  const q = useQuery({ queryKey: ['money', 'dues', tab], queryFn: () => getDues(tab) });
  const [settling, setSettling] = useState<Due | null>(null);
  const pay = tab === 'pay';
  return (
    <Screen
      padded={false}
      header={
        <>
          <AppBar title={pay ? 'Due to pay' : 'Due to receive'} sub={pay ? 'Bills, salaries and other dues' : 'Money owed to the business'} />
          <Tabs items={[{ key: 'pay', label: 'To pay' }, { key: 'receive', label: 'To receive' }]} value={tab} onChange={setTab} />
        </>
      }
      onRefresh={() => q.refetch()}
    >
      <Stack style={{ padding: 16 }}>
        {q.isPending ? <Loading /> : null}
        {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
        {q.data ? <List_ d={q.data} pay={pay} settle={setSettling} /> : null}
      </Stack>
      {settling && q.data ? <SettleSheet due={settling} payFrom={q.data.payFrom} onClose={() => setSettling(null)} /> : null}
    </Screen>
  );
}

function List_({ d, pay, settle }: { d: Dues; pay: boolean; settle: (x: Due) => void }) {
  const soon = toNumber(d.totals.overdue) + toNumber(d.totals.this_week);
  const flagged = d.rows.filter((x) => x.issues.length).length;
  return (
    <>
      <Grid cols={2}>
        <Card kind="amber" tight>
          <T v="xs" color="#6E4300">Overdue and this week</T>
          <T v="kpi">{rs(soon)}</T>
          <T v="xs" color="#6E4300">{toNumber(d.totals.overdue) ? `${rs(d.totals.overdue)} overdue${flagged ? ` · ${flagged} flagged` : ''}` : 'nothing overdue'}</T>
        </Card>
        <Card tight>
          <T v="xs" muted>Later</T>
          <T v="kpi">{rs(toNumber(d.totals.next_week) + toNumber(d.totals.later) + toNumber(d.totals.no_date))}</T>
          <T v="xs" muted>{toNumber(d.totals.no_date) ? `${rs(d.totals.no_date)} with no pay-by date` : 'next week and after'}</T>
        </Card>
      </Grid>
      {DUE_BUCKETS.map((b) => {
        const rows = d.rows.filter((x) => x.bucket === b);
        if (!rows.length) return null;
        return (
          <Stack key={b} gap={8}>
            <SectionLabel>{`${BUCKET_LABEL[b]} · ${rs(d.totals[b])}`}</SectionLabel>
            <List>
              {rows.map((x, i) => {
                const flag = x.issues[0];
                const sub = [x.payBy ? `${b === 'overdue' ? 'was due' : 'due'} ${ymdToDmy(x.payBy)}` : null, x.typeName, x.code, x.state === 'part' ? `${rs(x.settled)} settled` : null].filter(Boolean).join(' · ');
                return (
                  <ListRow
                    key={x.id}
                    first={i === 0}
                    title={x.person && !x.name.includes(x.person) ? `${x.person} · ${x.name}` : x.name}
                    sub={
                      <Stack gap={2}>
                        <T v="xs" muted>{sub}</T>
                        {flag ? <T v="xs" b tone="warn">{flag.title}</T> : null}
                      </Stack>
                    }
                    right={
                      <Stack gap={6} style={{ alignItems: 'flex-end' }}>
                        <T v="sm" b num>{rs(x.left)}</T>
                        {flag ? (
                          <SmallButton label="Check" warn onPress={() => router.push({ pathname: '/money/issue/[id]', params: { id: String(flag.id) } })} />
                        ) : isSupplierBill(x) ? (
                          <T v="xs" muted>Pay in the portal</T>
                        ) : (
                          <SmallButton label={pay ? 'Pay' : 'Received'} onPress={() => settle(x)} />
                        )}
                      </Stack>
                    }
                  />
                );
              })}
            </List>
          </Stack>
        );
      })}
      {d.rows.length ? null : <T v="sm" muted center>Nothing due.</T>}
      <FootNote>{pay ? 'Supplier bills are paid in the portal (Purchasing › Bills).' : 'Courier payments are marked received on the Couriers tab.'}</FootNote>
    </>
  );
}

function SmallButton({ label, onPress, warn }: { label: string; onPress: () => void; warn?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
      style={({ pressed }) => [{ backgroundColor: warn ? colors.warnSoft : colors.accentSoft, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16 }, pressed && { opacity: 0.8 }]}
    >
      <T v="xs" b color={warn ? colors.warn : colors.onAccentSoft}>{label}</T>
    </Pressable>
  );
}

function SettleSheet({ due, payFrom, onClose }: { due: Due; payFrom: IdName[]; onClose: () => void }) {
  const qc = useQueryClient();
  const cash = useQuery({ queryKey: ['money', 'cash'], queryFn: () => getCash() });
  return (
    <Sheet visible onClose={onClose} label={`${due.direction === 'pay' ? 'Pay' : 'Receive'} ${due.name}`}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 14, paddingBottom: 4 }}>
        <SettleForm
          due={due}
          payFrom={payFrom}
          balances={cash.data?.rows}
          onClose={onClose}
          onDone={() => {
            void qc.invalidateQueries({ queryKey: ['money'] });
            void qc.invalidateQueries({ queryKey: ['today'] });
          }}
        />
      </ScrollView>
    </Sheet>
  );
}

function SettleForm({ due, payFrom, balances, onClose, onDone }: { due: Due; payFrom: IdName[]; balances?: { accountId: number; closing: string }[]; onClose: () => void; onDone: () => void }) {
  const paying = due.direction === 'pay';
  const [amount, setAmount] = useState(grouped(toNumber(due.left)));
  const [account, setAccount] = useState(payFrom[0]?.id ?? 0);
  const day = useDay();
  const [note, setNote] = useState('');
  const { key } = useKey();
  const n = rupees(amount) ?? 0;
  const acc = payFrom.find((a) => a.id === account);
  const balance = balances?.find((b) => b.accountId === account)?.closing;
  const bal = paying && balance !== undefined ? afterPaying(toNumber(balance), n) : null;
  const left = toNumber(due.left);
  const tooEarly = due.date !== null && day.ymd !== null && day.ymd < due.date;
  const amountHelp = n <= 0 ? 'Enter the amount.' : n > left ? `Only ${rs(left)} is left.` : n < left ? 'Less than what is left settles part of it; the rest stays due.' : undefined;
  // Growtize accepts a payment above the book balance: the help line warns, it does not block
  const ready = n > 0 && n <= left && !day.error && !tooEarly && account > 0;
  const save = useMutation({ mutationFn: () => payDue(due.id, { amount: n.toFixed(2), accountId: account, date: day.ymd!, note: note.trim(), version: due.version, key }), onSuccess: onDone });

  if (save.isSuccess) {
    const rest = left - n;
    return (
      <Stack gap={12}>
        <T v="h2" center accessibilityRole="header">{`${rs(n)} ${paying ? 'paid' : 'received'}`}</T>
        <T v="sm" muted center>{`V-${save.data.entryId} posted. ${rest > 0 ? `${rs(rest)} of ${due.name} is still due.` : `${due.name} is settled.`}`}</T>
        <Button title="Done" full onPress={onClose} />
      </Stack>
    );
  }
  return (
    <>
      <Stack gap={4}>
        <T v="h2" accessibilityRole="header" style={{ fontSize: 20, lineHeight: 26 }}>{`${paying ? 'Pay' : 'Receive'} ${due.name}`}</T>
        <T v="sm" muted>{[due.code, due.payBy ? `due ${ymdToDmy(due.payBy)}` : null, `${rs(due.left)} left`].filter(Boolean).join(' · ')}</T>
      </Stack>
      <AmountField value={amount} onChange={setAmount} help={amountHelp} helpTone={n <= 0 || n > left ? 'bad' : undefined} />
      <ChoiceChips
        label={paying ? 'Pay from' : 'Received into'}
        items={payFrom.map((a) => ({ key: a.id, label: a.name }))}
        value={account}
        onChange={setAccount}
        help={acc && bal ? (bal.enough ? `${acc.name}: ${rs(balance)} now, ${rs(bal.after)} after` : `${acc.name} has only ${rs(balance)} in the books; this takes it below zero`) : undefined}
        helpTone={bal && !bal.enough ? 'warn' : undefined}
      />
      <Row gap={10} top>
        <DayField day={day} style={{ flex: 1 }} />
        <Field style={{ flex: 1.3 }} label="Note" value={note} onChangeText={setNote} placeholder={paying ? 'e.g. IBFT to the supplier' : 'e.g. Cheque deposited'} maxLength={200} />
      </Row>
      {tooEarly ? <T v="xs" tone="bad" b>{`The date cannot be before the voucher (${ymdToDmy(due.date!)}).`}</T> : null}
      <ErrorNote error={save.error} />
      <Button title={`${paying ? 'Pay' : 'Mark received'} with fingerprint`} icon="fingerprint" full busy={save.isPending} disabled={!ready} onPress={() => save.mutate()} />
    </>
  );
}

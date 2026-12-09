import { useState } from 'react';
import { Pressable, ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getAccounts, getDues, payDue, type Due, type Dues, type MoneyAccount } from '@/api/money';
import { rs, rsShort, toNumber } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { ymdToDmy } from '@/features/couriers/util';
import { afterPaying } from '@/features/money/logic';
import { AmountField, ChoiceChips, DayField, ErrorNote, FootNote, grouped, rupees, useDay, useKey } from '@/features/money/ui';
import { AppBar, Button, Card, ErrorState, Grid, List, ListRow, Loading, Row, Screen, SectionLabel, Sheet, Stack, Tabs } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

type Tab = 'pay' | 'receive';
const GROUPS: { key: Due['group']; label: string; red?: boolean }[] = [
  { key: 'overdue', label: 'Overdue', red: true },
  { key: 'week', label: 'This week' },
  { key: 'next', label: 'Next week' },
];

/** Dues: bills, salaries and recurring payments to pay, and the money still to come in. */
export default function DuesScreen() {
  const p = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(p.tab === 'receive' ? 'receive' : 'pay');
  const q = useQuery({ queryKey: ['money', 'dues'], queryFn: getDues });
  const [paying, setPaying] = useState<Due | null>(null);
  return (
    <Screen
      padded={false}
      header={
        <>
          <AppBar title={tab === 'pay' ? 'Due to pay' : 'Due to receive'} sub={tab === 'pay' ? 'Bills, salaries and recurring payments' : 'Courier payments and the wallet'} />
          <Tabs items={[{ key: 'pay', label: 'To pay' }, { key: 'receive', label: 'To receive' }]} value={tab} onChange={setTab} />
        </>
      }
      onRefresh={() => q.refetch()}
    >
      <Stack style={{ padding: 16 }}>
        {q.isPending ? <Loading /> : null}
        {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
        {q.data ? tab === 'pay' ? <ToPay d={q.data} pay={setPaying} /> : <ToReceive d={q.data} /> : null}
      </Stack>
      {paying ? <PaySheet due={paying} onClose={() => setPaying(null)} /> : null}
    </Screen>
  );
}

function ToPay({ d, pay }: { d: Dues; pay: (x: Due) => void }) {
  return (
    <>
      <Grid cols={2}>
        <Card kind="amber" tight>
          <T v="xs" color="#6E4300">Due this week</T>
          <T v="kpi">{rs(d.dueThisWeek)}</T>
          <T v="xs" color="#6E4300">{d.overdue ? `${d.overdue} overdue${d.duplicates ? ', may be a duplicate' : ''}` : 'nothing overdue'}</T>
        </Card>
        <Card tight>
          <T v="xs" muted>Cash and bank now</T>
          <T v="kpi">{rsShort(d.cashAndBank)}</T>
          <T v="xs" b tone={toNumber(d.cashAndBank) >= toNumber(d.dueThisWeek) ? 'ok' : 'bad'}>{toNumber(d.cashAndBank) >= toNumber(d.dueThisWeek) ? 'enough to pay' : 'not enough this week'}</T>
        </Card>
      </Grid>
      {GROUPS.map((g) => {
        const rows = d.toPay.filter((x) => x.group === g.key);
        if (!rows.length) return null;
        return (
          <Stack key={g.key} gap={8}>
            <SectionLabel>{g.label}</SectionLabel>
            <List>
              {rows.map((x, i) => (
                <ListRow
                  key={x.id}
                  first={i === 0}
                  title={x.ref ? `${x.name} · bill ${x.ref}` : x.name}
                  sub={<T v="xs" muted={!x.duplicateIssue} tone={x.duplicateIssue ? 'warn' : undefined}>{`${g.key === 'overdue' ? 'was due' : 'due'} ${ymdToDmy(x.due).slice(0, 5)} · ${x.sub}`}</T>}
                  right={
                    <Stack gap={6} style={{ alignItems: 'flex-end' }}>
                      <T v="sm" b num>{rs(x.amount)}</T>
                      {x.duplicateIssue ? (
                        <SmallButton label={`Check ${x.duplicateIssue}`} warn onPress={() => router.push({ pathname: '/money/issue/[code]', params: { code: x.duplicateIssue! } })} />
                      ) : (
                        <SmallButton label="Pay" onPress={() => pay(x)} />
                      )}
                    </Stack>
                  }
                />
              ))}
            </List>
          </Stack>
        );
      })}
      {d.toPay.length ? null : <T v="sm" muted center>Nothing due.</T>}
    </>
  );
}

function ToReceive({ d }: { d: Dues }) {
  const overdue = d.toReceive.filter((r) => r.group === 'overdue');
  const ready = d.toReceive.filter((r) => r.group === 'ready');
  return (
    <>
      <Grid cols={2}>
        <Card kind="amber" tight>
          <T v="xs" color="#6E4300">Overdue</T>
          <T v="kpi">{rs(overdue.reduce((t, r) => t + toNumber(r.amount), 0))}</T>
          <T v="xs" color="#6E4300">{`${overdue.length} courier ${overdue.length === 1 ? 'payment' : 'payments'}`}</T>
        </Card>
        <Card tight>
          <T v="xs" muted>LogiPay wallet</T>
          <T v="kpi">{rs(d.walletReady)}</T>
          <T v="xs" muted>ready to pay out</T>
        </Card>
      </Grid>
      {[
        { label: 'Overdue', rows: overdue },
        { label: 'Ready now', rows: ready },
      ].map((g) =>
        g.rows.length ? (
          <Stack key={g.label} gap={8}>
            <SectionLabel>{g.label}</SectionLabel>
            <List>
              {g.rows.map((r, i) => (
                <ListRow
                  key={r.id}
                  first={i === 0}
                  title={r.name}
                  sub={r.sub}
                  right={
                    <Stack gap={6} style={{ alignItems: 'flex-end' }}>
                      <T v="sm" b num>{rs(r.amount)}</T>
                      {r.courierPaymentId ? (
                        <SmallButton label="Mark received" onPress={() => router.push({ pathname: '/payment/[id]', params: { id: String(r.courierPaymentId), receive: '1' } })} />
                      ) : (
                        <SmallButton label="Open" onPress={() => router.push('/money/cash')} />
                      )}
                    </Stack>
                  }
                />
              ))}
            </List>
          </Stack>
        ) : null,
      )}
      <FootNote>Marking money received asks for your fingerprint and posts a receipt voucher.</FootNote>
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

function PaySheet({ due, onClose }: { due: Due; onClose: () => void }) {
  const qc = useQueryClient();
  const accounts = useQuery({ queryKey: ['money', 'accounts'], queryFn: getAccounts });
  return (
    <Sheet visible onClose={onClose} label={`Pay ${due.name}`}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 14, paddingBottom: 4 }}>
        {accounts.data ? <PayForm due={due} accounts={accounts.data} onClose={onClose} onPaid={() => { void qc.invalidateQueries({ queryKey: ['money'] }); void qc.invalidateQueries({ queryKey: ['today'] }); }} /> : <Loading />}
      </ScrollView>
    </Sheet>
  );
}

function PayForm({ due, accounts, onClose, onPaid }: { due: Due; accounts: MoneyAccount[]; onClose: () => void; onPaid: () => void }) {
  const [amount, setAmount] = useState(grouped(toNumber(due.amount)));
  const [from, setFrom] = useState(accounts[0]?.id ?? 0);
  const day = useDay();
  const [note, setNote] = useState('');
  const { key } = useKey();
  const n = rupees(amount) ?? 0;
  const acc = accounts.find((a) => a.id === from);
  const bal = afterPaying(toNumber(acc?.balance), n);
  const left = toNumber(due.amount);
  const amountHelp = n <= 0 ? 'Enter the amount.' : n > left ? `Only ${rs(left)} is left to pay.` : n < left ? 'Less than the bill pays part of it; the rest stays due.' : undefined;
  const ready = n > 0 && n <= left && bal.enough && !day.error;
  const pay = useMutation({ mutationFn: () => payDue(due.id, { amount: n.toFixed(2), accountId: from, on: day.ymd!, note: note.trim(), key }), onSuccess: onPaid });

  if (pay.isSuccess) {
    return (
      <Stack gap={12}>
        <T v="h2" center accessibilityRole="header">{`${rs(n)} paid`}</T>
        <T v="sm" muted center>{pay.data ? `${rs(pay.data.amount)} of ${due.name} is still due.` : `${due.name} is paid in full.`}</T>
        <Button title="Done" full onPress={onClose} />
      </Stack>
    );
  }
  return (
    <>
      <Stack gap={4}>
        <T v="h2" accessibilityRole="header" style={{ fontSize: 20, lineHeight: 26 }}>{`Pay ${due.name}`}</T>
        <T v="sm" muted>{[due.ref ? `Bill ${due.ref}` : null, `due ${ymdToDmy(due.due)}`, `${rs(due.amount)} left`].filter(Boolean).join(' · ')}</T>
      </Stack>
      <AmountField value={amount} onChange={setAmount} help={amountHelp} helpTone={n <= 0 || n > left ? 'bad' : undefined} />
      <ChoiceChips
        label="Pay from"
        items={accounts.map((a) => ({ key: a.id, label: a.name }))}
        value={from}
        onChange={setFrom}
        help={acc ? (bal.enough ? `${acc.name}: ${rs(acc.balance)} now, ${rs(bal.after)} after` : `${acc.name} has only ${rs(acc.balance)}`) : undefined}
        helpTone={bal.enough ? undefined : 'bad'}
      />
      <Row gap={10} top>
        <DayField day={day} style={{ flex: 1 }} />
        <Field style={{ flex: 1.3 }} label="Note" value={note} onChangeText={setNote} placeholder="e.g. IBFT to the supplier" maxLength={200} />
      </Row>
      <ErrorNote error={pay.error} />
      <Button title="Pay with fingerprint" icon="fingerprint" full busy={pay.isPending} disabled={!ready} onPress={() => pay.mutate()} />
    </>
  );
}

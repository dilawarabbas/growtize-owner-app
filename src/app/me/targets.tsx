import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { daysInMonth, getTargets, monthName, putTargets, targetMonths, type Targets } from '@/api/settings';
import { parseAmount, rs, toNumber } from '@/lib/format';
import { AppBar, Button, Card, Chip, ChipRow, ErrorState, Loading, Row, Screen, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors, fonts, radius } from '@/ui/theme';

const rsM = (n: number) => `Rs ${(n / 1_000_000).toFixed(2)} m`;
const grouped = (n: number | null) => (n === null ? '' : n.toLocaleString('en-US'));

export default function TargetsScreen() {
  const [{ months, initial }] = useState(() => targetMonths());
  const [month, setMonth] = useState(initial);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['targets', month], queryFn: () => getTargets(month) });

  // what the owner has typed, per store, for the month shown
  const [typed, setTyped] = useState<Record<number, string>>({});
  const [saved, setSaved] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // fill the fields when a month loads or a save comes back (not on every background refetch, which would wipe typing)
  const loaded = q.data ? `${q.data.month}#${q.data.version}` : null;
  // (adjusted during render when `loaded` changes; react.dev: "adjusting state when a prop changes")
  const [seenLoaded, setSeenLoaded] = useState<string | null>(null);
  if (loaded !== seenLoaded) {
    setSeenLoaded(loaded);
    if (q.data) {
      setTyped(Object.fromEntries(q.data.stores.map((s) => [s.storeId, s.sales === null ? '' : grouped(Math.round(toNumber(s.sales)))])));
      setProblem(null);
    }
  }

  const save = useMutation({
    // a field left empty is no target for that store (sales null)
    mutationFn: (d: Targets) =>
      putTargets(
        month,
        d.stores.map((s) => {
          const n = parseAmount(typed[s.storeId] ?? '');
          return { storeId: s.storeId, sales: n === null ? null : `${n}.00` };
        }),
        d.version,
      ),
    onSuccess: (next) => {
      qc.setQueryData(['targets', month], next);
      void qc.invalidateQueries({ queryKey: ['today'] });
      setSaved(true);
    },
    onError: (e) => {
      const err = e as { status?: number; code?: string; message?: string };
      setProblem(
        err.code === 'VERSION_CONFLICT'
          ? 'These targets were changed somewhere else. The latest ones are shown; check them and save again.'
          : err.code === 'NETWORK'
            ? 'No connection. The targets were not saved.'
            : (err.message ?? 'The targets were not saved.'),
      );
      if (err.code === 'VERSION_CONFLICT') void qc.invalidateQueries({ queryKey: ['targets', month] });
    },
  });

  const d = q.data;
  const total = d ? d.stores.reduce((t, s) => t + (parseAmount(typed[s.storeId] ?? '') ?? 0), 0) : 0;
  const days = daysInMonth(month);

  return (
    <Screen header={<AppBar title="Monthly targets" sub="Today shows your pace against these" />} padded={false} refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <ChipRow>
        {months.map((m) => (
          <Chip key={m} label={monthName(m)} on={m === month} onPress={() => {
            setMonth(m);
            setSaved(false);
          }} />
        ))}
      </ChipRow>
      <Stack style={{ paddingHorizontal: 16 }}>
        {q.isPending ? <Loading /> : null}
        {q.isError && !d ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
        {d ? (
          <>
            {d.stores.map((s) => {
              const label = `${s.store} · sales target (Rs)`;
              return (
                <Card key={s.storeId} tight>
                  <View style={{ gap: 6 }}>
                    <T v="sm" b>{label}</T>
                    <TextInput
                      accessibilityLabel={label}
                      accessibilityHint="Leave empty for no target"
                      value={typed[s.storeId] ?? ''}
                      onChangeText={(t) => {
                        setTyped((cur) => ({ ...cur, [s.storeId]: grouped(parseAmount(t)) }));
                        setSaved(false);
                      }}
                      keyboardType="number-pad"
                      inputMode="numeric"
                      placeholder="No target"
                      placeholderTextColor={colors.faint}
                      style={{ minHeight: 52, borderWidth: 1, borderColor: colors.line2, borderRadius: radius.md, paddingHorizontal: 14, fontFamily: fonts.regular, fontSize: 16, color: colors.fg, fontVariant: ['tabular-nums'] }}
                    />
                  </View>
                </Card>
              );
            })}

            <Card kind="mint">
              <Row between>
                <T v="body" b>All stores</T>
                <T v="kpi">{rsM(total)}</T>
              </Row>
              <T v="sm" color={colors.onAccentSoft}>{`That is ${rs(total / days)} a day over ${days} days.`}</T>
            </Card>

            {problem ? (
              <Card kind="rose" tight>
                <T v="sm" b tone="bad" accessibilityRole="alert">{problem}</T>
              </Card>
            ) : null}
            {saved ? (
              <T v="sm" b tone="ok" center accessibilityLiveRegion="polite">{`${monthName(month)} targets saved.`}</T>
            ) : null}

            <Button title="Save targets" onPress={() => save.mutate(d)} busy={save.isPending} full />
          </>
        ) : null}
      </Stack>
    </Screen>
  );
}

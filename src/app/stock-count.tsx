import { useEffect, useMemo, useState } from 'react';
import { TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { keepPreviousData, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { COUNT_MAX, countDifference, countProblem, getCountSheet, saveCount, SHEET_PAGE, sortOutcomes, type Counted, type SheetRow } from '@/api/stock';
import { count } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { ErrorNote, FootNote } from '@/features/money/ui';
import { AppBar, Button, Card, Chip, Empty, ErrorState, List, Loading, Row, Screen, Sheet, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors, fonts } from '@/ui/theme';

type Kind = 'all' | 'goods' | 'packing';
const KINDS: { key: Kind; label: string }[] = [
  { key: 'all', label: 'Everything' },
  { key: 'goods', label: 'Goods' },
  { key: 'packing', label: 'Packing material' },
];

/** "1,250" / "86,250.5" in the item's unit */
const qty = (v: string | number) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 3 });
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${qty(Math.abs(n))}`;

/**
 * Stock count (contract §10): type what is on the shelf for any items, then save them together with the fingerprint.
 * Each difference is posted as a count adjustment on its own; an item that moved meanwhile is refused alone and stays
 * filled in to count again. Same as Stock › Count on the website.
 */
export default function StockCountScreen() {
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const [counts, setCounts] = useState<Map<number, Counted>>(new Map());
  const [refused, setRefused] = useState<Map<number, string>>(new Map());
  const [note, setNote] = useState('');
  const [confirm, setConfirm] = useState(false);
  // one key per body: a change to what is sent makes a new one (in the handlers below), a retry of the same tap keeps it
  const [key, setKey] = useState(() => Crypto.randomUUID());
  const renewKey = () => setKey(Crypto.randomUUID());

  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 400);
    return () => clearTimeout(t);
  }, [text]);

  const packaging = kind === 'all' ? null : kind === 'packing';
  const sheet = useInfiniteQuery({
    queryKey: ['stock-count-sheet', q, packaging],
    queryFn: ({ pageParam }) => getCountSheet({ q, packaging, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((a, p) => a + p.rows.length, 0);
      return last.rows.length >= SHEET_PAGE && loaded < last.total ? loaded : undefined;
    },
    placeholderData: keepPreviousData,
  });
  const rows = useMemo(() => sheet.data?.pages.flatMap((p) => p.rows) ?? [], [sheet.data]);
  const total = sheet.data?.pages[0]?.total ?? 0;

  // a fresh sheet carries each item's new version and on hand: what is shown and sent follows it (contract: reload, count again)
  const latest = useMemo(() => new Map(rows.map((r) => [r.stockItemId, r])), [rows]);
  const current = useMemo(() => new Map([...counts].map(([id, c]) => [id, { ...c, row: latest.get(id) ?? c.row }])), [counts, latest]);

  const setCount = (row: SheetRow, v: string) => {
    renewKey();
    setCounts((m) => {
      const next = new Map(m);
      if (v.trim()) next.set(row.stockItemId, { row, counted: v });
      else next.delete(row.stockItemId);
      return next;
    });
  };

  const entered = [...current.values()];
  const problems = entered.filter((c) => countProblem(c.counted));
  const differ = entered.filter((c) => !countProblem(c.counted) && countDifference(c.row, c.counted) !== 0);
  const ready = entered.length > 0 && entered.length <= COUNT_MAX && problems.length === 0;

  const save = useMutation({
    mutationFn: () => saveCount(current, note, key),
    onSuccess: (out) => {
      const r = sortOutcomes(out);
      const why = new Map(r.refused.map((x) => [x.stockItemId, x.error]));
      // what was saved leaves the list; what was refused stays, to be counted again against the fresh sheet
      setCounts((m) => new Map([...m].filter(([id]) => why.has(id))));
      setRefused(why);
      setConfirm(false);
      setNote('');
      renewKey();
      void qc.invalidateQueries({ queryKey: ['stock-count-sheet'] });
    },
  });
  const result = save.data ? sortOutcomes(save.data) : null;
  const nameOf = (id: number) => current.get(id)?.row.name ?? rows.find((r) => r.stockItemId === id)?.name ?? `Item ${id}`;

  const footer = (
    <View style={{ padding: 16, paddingBottom: 24, gap: 8, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface }}>
      <T v="sm" muted center>
        {entered.length
          ? `${count(entered.length)} counted · ${count(differ.length)} ${differ.length === 1 ? 'differs' : 'differ'}${problems.length ? ` · ${count(problems.length)} to fix` : ''}${entered.length > COUNT_MAX ? ` · at most ${COUNT_MAX} at once` : ''}`
          : 'Type what is on the shelf for the items you counted.'}
      </T>
      <Button title="Review and save" full disabled={!ready} onPress={() => setConfirm(true)} />
    </View>
  );

  return (
    <Screen white header={<AppBar title="Stock count" sub="What is on the shelf now" />} onRefresh={() => sheet.refetch()} footer={footer}>
      <Stack gap={12}>
        {result ? (
          <Card kind={result.refused.length ? 'amber' : 'mint'} label="What was saved">
            <T v="sm" b>
              {[
                result.posted.length ? `${count(result.posted.length)} adjusted` : null,
                result.same.length ? `${count(result.same.length)} the same as the system` : null,
                result.refused.length ? `${count(result.refused.length)} not saved` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </T>
            {result.posted.length ? <T v="xs" muted>Each difference is a count adjustment in Stock › Adjust, and the stock value follows.</T> : null}
            {result.refused.map((x) => (
              <T key={x.stockItemId} v="xs" color="#3D2A05">{`${nameOf(x.stockItemId)}: ${x.error}`}</T>
            ))}
            {result.refused.length ? <T v="xs" color="#3D2A05">They stay filled in below with the latest figures: look again, then save.</T> : null}
          </Card>
        ) : null}

        <Field label="Find an item" value={text} onChangeText={setText} placeholder="Part of the name, e.g. kalonji" autoCorrect={false} autoComplete="off" returnKeyType="search" />
        <Row wrap gap={8}>
          {KINDS.map((k) => (
            <Chip key={k.key} label={k.label} on={kind === k.key} onPress={() => setKind(k.key)} />
          ))}
        </Row>

        {sheet.isPending ? <Loading /> : null}
        {sheet.isError && !sheet.data ? <ErrorState error={sheet.error} onRetry={() => sheet.refetch()} /> : null}
        {sheet.data && !rows.length ? <Empty icon="search" title="No items" detail={q ? `Nothing matches “${q}”.` : 'No stock items here.'} /> : null}
        {rows.length ? (
          <>
            <T v="xs" muted>{`${count(total)} ${total === 1 ? 'item' : 'items'}, by name. On hand is what the system holds now.`}</T>
            <List>
              {rows.map((r, i) => (
                <CountRow key={r.stockItemId} r={r} first={i === 0} value={counts.get(r.stockItemId)?.counted ?? ''} refused={refused.get(r.stockItemId)} onChange={(v) => setCount(r, v)} />
              ))}
            </List>
            {sheet.hasNextPage ? <Button title={`Show more (${count(total - rows.length)} left)`} kind="secondary" full busy={sheet.isFetchingNextPage} onPress={() => sheet.fetchNextPage()} /> : null}
          </>
        ) : null}
        <FootNote>Only the items you fill in are saved. An item counted the same as the system is left as it is.</FootNote>
      </Stack>

      <Sheet visible={confirm} onClose={() => (save.isPending ? undefined : setConfirm(false))} label="Save the count">
        <Stack gap={4}>
          <T v="h2" style={{ fontSize: 20, lineHeight: 26 }}>{`Save ${count(entered.length)} ${entered.length === 1 ? 'count' : 'counts'}?`}</T>
          <T v="sm" muted>{differ.length ? `${count(differ.length)} ${differ.length === 1 ? 'is' : 'are'} posted as a count adjustment; the rest match the system.` : 'Everything matches the system: nothing is posted.'}</T>
        </Stack>
        {differ.slice(0, 6).map((c) => (
          <Row key={c.row.stockItemId} between>
            <T v="sm" style={{ flex: 1 }} numberOfLines={1}>{c.row.name}</T>
            <T v="sm" b num tone={countDifference(c.row, c.counted) < 0 ? 'bad' : 'ok'}>{`${signed(countDifference(c.row, c.counted))} ${c.row.unit}`}</T>
          </Row>
        ))}
        {differ.length > 6 ? <T v="xs" muted>{`and ${count(differ.length - 6)} more`}</T> : null}
        <Field
          label="Note (optional)"
          value={note}
          onChangeText={(v) => {
            renewKey();
            setNote(v);
          }} placeholder="e.g. Shelf count with Imran" maxLength={300} autoComplete="off" />
        <ErrorNote error={save.error} />
        <Row gap={8}>
          <Button title="Cancel" kind="secondary" flex={1} disabled={save.isPending} onPress={() => setConfirm(false)} />
          <Button title="Save with fingerprint" icon="fingerprint" flex={1} busy={save.isPending} onPress={() => save.mutate()} />
        </Row>
      </Sheet>
    </Screen>
  );
}

function CountRow({ r, first, value, refused, onChange }: { r: SheetRow; first: boolean; value: string; refused?: string; onChange: (v: string) => void }) {
  const problem = value ? countProblem(value) : null;
  const diff = value && !problem ? countDifference(r, value) : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: first ? 0 : 1, borderTopColor: colors.line }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="sm" b numberOfLines={2}>{r.name}</T>
        <T v="xs" muted>{`On hand ${qty(r.onHand)} ${r.unit}${r.packaging ? ' · packing' : ''}`}</T>
        {problem ? <T v="xs" tone="bad">{problem}</T> : null}
        {diff !== null ? <T v="xs" b tone={diff === 0 ? 'ok' : 'warn'}>{diff === 0 ? 'Matches' : `${signed(diff)} ${r.unit}`}</T> : null}
        {refused && value ? <T v="xs" tone="warn">Not saved last time: look again.</T> : null}
      </View>
      <TextInput
        accessibilityLabel={`Counted for ${r.name}, in ${r.unit}`}
        value={value}
        onChangeText={onChange}
        placeholder="Count"
        placeholderTextColor={colors.faint}
        keyboardType="decimal-pad"
        inputMode="decimal"
        autoComplete="off"
        maxLength={20}
        selectTextOnFocus
        style={{ width: 96, minHeight: 44, borderWidth: 1, borderColor: problem ? colors.bad : value ? colors.accent : colors.line2, borderRadius: 10, paddingHorizontal: 10, textAlign: 'right', fontFamily: fonts.medium, fontSize: 16, color: colors.fg }}
      />
    </View>
  );
}

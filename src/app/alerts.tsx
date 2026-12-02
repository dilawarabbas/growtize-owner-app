import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { getAlerts, getNotificationSettings, markAlertsRead, type AlertKind, type AlertSeverity, type AlertsPage, type OwnerAlert } from '@/api/settings';
import { alertHref } from '@/lib/push';
import { date, dateTime, time } from '@/lib/format';
import { AppBar, Button, Card, Chip, ChipRow, Empty, ErrorState, List, Loading, Pill, Screen, SectionLabel, Stack } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors, fonts } from '@/ui/theme';

type Filter = 'all' | AlertKind;
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'money', label: 'Money' },
  { key: 'operations', label: 'Operations' },
  { key: 'couriers', label: 'Couriers' },
  { key: 'market', label: 'Market' },
  { key: 'security', label: 'Security' },
];

const SEVERITY: Record<AlertSeverity, { bg: string; dot: string; word: string }> = {
  red: { bg: colors.badSoft, dot: colors.bad, word: 'Urgent' },
  amber: { bg: colors.warnSoft, dot: colors.turmeric, word: 'Worth a look' },
  green: { bg: colors.okSoft, dot: colors.ok, word: 'Good news' },
  info: { bg: colors.infoSoft, dot: colors.info, word: 'For your information' },
};

export default function Alerts() {
  const [filter, setFilter] = useState<Filter>('all');
  const kind = filter === 'all' ? null : filter;
  const qc = useQueryClient();

  const q = useInfiniteQuery({
    queryKey: ['alerts', kind],
    // paged by id (`before` = the last page's `next`), so alerts arriving meanwhile do not shift the pages
    queryFn: ({ pageParam }) => getAlerts(kind, pageParam),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => last.next ?? undefined,
  });
  const quiet = useQuery({ queryKey: ['notification-settings'], queryFn: getNotificationSettings });

  const items = useMemo(() => q.data?.pages.flatMap((p) => p.rows) ?? [], [q.data]);
  const unread = q.data?.pages[0]?.unread ?? 0;
  const groups = useMemo(() => groupByDay(items), [items]);

  const read = useMutation({
    mutationFn: markAlertsRead,
    onMutate: (what) => {
      // show it read at once, in every filter's list
      const now = new Date().toISOString();
      qc.setQueriesData<InfiniteData<AlertsPage>>({ queryKey: ['alerts'] }, (old) => {
        if (!old) return old;
        const hit = (a: OwnerAlert) => !a.readAt && ('ids' in what ? what.ids.includes(a.id) : a.id <= what.upTo);
        const marked = old.pages.reduce((n, p) => n + p.rows.filter(hit).length, 0);
        return {
          ...old,
          pages: old.pages.map((p, i) => ({
            ...p,
            unread: i === 0 ? Math.max(0, p.unread - marked) : p.unread,
            rows: p.rows.map((a) => (hit(a) ? { ...a, readAt: now } : a)),
          })),
        };
      });
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['alerts'] });
      void qc.invalidateQueries({ queryKey: ['today'] });
    },
  });

  const open = (a: OwnerAlert) => {
    if (!a.readAt) read.mutate({ ids: [a.id] });
    const href = alertHref(a.link);
    if (href) router.push(href);
  };

  // newest first: everything up to the first alert of "All" (a filtered list's first is only its kind's newest)
  const newest = kind === null ? items[0]?.id : undefined;
  const s = quiet.data;

  return (
    <Screen
      padded={false}
      onRefresh={() => q.refetch()}
      header={
        <AppBar
          title="Alerts"
          sub={unread ? `${unread} new · only what needs you` : 'Only what needs you'}
          actions={
            unread && items.some((a) => !a.readAt) ? (
              <Button title="Mark all read" kind="text" onPress={() => read.mutate(newest !== undefined ? { upTo: newest } : { ids: items.filter((a) => !a.readAt).map((a) => a.id) })} />
            ) : null
          }
        />
      }
    >
      <ChipRow>
        {FILTERS.map((f) => (
          <Chip key={f.key} label={f.label} on={filter === f.key} onPress={() => setFilter(f.key)} />
        ))}
      </ChipRow>

      <Stack style={{ paddingHorizontal: 16 }}>
        {q.isPending ? <Loading /> : null}
        {q.isError && !q.data ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
        {q.data && !items.length ? <Empty title="No alerts" detail={filter === 'all' ? 'Nothing needs you right now.' : 'Nothing of this kind needs you right now.'} icon="bell" /> : null}

        {groups.map((g) => (
          <Stack key={g.title} gap={8}>
            <SectionLabel>{g.title}</SectionLabel>
            <List>
              {g.items.map((a, i) => (
                <AlertRow key={a.id} a={a} first={i === 0} onPress={() => open(a)} />
              ))}
            </List>
          </Stack>
        ))}

        {q.hasNextPage ? <Button title="Show older alerts" kind="secondary" onPress={() => q.fetchNextPage()} busy={q.isFetchingNextPage} /> : null}

        {s ? (
          <Card kind="mint" tight onPress={() => router.push('/me/notifications')} label="Change quiet hours" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 }}>
            <Icon name="moon" size={20} color={colors.accentDark} />
            <T v="sm" color={colors.onAccentSoft} style={{ flex: 1 }}>
              {s.quietFrom && s.quietTo
                ? `Quiet hours ${s.quietFrom} to ${s.quietTo}: push and WhatsApp are held back, not sent later; alerts still show here. ${s.redBreaksThrough ? 'Red alerts still come through.' : 'Red alerts are held back too.'}`
                : 'Quiet hours are off. Alerts come through at any time.'}
            </T>
            <T v="sm" b color={colors.accent}>Change</T>
          </Card>
        ) : null}
      </Stack>
    </Screen>
  );
}

function AlertRow({ a, first, onPress }: { a: OwnerAlert; first: boolean; onPress: () => void }) {
  const sv = SEVERITY[a.severity];
  // it points at a screen the app does not have (people, roles): say where it is instead of a tap that does nothing
  const portalOnly = a.link !== null && alertHref(a.link) === null;
  const isNew = !a.readAt;
  const resolved = a.resolvedAt !== null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${isNew ? 'New. ' : ''}${resolved ? 'Resolved. ' : ''}${sv.word}. ${a.title}. ${a.text}. ${time(a.createdAt)}${resolved ? `. Resolved at ${time(a.resolvedAt)}` : ''}${portalOnly ? '. Open it in the portal on a computer' : ''}`}
      onPress={onPress}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12, paddingHorizontal: 16, minHeight: 56 },
        !first && { borderTopWidth: 1, borderTopColor: colors.sunk },
        pressed && { backgroundColor: colors.surface2 },
      ]}
    >
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: resolved ? colors.sunk : sv.bg, alignItems: 'center', justifyContent: 'center' }}>
        {resolved ? <Icon name="check" size={18} color={colors.muted} /> : <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: sv.dot }} />}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <T v="sm" b={isNew} color={isNew ? colors.fg : colors.fg2} style={[{ flex: 1 }, !isNew && { fontFamily: fonts.medium }]}>{a.title}</T>
          <T v="xs" muted num>{time(a.createdAt)}</T>
        </View>
        <T v="sm" muted>{a.text}</T>
        {portalOnly ? <T v="xs" color={colors.accent}>Open it in the portal on a computer</T> : null}
        {resolved ? (
          <View style={{ alignSelf: 'flex-start', marginTop: 2 }}>
            <Pill tone="ok">{`Resolved ${date(a.resolvedAt) === date(a.createdAt) ? time(a.resolvedAt) : dateTime(a.resolvedAt)}`}</Pill>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Today / Yesterday / dd-mm-yyyy, in Pakistan time, newest first. */
function groupByDay(items: OwnerAlert[]): { title: string; items: OwnerAlert[] }[] {
  const today = date(new Date());
  const yesterday = date(new Date(Date.now() - 86400_000));
  const out: { title: string; items: OwnerAlert[] }[] = [];
  for (const a of items) {
    const d = date(a.createdAt);
    const title = d === today ? 'Today' : d === yesterday ? 'Yesterday' : d;
    const last = out[out.length - 1];
    if (last && last.title === title) last.items.push(a);
    else out.push({ title, items: [a] });
  }
  return out;
}

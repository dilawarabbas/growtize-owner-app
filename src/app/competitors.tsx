import { View } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { checkNow, getMarket, getSites, type CompetitorSite } from '@/api/market';
import { useStore } from '@/lib/stores';
import { count, date, time } from '@/lib/format';
import { AppBar, Button, Card, Empty, ErrorState, List, ListRow, Loading, Pill, Row, Screen } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

/** A site is in error when its last run failed (its last good read is older than the last try). */
function inError(s: CompetitorSite): boolean {
  return s.active && !!s.lastError && (!s.lastOkAt || !s.lastRunAt || s.lastRunAt > s.lastOkAt);
}

function readAt(iso: string | null): string {
  if (!iso) return 'never read';
  return date(iso) === date(new Date()) ? `read ${time(iso)}` : `read ${date(iso)}`;
}

export default function CompetitorsScreen() {
  const [store] = useStore();
  const qc = useQueryClient();
  const sites = useQuery({ queryKey: ['market', 'sites'], queryFn: getSites });
  // the same summary Market reads: how many sizes wait for a match decision
  const summary = useQuery({ queryKey: ['market', store, 'summary'], queryFn: () => getMarket({ store }) });
  const check = useMutation({
    mutationFn: checkNow,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['market', 'sites'] }),
  });
  const review = summary.data?.counts.to_review ?? 0;

  return (
    <Screen header={<AppBar title="Competitor sites" sub="Read every morning at 06:00" />} refreshing={sites.isRefetching} onRefresh={() => sites.refetch()}>
      {sites.isPending ? <Loading /> : null}
      {sites.isError ? <ErrorState error={sites.error} onRetry={() => sites.refetch()} /> : null}
      {sites.data && !sites.data.sites.length ? <Empty title="No competitor sites yet" detail="Add them on the portal in Catalog › Competitor pricing." icon="tag" /> : null}
      {sites.data?.sites.length ? (
        <List>
          {sites.data.sites.map((s, i) => {
            const bad = inError(s);
            const state = !s.active ? 'Off' : bad ? 'Error' : 'OK';
            const sub = bad ? `${s.lastError} · last good read ${s.lastOkAt ? date(s.lastOkAt) : 'never'}` : `${count(s.products)} offers · ${readAt(s.lastOkAt)}`;
            return (
              <View key={s.id} style={bad ? { backgroundColor: colors.badSofter } : undefined} accessible accessibilityLabel={`${s.name}: ${state}. ${sub}`}>
                <ListRow
                  first={i === 0}
                  left={<View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: !s.active ? colors.faint : bad ? colors.bad : colors.ok }} />}
                  title={s.name}
                  sub={<T v="xs" tone={bad ? 'bad' : undefined} muted={!bad}>{sub}</T>}
                  right={<Pill tone={!s.active ? 'muted' : bad ? 'bad' : 'ok'}>{state}</Pill>}
                />
              </View>
            );
          })}
        </List>
      ) : null}

      {review ? (
        <Card tight onPress={() => router.navigate({ pathname: '/(tabs)/market', params: { flag: 'to_review' } })} label={`${review} sizes have suggested matches waiting for a yes or no. Review them.`} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48 }}>
          <T v="sm" style={{ flex: 1 }}>
            <T v="sm" b>{review === 1 ? '1 size has suggested matches' : `${count(review)} sizes have suggested matches`}</T>
            {' waiting for a yes or no.'}
          </T>
          <T v="sm" b color={colors.accent}>Review</T>
        </Card>
      ) : null}

      {sites.data && !sites.data.readsOn ? <T v="sm" tone="warn">Daily reading is switched off on the Growtize server, so a check waits until it is switched on.</T> : null}
      {check.isSuccess ? (
        <Card kind="mint">
          <T v="sm" color={colors.fg2}>Asked. Every site is read on the worker’s next turn, in a few minutes.</T>
        </Card>
      ) : null}
      {check.isError ? <ErrorState error={check.error} /> : null}
      <Row>
        <View style={{ flex: 1 }}>
          <Button title="Read every site now" kind="secondary" full busy={check.isPending} disabled={check.isSuccess} onPress={() => check.mutate()} />
        </View>
      </Row>
      <T v="xs" muted center>Runs on the worker’s next turn, in a few minutes. Owner only.</T>
    </Screen>
  );
}

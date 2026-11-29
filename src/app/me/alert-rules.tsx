import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getAlertRules, putAlertRules, type AlertRule, type AlertRules, type RuleGroup } from '@/api/settings';
import { AppBar, Banner, Button, ErrorState, List, ListRow, Loading, Screen, SectionLabel, Sheet, Stack } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors, fonts, radius, TOUCH } from '@/ui/theme';

const GROUPS: { key: RuleGroup; title: string }[] = [
  { key: 'money', title: 'Money' },
  { key: 'operations', title: 'Operations' },
  { key: 'couriers', title: 'Couriers' },
  { key: 'market', title: 'Market' },
  { key: 'security', title: 'Security' },
];

const KEY = ['alert-rules'];

export default function AlertRulesScreen() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: getAlertRules });
  const [picking, setPicking] = useState<AlertRule | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: ({ next, version }: { next: AlertRule[]; version: number }) =>
      putAlertRules(next.map((r) => ({ key: r.key, on: r.on, limit: r.limit })), version),
    onMutate: ({ next }) => {
      setProblem(null);
      const before = qc.getQueryData<AlertRules>(KEY);
      if (before) qc.setQueryData<AlertRules>(KEY, { ...before, rules: next });
      return { before };
    },
    onSuccess: (saved) => qc.setQueryData(KEY, saved),
    onError: (e, _v, ctx) => {
      if (ctx?.before) qc.setQueryData(KEY, ctx.before);
      const err = e as { status?: number; code?: string; message?: string };
      setProblem(
        err.status === 409
          ? 'These rules were changed somewhere else. The latest ones are shown; make your change again.'
          : err.code === 'NETWORK'
            ? 'No connection. Your change was not saved.'
            : (err.message ?? 'Your change was not saved.'),
      );
      if (err.status === 409) void qc.invalidateQueries({ queryKey: KEY });
    },
  });

  const change = (key: string, patch: Partial<Pick<AlertRule, 'on' | 'limit' | 'limitText'>>) => {
    const d = q.data;
    if (!d || save.isPending) return;
    save.mutate({ next: d.rules.map((r) => (r.key === key ? { ...r, ...patch } : r)), version: d.version });
  };

  return (
    <Screen header={<AppBar title="Alert rules" sub="Tell me when…" />} padded={false} refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {problem ? <Banner icon="alert">{problem}</Banner> : null}
      <Stack style={{ padding: 16 }}>
        {q.isPending ? <Loading /> : null}
        {q.isError && !q.data ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
        {q.data
          ? GROUPS.map((g) => {
              const rules = q.data.rules.filter((r) => r.group === g.key);
              if (!rules.length) return null;
              return (
                <Stack key={g.key} gap={8}>
                  <SectionLabel>{g.title}</SectionLabel>
                  <List>
                    {rules.map((r, i) => (
                      <ListRow
                        key={r.key}
                        first={i === 0}
                        title={
                          <View style={{ gap: 4 }}>
                            <T v="sm" b>{r.label}</T>
                            <LimitChip rule={r} onPress={() => setPicking(r)} />
                          </View>
                        }
                        right={
                          <Switch
                            accessibilityLabel={`${r.label}, ${r.limitText}`}
                            accessibilityHint={r.locked ? 'Always on' : undefined}
                            value={r.on}
                            disabled={r.locked || save.isPending}
                            onValueChange={(on) => change(r.key, { on })}
                            trackColor={{ false: colors.line, true: colors.accent }}
                            thumbColor={colors.surface}
                          />
                        }
                      />
                    ))}
                  </List>
                </Stack>
              );
            })
          : null}
      </Stack>

      <Sheet visible={!!picking} onClose={() => setPicking(null)} label={picking ? `Limit for: ${picking.label}` : 'Limit'}>
        {picking ? (
          <>
            <T v="h2">{picking.label}</T>
            <View accessibilityRole="radiogroup" style={{ gap: 4 }}>
              {picking.choices.map((c) => {
                const on = c.value === picking.limit;
                return (
                  <Pressable
                    key={c.value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={c.text}
                    onPress={() => {
                      change(picking.key, { limit: c.value, limitText: c.text });
                      setPicking(null);
                    }}
                    style={({ pressed }) => [{ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8, borderRadius: radius.md }, pressed && { backgroundColor: colors.surface2 }]}
                  >
                    <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? colors.accent : colors.line2, alignItems: 'center', justifyContent: 'center' }}>
                      {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} /> : null}
                    </View>
                    <T v="body">{c.text}</T>
                  </Pressable>
                );
              })}
            </View>
            <Button title="Cancel" kind="text" onPress={() => setPicking(null)} />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}

/** The rule's limit; a chip that opens the choices when it can be changed, plain text when it cannot. */
function LimitChip({ rule, onPress }: { rule: AlertRule; onPress: () => void }) {
  const box = { alignSelf: 'flex-start' as const, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4, height: 28, paddingHorizontal: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.line2 };
  if (!rule.choices.length || rule.locked) {
    return <View style={box}><T v="xs" style={{ fontFamily: fonts.medium }}>{rule.limitText}</T></View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Limit: ${rule.limitText}. Change`}
      onPress={onPress}
      hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }}
      style={({ pressed }) => [box, pressed && { backgroundColor: colors.surface2 }]}
    >
      <T v="xs" style={{ fontFamily: fonts.medium }}>{rule.limitText}</T>
      <Icon name="chevronDown" size={14} />
    </Pressable>
  );
}

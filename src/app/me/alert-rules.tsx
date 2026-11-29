import { useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/client';
import { getAlertRules, putAlertRules, type AlertKind, type AlertRule, type AlertRuleChange, type AlertRules, type AlertUnit } from '@/api/settings';
import { AppBar, Banner, Button, ErrorState, List, ListRow, Loading, Row, Screen, SectionLabel, Sheet, Stack } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors, fonts, radius, TOUCH } from '@/ui/theme';

const GROUPS: { key: AlertKind; title: string }[] = [
  { key: 'money', title: 'Money' },
  { key: 'operations', title: 'Operations' },
  { key: 'couriers', title: 'Couriers' },
  { key: 'market', title: 'Market' },
  { key: 'security', title: 'Security' },
];

const KEY = ['alert-rules'];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "5 days", "4 hours", "60%", "10", "20 sizes" */
function limitWords(n: number, unit: AlertUnit | null): string {
  switch (unit) {
    case 'days':
      return n === 1 ? '1 day' : `${n} days`;
    case 'hours':
      return n === 1 ? '1 hour' : `${n} hours`;
    case 'percent':
      return `${n}%`;
    case 'sizes':
      return n === 1 ? '1 size' : `${n} sizes`;
    default:
      return String(n);
  }
}

/** The rule's setting in words: its limit, and its time or open hours where it has them; null when nothing to set. */
function settingText(r: Pick<AlertRule, 'limit' | 'unit' | 'time' | 'from' | 'to'>): string | null {
  const parts = [
    r.limit !== null ? limitWords(r.limit, r.unit) : null,
    r.time ? `from ${r.time}` : null,
    r.from && r.to ? `open ${r.from}–${r.to}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

/** "8" → "08:00", "2330" → "23:30", "7:5" → null. */
function normaliseTime(s: string): string | null {
  const t = s.trim();
  if (HHMM.test(t)) return t;
  const digits = t.replace(/\D/g, '');
  if (!digits) return null;
  const v = digits.length <= 2 ? `${digits.padStart(2, '0')}:00` : `${digits.slice(0, -2).padStart(2, '0')}:${digits.slice(-2)}`;
  return HHMM.test(v) ? v : null;
}

function problemText(e: unknown): string {
  const err = e instanceof ApiError ? e : null;
  if (err?.code === 'VERSION_CONFLICT') return 'These rules were changed somewhere else. The latest ones are shown; make your change again.';
  if (err?.code === 'NETWORK') return 'No connection. Your change was not saved.';
  if (err?.code === 'ACTION_NOT_ALLOWED') return err.message; // e.g. "New device sign-in" is always on
  return err?.message ?? 'Your change was not saved.';
}

export default function AlertRulesScreen() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: getAlertRules });
  const [editing, setEditing] = useState<AlertRule | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  // PUT sends only the rule that changes (change 26)
  const save = useMutation({
    mutationFn: ({ change, version }: { change: AlertRuleChange; version: number }) => putAlertRules([change], version),
    onMutate: ({ change }) => {
      setProblem(null);
      const before = qc.getQueryData<AlertRules>(KEY);
      if (before) qc.setQueryData<AlertRules>(KEY, { ...before, rules: before.rules.map((r) => (r.key === change.key ? { ...r, ...stripUndefined(change) } : r)) });
      return { before };
    },
    onSuccess: (saved) => qc.setQueryData(KEY, saved),
    onError: (e, _v, ctx) => {
      if (ctx?.before) qc.setQueryData(KEY, ctx.before);
      setProblem(problemText(e));
      if (e instanceof ApiError && e.status === 409) void qc.invalidateQueries({ queryKey: KEY });
    },
  });

  const send = (change: AlertRuleChange) => {
    const d = q.data;
    if (!d || save.isPending) return;
    save.mutate({ change, version: d.version });
  };

  return (
    <Screen header={<AppBar title="Alert rules" sub="Tell me when…" />} padded={false} refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {problem ? <Banner icon="alert">{problem}</Banner> : null}
      <Stack style={{ padding: 16 }}>
        {q.isPending ? <Loading /> : null}
        {q.isError && !q.data ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
        {q.data
          ? GROUPS.map((g) => {
              const rules = q.data.rules.filter((r) => r.kind === g.key);
              if (!rules.length) return null;
              return (
                <Stack key={g.key} gap={8}>
                  <SectionLabel>{g.title}</SectionLabel>
                  <List>
                    {rules.map((r, i) => {
                      const setting = settingText(r);
                      return (
                        <ListRow
                          key={r.key}
                          first={i === 0}
                          title={
                            <View style={{ gap: 4 }}>
                              <T v="sm" b>{r.label}</T>
                              <T v="xs" muted>{r.help}</T>
                              {r.alwaysOn ? (
                                <SettingChip text="Always on" icon="shield" />
                              ) : setting ? (
                                <SettingChip text={setting} onPress={() => setEditing(r)} label={`${r.label}: ${setting}. Change`} />
                              ) : null}
                            </View>
                          }
                          right={
                            <Switch
                              accessibilityLabel={r.alwaysOn ? `${r.label}, always on` : `${r.label}${setting ? `, ${setting}` : ''}`}
                              accessibilityHint={r.alwaysOn ? 'Always on: it cannot be switched off' : undefined}
                              value={r.alwaysOn || r.on}
                              disabled={r.alwaysOn || save.isPending}
                              onValueChange={(on) => send({ key: r.key, on })}
                              trackColor={{ false: colors.line, true: colors.accent }}
                              thumbColor={colors.surface}
                            />
                          }
                        />
                      );
                    })}
                  </List>
                </Stack>
              );
            })
          : null}
      </Stack>

      {editing ? (
        <EditSheet
          rule={editing}
          busy={save.isPending}
          onClose={() => setEditing(null)}
          onSave={(change) => {
            send(change);
            setEditing(null);
          }}
        />
      ) : null}
    </Screen>
  );
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** The rule's setting: a chip that opens the editor when it can be changed, plain when it cannot. */
function SettingChip({ text, onPress, label, icon }: { text: string; onPress?: () => void; label?: string; icon?: 'shield' }) {
  const box = { alignSelf: 'flex-start' as const, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4, height: 28, paddingHorizontal: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.line2 };
  if (!onPress) {
    return (
      <View style={box}>
        {icon ? <Icon name={icon} size={14} color={colors.muted} /> : null}
        <T v="xs" style={{ fontFamily: fonts.medium }}>{text}</T>
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }} style={({ pressed }) => [box, pressed && { backgroundColor: colors.surface2 }]}>
      <T v="xs" style={{ fontFamily: fonts.medium }}>{text}</T>
      <Icon name="chevronDown" size={14} />
    </Pressable>
  );
}

/** Change one rule's limit (within Growtize's min and max), and its time or open hours where it has them. */
function EditSheet({ rule, busy, onClose, onSave }: { rule: AlertRule; busy: boolean; onClose: () => void; onSave: (c: AlertRuleChange) => void }) {
  const min = rule.min ?? 0;
  const max = rule.max ?? 0;
  const step = rule.unit === 'percent' ? 5 : 1;
  const [limit, setLimit] = useState<number | null>(rule.limit);
  const [limitText, setLimitText] = useState(rule.limit === null ? '' : String(rule.limit));
  const [time, setTime] = useState(rule.time ?? '');
  const [from, setFrom] = useState(rule.from ?? '');
  const [to, setTo] = useState(rule.to ?? '');
  const [error, setError] = useState<string | null>(null);

  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  const setBoth = (n: number) => {
    const v = clamp(n);
    setLimit(v);
    setLimitText(String(v));
  };

  const submit = () => {
    const change: AlertRuleChange = { key: rule.key, on: rule.on };
    if (rule.limit !== null) {
      const n = Number(limitText.replace(/\D/g, ''));
      if (!limitText.trim() || !Number.isInteger(n) || n < min || n > max) return setError(`Give a whole number from ${min} to ${max}.`);
      if (n !== rule.limit) change.limit = n;
    }
    if (rule.time !== undefined) {
      const t = normaliseTime(time);
      if (!t) return setError('Type the time as 24-hour hh:mm, like 18:00.');
      if (t !== rule.time) change.time = t;
    }
    if (rule.from !== undefined && rule.to !== undefined) {
      const f = normaliseTime(from);
      const t = normaliseTime(to);
      if (!f || !t) return setError('Type the open hours as 24-hour hh:mm, like 10:00 and 23:00.');
      if (f === t) return setError('The open hours start and end at the same time: give two different times.');
      if (f !== rule.from) change.from = f;
      if (t !== rule.to) change.to = t;
    }
    if (Object.keys(change).length === 2) return onClose(); // nothing changed
    onSave(change);
  };

  return (
    <Sheet visible onClose={busy ? () => undefined : onClose} label={`Change: ${rule.label}`}>
      <Stack gap={4}>
        <T v="h2">{rule.label}</T>
        <T v="sm" muted>{rule.help}</T>
      </Stack>
      {rule.limit !== null ? (
        <Stack gap={6}>
          <T v="sm" b nativeID="limit-label">{`Limit (${limitWords(min, rule.unit)} to ${limitWords(max, rule.unit)})`}</T>
          <Row gap={8}>
            <StepButton icon="minus" label="Less" disabled={limit === null || limit <= min} onPress={() => setBoth((limit ?? min) - step)} />
            <TextInput
              accessibilityLabel={`${rule.label} limit, ${min} to ${max}`}
              accessibilityLabelledBy="limit-label"
              value={limitText}
              onChangeText={(t) => {
                const d = t.replace(/\D/g, '').slice(0, 4);
                setLimitText(d);
                setLimit(d ? Number(d) : null);
                setError(null);
              }}
              onBlur={() => (limitText ? setBoth(Number(limitText)) : undefined)}
              keyboardType="number-pad"
              inputMode="numeric"
              maxLength={4}
              style={{ flex: 1, height: TOUCH, textAlign: 'center', borderWidth: 1, borderColor: colors.line2, borderRadius: radius.md, fontFamily: fonts.semibold, fontSize: 18, color: colors.fg, fontVariant: ['tabular-nums'] }}
            />
            <StepButton icon="plus" label="More" disabled={limit === null || limit >= max} onPress={() => setBoth((limit ?? min) + step)} />
          </Row>
          {limit !== null && limit >= min && limit <= max ? <T v="xs" muted center>{limitWords(limit, rule.unit)}</T> : null}
        </Stack>
      ) : null}
      {rule.time !== undefined ? <TimeInput label="From (each day)" value={time} onChange={setTime} /> : null}
      {rule.from !== undefined && rule.to !== undefined ? (
        <Row gap={12}>
          <View style={{ flex: 1 }}><TimeInput label="Open from" value={from} onChange={setFrom} /></View>
          <View style={{ flex: 1 }}><TimeInput label="Open to" value={to} onChange={setTo} /></View>
        </Row>
      ) : null}
      {error ? <T v="sm" tone="bad" accessibilityRole="alert">{error}</T> : null}
      <Row gap={8}>
        <Button title="Cancel" kind="secondary" flex={1} disabled={busy} onPress={onClose} />
        <Button title="Save" flex={1} busy={busy} onPress={submit} />
      </Row>
    </Sheet>
  );
}

function StepButton({ icon, label, disabled, onPress }: { icon: 'minus' | 'plus'; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [{ width: TOUCH, height: TOUCH, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line2, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }, pressed && { backgroundColor: colors.surface2 }]}
    >
      <T v="h2" style={{ lineHeight: 26 }}>{icon === 'minus' ? '−' : '+'}</T>
    </Pressable>
  );
}

function TimeInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <T v="sm" b>{label}</T>
      <TextInput
        accessibilityLabel={`${label}, 24-hour time`}
        value={value}
        onChangeText={onChange}
        keyboardType="numbers-and-punctuation"
        maxLength={5}
        placeholder="hh:mm"
        placeholderTextColor={colors.faint}
        style={{ height: TOUCH, borderWidth: 1, borderColor: colors.line2, borderRadius: radius.md, paddingHorizontal: 14, fontFamily: fonts.regular, fontSize: 16, color: colors.fg, fontVariant: ['tabular-nums'] }}
      />
    </View>
  );
}

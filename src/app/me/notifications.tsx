import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getNotificationSettings, putNotificationSettings, type NotificationSettings } from '@/api/settings';
import { AppBar, Banner, Button, ErrorState, List, ListRow, Loading, Screen, SectionLabel, Sheet, Stack, SwitchRow } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors, fonts, radius, TOUCH } from '@/ui/theme';

const KEY = ['notification-settings'];
const BRIEF_TIMES = ['06:00', '07:00', '08:00', '09:00', '10:00'];
const DEFAULT_QUIET = { quietFrom: '23:00', quietTo: '08:00' };
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "8" → "08:00", "2330" → "23:30", "7:5" → null. */
function normaliseTime(s: string): string | null {
  const t = s.trim();
  if (HHMM.test(t)) return t;
  const digits = t.replace(/\D/g, '');
  const v = digits.length <= 2 ? `${digits.padStart(2, '0')}:00` : `${digits.slice(0, -2).padStart(2, '0')}:${digits.slice(-2)}`;
  return HHMM.test(v) ? v : null;
}

export default function NotificationsScreen() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: getNotificationSettings });
  const [problem, setProblem] = useState<string | null>(null);
  const [pickBrief, setPickBrief] = useState(false);

  const save = useMutation({
    mutationFn: putNotificationSettings,
    onMutate: (next) => {
      setProblem(null);
      const before = qc.getQueryData<NotificationSettings>(KEY);
      qc.setQueryData(KEY, next);
      return { before };
    },
    onSuccess: (saved) => qc.setQueryData(KEY, saved),
    onError: (e, _v, ctx) => {
      if (ctx?.before) qc.setQueryData(KEY, ctx.before);
      const err = e as { status?: number; code?: string; message?: string };
      setProblem(
        err.status === 409
          ? 'These settings were changed somewhere else. The latest ones are shown; make your change again.'
          : err.code === 'NETWORK'
            ? 'No connection. Your change was not saved.'
            : (err.message ?? 'Your change was not saved.'),
      );
      if (err.status === 409) void qc.invalidateQueries({ queryKey: KEY });
    },
  });

  const s = q.data;
  const set = (patch: Partial<NotificationSettings>) => {
    if (s && !save.isPending) save.mutate({ ...s, ...patch });
  };
  const quietOn = !!(s?.quietFrom && s.quietTo);

  return (
    <Screen header={<AppBar title="Notifications" sub="How and when alerts reach you" />} padded={false} refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {problem ? <Banner icon="alert">{problem}</Banner> : null}
      <Stack style={{ padding: 16 }}>
        {q.isPending ? <Loading /> : null}
        {q.isError && !s ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
        {s ? (
          <>
            <SectionLabel>Channels</SectionLabel>
            <List>
              <SwitchRow first title="Push on this phone" sub="Every alert you switch on" value={s.push} onChange={(push) => set({ push })} disabled={save.isPending} />
              <SwitchRow title="WhatsApp to your number" sub="Red alerts only, through Msgify" value={s.whatsapp} onChange={(whatsapp) => set({ whatsapp })} disabled={save.isPending} />
              <SwitchRow title="E-mail" sub="Daily brief and weekly review" value={s.email} onChange={(email) => set({ email })} disabled={save.isPending} />
            </List>

            <SectionLabel>Quiet hours</SectionLabel>
            <List>
              <SwitchRow
                first
                title="Quiet hours"
                sub="No sound or vibration"
                value={quietOn}
                onChange={(on) => set(on ? DEFAULT_QUIET : { quietFrom: null, quietTo: null })}
                disabled={save.isPending}
              />
              {quietOn ? (
                <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: colors.sunk }}>
                  <TimeField label="From" value={s.quietFrom ?? ''} onSave={(quietFrom) => set({ quietFrom })} onBad={() => setProblem('Type the time as 24-hour hh:mm, like 23:00.')} />
                  <TimeField label="To" value={s.quietTo ?? ''} onSave={(quietTo) => set({ quietTo })} onBad={() => setProblem('Type the time as 24-hour hh:mm, like 08:00.')} />
                </View>
              ) : null}
              <SwitchRow title="Red alerts break through" sub="Website down, cash short, security" value={s.redBreaksThrough} onChange={(redBreaksThrough) => set({ redBreaksThrough })} disabled={save.isPending || !quietOn} />
            </List>

            <SectionLabel>Daily brief and lock screen</SectionLabel>
            <List>
              <ListRow
                first
                title="Daily brief at"
                sub="Yesterday's numbers and what needs you"
                right={
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Daily brief at ${s.briefAt}. Change`}
                    onPress={() => setPickBrief(true)}
                    hitSlop={{ top: 8, bottom: 8 }}
                    style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.line2 }, pressed && { backgroundColor: colors.surface2 }]}
                  >
                    <T v="sm" num style={{ fontFamily: fonts.medium }}>{s.briefAt}</T>
                    <Icon name="chevronDown" size={14} />
                  </Pressable>
                }
              />
              <SwitchRow title="Hide amounts on the lock screen" sub="Customer names are never shown" value={s.hideAmountsOnLockScreen} onChange={(hideAmountsOnLockScreen) => set({ hideAmountsOnLockScreen })} disabled={save.isPending} />
            </List>
          </>
        ) : null}
      </Stack>

      <Sheet visible={pickBrief} onClose={() => setPickBrief(false)} label="Daily brief time">
        <T v="h2">Daily brief at</T>
        <View accessibilityRole="radiogroup" style={{ gap: 4 }}>
          {BRIEF_TIMES.map((t) => {
            const on = s?.briefAt === t;
            return (
              <Pressable
                key={t}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={t}
                onPress={() => {
                  set({ briefAt: t });
                  setPickBrief(false);
                }}
                style={({ pressed }) => [{ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8, borderRadius: radius.md }, pressed && { backgroundColor: colors.surface2 }]}
              >
                <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? colors.accent : colors.line2, alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} /> : null}
                </View>
                <T v="body" num>{t}</T>
              </Pressable>
            );
          })}
        </View>
        <Button title="Cancel" kind="text" onPress={() => setPickBrief(false)} />
      </Sheet>
    </Screen>
  );
}

/** A 24-hour time typed as hh:mm; saved when the field loses focus. */
function TimeField({ label, value, onSave, onBad }: { label: string; value: string; onSave: (v: string) => void; onBad: () => void }) {
  const [text, setText] = useState(value);
  // a new saved value replaces the text (adjusted during render, not in an effect)
  const [seenValue, setSeenValue] = useState(value);
  if (value !== seenValue) {
    setSeenValue(value);
    setText(value);
  }
  const commit = () => {
    const v = normaliseTime(text);
    if (!v) {
      setText(value);
      onBad();
    } else if (v !== value) onSave(v);
    else setText(v);
  };
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <T v="sm" b>{label}</T>
      <TextInput
        accessibilityLabel={`Quiet hours ${label.toLowerCase()}, 24-hour time`}
        value={text}
        onChangeText={setText}
        onBlur={commit}
        onSubmitEditing={commit}
        keyboardType="numbers-and-punctuation"
        maxLength={5}
        placeholder="hh:mm"
        placeholderTextColor={colors.faint}
        style={{ height: TOUCH, borderWidth: 1, borderColor: colors.line2, borderRadius: radius.md, paddingHorizontal: 14, fontFamily: fonts.regular, fontSize: 16, color: colors.fg, fontVariant: ['tabular-nums'] }}
      />
    </View>
  );
}

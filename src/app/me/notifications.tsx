import { useEffect, useState } from 'react';
import { AppState, Linking, Pressable, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/client';
import { getNotificationSettings, parseMobile, putNotificationSettings, showMobile, type NotificationChoices, type NotificationSettings, type PushServer } from '@/api/settings';
import { AppBar, Banner, Button, Card, ErrorState, List, ListRow, Loading, Screen, SectionLabel, Sheet, Stack, SwitchRow } from '@/ui/components';
import { ensurePushRegistered, phonePushState, registerForPush } from '@/lib/push';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors, fonts, radius, TOUCH } from '@/ui/theme';

const KEY = ['notification-settings'];
/** null: no brief push */
const BRIEF_TIMES: (string | null)[] = ['06:00', '07:00', '08:00', '09:00', '10:00', null];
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

/** Whether Growtize's server sends push at all, in plain words (never its credentials). */
const PUSH_SERVER: Record<PushServer, string | null> = {
  on: null,
  off: 'Growtize can’t send push yet: it is not switched on on the server. Alerts still show in the app.',
  unreadable: 'Growtize can’t send push: its push set-up on the server can’t be read. Alerts still show in the app.',
};

export default function NotificationsScreen() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: getNotificationSettings });
  const [problem, setProblem] = useState<string | null>(null);
  const [pickBrief, setPickBrief] = useState(false);

  const save = useMutation({
    mutationFn: (next: NotificationSettings) => putNotificationSettings(next),
    onMutate: (next) => {
      setProblem(null);
      const before = qc.getQueryData<NotificationSettings>(KEY);
      qc.setQueryData(KEY, next);
      return { before };
    },
    onSuccess: (saved) => qc.setQueryData(KEY, saved),
    onError: (e, _v, ctx) => {
      if (ctx?.before) qc.setQueryData(KEY, ctx.before);
      const err = e instanceof ApiError ? e : null;
      setProblem(
        err?.code === 'VERSION_CONFLICT'
          ? 'These settings were changed somewhere else. The latest ones are shown; make your change again.'
          : err?.code === 'NETWORK'
            ? 'No connection. Your change was not saved.'
            : (err?.message ?? 'Your change was not saved.'),
      );
      if (err?.code === 'VERSION_CONFLICT') void qc.invalidateQueries({ queryKey: KEY });
    },
  });

  const s = q.data;
  const set = (patch: Partial<Omit<NotificationChoices, 'version'>>) => {
    if (s && !save.isPending) save.mutate({ ...s, ...patch });
  };
  const quietOn = !!(s?.quietFrom && s.quietTo);
  const pushProblem = s ? PUSH_SERVER[s.pushServer] : null;
  const emailTo = s?.emailTo ?? [];

  return (
    <Screen header={<AppBar title="Notifications" sub="How and when alerts reach you" />} padded={false} onRefresh={() => q.refetch()}>
      {problem ? <Banner icon="alert">{problem}</Banner> : null}
      <Stack style={{ padding: 16 }}>
        {q.isPending ? <Loading /> : null}
        {q.isError && !s ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
        {s ? (
          <>
            <SectionLabel>Channels</SectionLabel>
            <PhonePush />
            {pushProblem ? (
              <Card kind="amber" tight>
                <T v="sm" color="#3D2A05">{pushProblem}</T>
              </Card>
            ) : null}
            <List>
              <SwitchRow first title="Push on your phones" sub={pushProblem ? 'Saved for when Growtize can send push' : 'Every alert you switch on'} value={s.push} onChange={(push) => set({ push })} disabled={save.isPending} />
              <SwitchRow
                title="WhatsApp to your number"
                sub={`Not sent at the moment: Growtize has WhatsApp alerts off. ${s.whatsappNumber ? `Red alerts only, to ${showMobile(s.whatsappNumber)}, once it is back.` : 'Red alerts only. Add your number below first.'}`}
                value={s.whatsapp}
                onChange={(whatsapp) => set({ whatsapp })}
                disabled={save.isPending || (!s.whatsappNumber && !s.whatsapp)}
              />
              <MobileField
                value={s.whatsappNumber}
                disabled={save.isPending}
                onSave={(whatsappNumber) => set(whatsappNumber ? { whatsappNumber } : { whatsappNumber: null, whatsapp: false })}
                onBad={() => setProblem('Type your own mobile number as 03xx-xxxxxxx.')}
              />
              <SwitchRow
                title="E-mail"
                sub={emailTo.length ? `Every alert but the brief, to ${emailTo.join(', ')}` : 'Every alert but the brief. No address set: add one in the portal (Settings › Automations).'}
                value={s.email}
                onChange={(email) => set({ email })}
                disabled={save.isPending}
              />
            </List>

            <SectionLabel>Quiet hours</SectionLabel>
            <List>
              <SwitchRow
                first
                title="Quiet hours"
                sub="Push and WhatsApp are held back, not sent later. Alerts still show in the app; e-mail goes at any hour."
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
              <SwitchRow title="Red alerts break through" sub="Website down, cash short, security: pushed and sent by WhatsApp in quiet hours too" value={s.redBreaksThrough} onChange={(redBreaksThrough) => set({ redBreaksThrough })} disabled={save.isPending || !quietOn} />
            </List>

            <SectionLabel>Daily brief and lock screen</SectionLabel>
            <List>
              <ListRow
                first
                title="Daily brief at"
                sub="A push with yesterday's numbers and what needs you"
                right={
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={s.briefAt ? `Daily brief at ${s.briefAt}. Change` : 'Daily brief off. Change'}
                    onPress={() => setPickBrief(true)}
                    hitSlop={{ top: 8, bottom: 8 }}
                    style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.line2 }, pressed && { backgroundColor: colors.surface2 }]}
                  >
                    <T v="sm" num style={{ fontFamily: fonts.medium }}>{s.briefAt ?? 'Off'}</T>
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
                key={t ?? 'off'}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={t ?? 'Off'}
                onPress={() => {
                  set({ briefAt: t });
                  setPickBrief(false);
                }}
                style={({ pressed }) => [{ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8, borderRadius: radius.md }, pressed && { backgroundColor: colors.surface2 }]}
              >
                <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? colors.accent : colors.line2, alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} /> : null}
                </View>
                <T v="body" num>{t ?? 'Off: no brief push'}</T>
              </Pressable>
            );
          })}
        </View>
        <Button title="Cancel" kind="text" onPress={() => setPickBrief(false)} />
      </Sheet>
    </Screen>
  );
}

/** The owner's own WhatsApp number, typed and shown as 03xx-xxxxxxx, sent as Growtize keeps it (3xxxxxxxxx). */
function MobileField({ value, disabled, onSave, onBad }: { value: string | null; disabled: boolean; onSave: (national: string | null) => void; onBad: () => void }) {
  const shown = showMobile(value);
  const [text, setText] = useState(shown);
  const [seen, setSeen] = useState(shown);
  if (shown !== seen) {
    setSeen(shown);
    setText(shown);
  }
  const commit = () => {
    const n = parseMobile(text);
    if (n === undefined) {
      setText(shown);
      onBad();
    } else if (n !== value) onSave(n);
    else setText(shown);
  };
  return (
    <View style={{ gap: 6, paddingVertical: 12, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: colors.sunk }}>
      <T v="sm" b nativeID="whatsapp-number-label">Your WhatsApp number</T>
      <TextInput
        accessibilityLabel="Your WhatsApp number, 03xx-xxxxxxx"
        accessibilityLabelledBy="whatsapp-number-label"
        value={text}
        onChangeText={(t) => setText(t.replace(/[^\d+ -]/g, '').slice(0, 16))}
        onBlur={commit}
        onSubmitEditing={commit}
        editable={!disabled}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        maxLength={16}
        placeholder="03xx-xxxxxxx"
        placeholderTextColor={colors.faint}
        style={{ height: TOUCH, borderWidth: 1, borderColor: colors.line2, borderRadius: radius.md, paddingHorizontal: 14, fontFamily: fonts.regular, fontSize: 16, color: colors.fg, fontVariant: ['tabular-nums'] }}
      />
      <T v="xs" muted>Your own number only. Red alerts never carry customer names or phones.</T>
    </View>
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

/**
 * This phone's own switch: after "Not now" at set-up (or notifications refused), the way to turn push on later. Shown
 * only while the phone does not allow notifications; coming back from Android settings checks again and registers.
 */
function PhonePush() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['phone-push'], queryFn: phonePushState });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      void ensurePushRegistered();
      void qc.invalidateQueries({ queryKey: ['phone-push'] });
    });
    return () => sub.remove();
  }, [qc]);

  if (!q.data || q.data === 'on') return null;
  const blocked = q.data === 'blocked';

  const turnOn = async () => {
    setError(null);
    if (blocked) {
      void Linking.openSettings();
      return;
    }
    setBusy(true);
    try {
      await registerForPush();
    } catch (e) {
      setError((e as { code?: string }).code === 'NETWORK' ? 'No connection, so Growtize could not be told about this phone. Try again.' : 'Notifications could not be set up on this phone. Try again.');
    } finally {
      setBusy(false);
      void qc.invalidateQueries({ queryKey: ['phone-push'] });
    }
  };

  return (
    <Card kind="amber" tight>
      <T v="sm" b color="#3D2A05">Notifications are off on this phone</T>
      <T v="sm" color="#3D2A05">{blocked ? 'Android blocks them for Growtize Pulse. Turn them on in its settings, then come back.' : 'Alerts still show in the app, but nothing reaches this phone.'}</T>
      {error ? <T v="sm" tone="bad" accessibilityRole="alert">{error}</T> : null}
      <Button title={blocked ? 'Open Android settings' : 'Turn on notifications'} icon="bell" busy={busy} onPress={() => void turnOn()} />
    </Card>
  );
}

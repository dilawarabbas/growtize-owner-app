import { useRef, useState, type Ref } from 'react';
import { ScrollView, TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { AppBar, Button } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors, fonts, radius } from '@/ui/theme';

/** Choose a new password (status "newPassword": an imported login must change it before anything else). */
export default function NewPassword() {
  const { setNewPassword, me } = useAuth();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const r2 = useRef<TextInputInstance>(null);
  const r3 = useRef<TextInputInstance>(null);

  const rules = passwordRules(pw, pw2, me?.username ?? '');
  const ready = !!current && rules.every((r) => r.ok !== false);

  const submit = async () => {
    if (!ready) {
      setError(current ? 'The new password does not meet every rule yet.' : 'Type your current password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await setNewPassword(current, pw);
    } catch (e) {
      setError(changeError(e));
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface, paddingTop: insets.top }}>
      <AppBar title="New password" back={false} />
      <ScrollView contentContainerStyle={{ padding: 24, gap: 20, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 8 }}>
          <T v="h1" accessibilityRole="header">Choose a new password</T>
          <T v="sm" muted>Your login came from the old portal, whose passwords can no longer be trusted. Choose a new one to go on.</T>
        </View>

        <Field
          label="Current password"
          value={current}
          onChangeText={setCurrent}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => r2.current?.focus()}
        />
        <Field
          ref={r2}
          label="New password"
          value={pw}
          onChangeText={setPw}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => r3.current?.focus()}
        />
        <Field
          ref={r3}
          label="Type it again"
          value={pw2}
          onChangeText={setPw2}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={submit}
        />

        <View style={{ gap: 8 }} accessibilityLabel="Password rules">
          {rules.map((r) => (
            <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessible accessibilityLabel={`${r.label}: ${r.state}`}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: r.ok ? colors.ok : colors.viz.unknown }} />
              <T v="sm" color={r.ok ? colors.fg : colors.muted} style={{ flex: 1 }}>{r.label}</T>
              <T v="xs" color={r.ok ? colors.fg : colors.muted}>{r.state}</T>
            </View>
          ))}
        </View>

        {error ? (
          <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ backgroundColor: colors.badSofter, borderColor: colors.badLine, borderWidth: 1, borderRadius: radius.md, padding: 12 }}>
            <T v="sm" b tone="bad">{error}</T>
          </View>
        ) : null}

        <Button title="Save and continue" onPress={submit} busy={busy} disabled={!ready} full />

        <View style={{ flex: 1 }} />
        <T v="xs" muted center style={{ paddingBottom: insets.bottom + 8 }}>Changing your password signs out your other phones and browsers.</T>
      </ScrollView>
    </View>
  );
}

/** The live rules. `ok: null` means Growtize checks it when you save (the leaked-password list lives on the server). */
function passwordRules(pw: string, pw2: string, username: string): { label: string; ok: boolean | null; state: string }[] {
  const u = username.trim().toLowerCase();
  const p = pw.toLowerCase();
  const builtOnUsername = u.length >= 3 && (p.includes(u) || p.includes([...u].reverse().join('')));
  const list: [string, boolean | null][] = [
    ['At least 10 characters', pw.length >= 10],
    ['Not built on your username', pw.length > 0 && !builtOnUsername],
    ['Both match', pw.length > 0 && pw === pw2],
    ['Not a common leaked password', null],
  ];
  return list.map(([label, ok]) => ({ label, ok, state: ok === null ? 'checked when you save' : ok ? 'done' : 'not yet' }));
}

function changeError(e: unknown): string {
  const err = e as { status?: number; code?: string; message?: string };
  if (err.code === 'WEAK_PASSWORD') return err.message ?? 'Growtize did not accept that password. Choose another.';
  if (err.code === 'NETWORK') return 'No connection. Check the phone’s internet and try again.';
  if (err.status === 400 || err.status === 403 || err.status === 422) return err.message ?? 'Your current password is not right.';
  return 'Could not save the password. Please try again.';
}

function Field({ label, ref, ...input }: TextInputProps & { label: string; ref?: Ref<TextInputInstance> }) {
  return (
    <View style={{ gap: 6 }}>
      <T v="sm" b>{label}</T>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        importantForAutofill="yes"
        placeholderTextColor={colors.faint}
        style={{ minHeight: 52, borderWidth: 1, borderColor: colors.line2, borderRadius: radius.md, paddingHorizontal: 14, fontFamily: fonts.regular, fontSize: 16, color: colors.fg }}
        {...input}
      />
    </View>
  );
}

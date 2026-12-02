import { useRef, useState, type ReactNode, type Ref } from 'react';
import { Image, Pressable, ScrollView, TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { AppBar, Button } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors, fonts, radius, TOUCH } from '@/ui/theme';

/** Password sign-in (status "signedOut"). The AuthGate moves on once signIn() sets the next step. */
export default function SignIn() {
  const { signIn } = useAuth();
  const insets = useSafeAreaInsets();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pwRef = useRef<TextInputInstance>(null);

  const submit = async () => {
    if (!username.trim() || !password) {
      setError('Type your username and password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(username, password);
    } catch (e) {
      setError(signInError(e));
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface, paddingTop: insets.top }}>
      <AppBar title="Sign in" back={false} />
      <ScrollView contentContainerStyle={{ padding: 24, gap: 20, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 8 }}>
          <Image source={require('../../assets/icon.png')} style={{ width: 48, height: 48, borderRadius: 12 }} accessibilityIgnoresInvertColors />
          <T v="h1" accessibilityRole="header">Sign in to Growtize</T>
          <T v="sm" muted>Use the same username and password as the portal.</T>
        </View>

        <Field
          label="Username"
          value={username}
          onChangeText={(s) => {
            setUsername(s);
            setError(null);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          textContentType="username"
          importantForAutofill="yes"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => pwRef.current?.focus()}
        />

        <Field
          ref={pwRef}
          label="Password"
          value={password}
          onChangeText={(s) => {
            setPassword(s);
            setError(null);
          }}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          textContentType="password"
          importantForAutofill="yes"
          returnKeyType="go"
          onSubmitEditing={submit}
          help="After 5 wrong tries the account waits 15 minutes."
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={show ? 'Hide password' : 'Show password'}
              onPress={() => setShow((s) => !s)}
              style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="eye" size={22} color={colors.muted} />
            </Pressable>
          }
        />

        {error ? (
          <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ backgroundColor: colors.badSofter, borderColor: colors.badLine, borderWidth: 1, borderRadius: radius.md, padding: 12 }}>
            <T v="sm" b tone="bad">{error}</T>
          </View>
        ) : null}

        <Button title="Sign in" onPress={submit} busy={busy} full />

        <View style={{ flex: 1 }} />
        <T v="xs" muted center style={{ paddingBottom: insets.bottom + 8 }}>Forgot your password? Reset it from the portal on a computer: Settings › People.</T>
      </ScrollView>
    </View>
  );
}

function signInError(e: unknown): string {
  const err = e as { status?: number; code?: string; message?: string };
  if (err.status === 401) return 'Wrong username or password.';
  if (err.status === 429) return 'Too many tries, wait 15 minutes.';
  if (err.code === 'NETWORK') return 'No connection. Check the phone’s internet and try again.';
  if (err.status === 403) return err.message ?? 'This account cannot sign in on a phone.';
  return 'Could not sign in. Please try again.';
}

/** A labelled text field (label above, help below, optional button inside on the right). */
function Field({ label, help, right, ref, ...input }: TextInputProps & { label: string; help?: string; right?: ReactNode; ref?: Ref<TextInputInstance> }) {
  return (
    <View style={{ gap: 6 }}>
      <T v="sm" b>{label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, borderWidth: 1, borderColor: colors.line2, borderRadius: radius.md, backgroundColor: colors.surface, paddingLeft: 14, paddingRight: right ? 2 : 14 }}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={help}
          placeholderTextColor={colors.faint}
          style={{ flex: 1, minHeight: 50, fontFamily: fonts.regular, fontSize: 16, color: colors.fg }}
          {...input}
        />
        {right}
      </View>
      {help ? <T v="xs" muted>{help}</T> : null}
    </View>
  );
}

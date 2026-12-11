import { Pressable, StyleSheet, View } from 'react-native';
import { PIN_LENGTH, pressPinKey } from '@/api/money';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors, radius } from '@/ui/theme';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

/**
 * The transfer PIN keypad, drawn by the app: six dots and 0–9. No text field, so the phone's keyboard, autofill and
 * password manager never see the PIN, and no digit is ever shown. The PIN lives only in the caller's state.
 */
export function PinPad({ label, value, onChange, help, helpTone, disabled }: { label: string; value: string; onChange: (v: string) => void; help?: string; helpTone?: 'bad'; disabled?: boolean }) {
  return (
    <View style={s.wrap}>
      <T v="sm" b color={colors.fg2}>{label}</T>
      <View style={s.dots} accessible accessibilityLabel={`${label}: ${value.length} of ${PIN_LENGTH} digits entered`}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <View key={i} style={[s.dot, i < value.length && s.dotOn]} />
        ))}
      </View>
      {/* the line is always there, so the keys never move under the thumb when a message shows */}
      <View style={s.help}>{help ? <T v="xs" tone={helpTone} b={!!helpTone} muted={!helpTone} center>{help}</T> : null}</View>
      <View style={s.grid}>
        {KEYS.map((k, i) =>
          k === '' ? (
            <View key={i} style={s.key} />
          ) : (
            <Pressable
              key={i}
              disabled={disabled || (k === 'del' ? value.length === 0 : value.length === PIN_LENGTH)}
              onPress={() => onChange(pressPinKey(value, k))}
              accessibilityRole="button"
              accessibilityLabel={k === 'del' ? 'Delete last digit' : k}
              style={({ pressed }) => [s.key, s.keyOn, pressed && s.keyPressed]}
            >
              {k === 'del' ? <Icon name="back" size={24} color={colors.fg2} /> : <T v="h2">{k}</T>}
            </Pressable>
          ),
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 12, alignItems: 'stretch' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 16, paddingVertical: 8 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: colors.line2 },
  dotOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  help: { minHeight: 36, justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  key: { width: '31%', height: 56, alignItems: 'center', justifyContent: 'center' },
  keyOn: { borderRadius: radius.md, backgroundColor: colors.surface2 },
  keyPressed: { backgroundColor: colors.accentSoft },
});

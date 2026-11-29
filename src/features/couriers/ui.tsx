import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors, fonts, radius, TOUCH, type Tone } from '@/ui/theme';

/** Small pieces the Couriers screens share (kept here so the shared foundation stays untouched). */

/* ---------- inputs ---------- */

/** A labelled outlined text box with an optional help line under it. */
export function Field({ label, help, helpTone, style, ...input }: TextInputProps & { label: string; help?: string; helpTone?: Tone; style?: object }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={[{ gap: 6 }, style]}>
      <T v="sm" b color={colors.fg2}>{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.faint}
        {...input}
        onFocus={(e) => {
          setFocus(true);
          input.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocus(false);
          input.onBlur?.(e);
        }}
        style={[s.input, focus && { borderColor: colors.accent, borderWidth: 2, paddingHorizontal: 13 }]}
      />
      {help ? <T v="xs" tone={helpTone} b={!!helpTone} muted={!helpTone}>{help}</T> : null}
    </View>
  );
}

/** The rounded search box at the top of Parcels. */
export function SearchBox({ value, onChangeText, placeholder, label }: { value: string; onChangeText: (v: string) => void; placeholder: string; label: string }) {
  return (
    <View style={s.searchWrap}>
      <View style={s.searchIcon} pointerEvents="none"><Icon name="search" size={20} color={colors.muted} /></View>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="search"
        style={s.search}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear the search" onPress={() => onChangeText('')} style={s.clear}>
          <T v="body" b muted>×</T>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ---------- chips ---------- */

/** A filter chip that opens a choice ("Courier ▾"); shows the chosen value when set. */
export function DropChip({ label, value, onPress }: { label: string; value?: string | null; onPress: () => void }) {
  const on = !!value;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={on ? `${label}: ${value}. Change` : `Filter by ${label.toLowerCase()}`}
      onPress={onPress}
      hitSlop={{ top: 8, bottom: 8 }}
      style={[s.chip, on && s.chipOn]}
    >
      <T v="sm" color={on ? colors.onAccentSoft : colors.fg} style={{ fontFamily: fonts.medium }}>{on ? value : label}</T>
      <Icon name="chevronDown" size={16} color={on ? colors.onAccentSoft : colors.fg} />
    </Pressable>
  );
}

/* ---------- checkbox ---------- */

export function CheckBox({ on }: { on: boolean }) {
  return (
    <View style={[s.cb, on && { backgroundColor: colors.accent, borderColor: colors.accent }]}>
      {on ? <Icon name="check" size={16} color="#fff" strokeWidth={3} /> : null}
    </View>
  );
}

/* ---------- a small table ---------- */

export type Col = { title: string; flex?: number; align?: 'left' | 'right' };

/** A compact table (By courier, Worst cities). Cells are text, or a { text, tone, b } object. */
export function Table({ cols, rows, label }: { cols: Col[]; rows: (string | { text: string; tone?: Tone; b?: boolean })[][]; label: string }) {
  return (
    <View accessibilityLabel={label}>
      <View style={[s.tr, { borderTopWidth: 0, paddingTop: 0 }]}>
        {cols.map((c, i) => (
          <T key={i} v="xs" muted b style={{ flex: c.flex ?? 1, textAlign: c.align ?? (i === 0 ? 'left' : 'right') }} numberOfLines={1}>{c.title}</T>
        ))}
      </View>
      {rows.map((r, ri) => (
        <View key={ri} style={s.tr} accessible accessibilityLabel={r.map((c, i) => `${cols[i]?.title ?? ''} ${typeof c === 'string' ? c : c.text}`).join(', ')}>
          {r.map((c, i) => {
            const cell = typeof c === 'string' ? { text: c } : c;
            const col = cols[i];
            return (
              <T key={i} v="sm" num tone={cell.tone} b={cell.b || !!cell.tone} style={{ flex: col?.flex ?? 1, textAlign: col?.align ?? (i === 0 ? 'left' : 'right') }} numberOfLines={1} adjustsFontSizeToFit>
                {cell.text}
              </T>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/* ---------- grouped bars ---------- */

/** Side-by-side bars per month for a few series (delivered % by courier). */
export function GroupedBars({ series, labels, height = 90, floor = 0, label }: { series: { name: string; color: string; values: (number | null)[] }[]; labels: string[]; height?: number; floor?: number; label: string }) {
  const all = series.flatMap((x) => x.values.filter((v): v is number => v !== null));
  const max = Math.max(floor + 1, ...all);
  const h = (v: number | null) => (v === null ? 0 : Math.max(2, ((v - floor) / (max - floor)) * height));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, height }}>
        {labels.map((_, i) => (
          <View key={i} style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 2, height }}>
            {series.map((x) => (
              <View key={x.name} style={{ flex: 1, height: h(x.values[i] ?? null), backgroundColor: x.color, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />
            ))}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {labels.map((l, i) => (
          <T key={i} v="xs" muted center style={{ flex: 1 }}>{l}</T>
        ))}
      </View>
    </View>
  );
}

/* ---------- a choice list inside a sheet ---------- */

export function ChoiceRow({ title, on, onPress, sub }: { title: string; on: boolean; onPress: () => void; sub?: ReactNode }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: on, checked: on }} accessibilityLabel={title} onPress={onPress} style={({ pressed }) => [s.choice, pressed && { backgroundColor: colors.surface2 }]}>
      <View style={{ flex: 1 }}>
        <T v="body" b={on}>{title}</T>
        {typeof sub === 'string' ? <T v="xs" muted>{sub}</T> : sub}
      </View>
      {on ? <Icon name="check" size={20} color={colors.accent} strokeWidth={2.4} /> : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  input: { minHeight: TOUCH + 4, borderWidth: 1, borderColor: colors.line2, borderRadius: radius.sm, paddingHorizontal: 14, fontFamily: fonts.regular, fontSize: 16, color: colors.fg, backgroundColor: colors.surface },
  searchWrap: { justifyContent: 'center' },
  searchIcon: { position: 'absolute', left: 14, zIndex: 1 },
  search: { height: TOUCH, borderRadius: 24, paddingLeft: 44, paddingRight: 48, backgroundColor: colors.sunk, fontFamily: fonts.regular, fontSize: 15, color: colors.fg },
  clear: { position: 'absolute', right: 0, width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 32, paddingHorizontal: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.line2, backgroundColor: colors.surface },
  chipOn: { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft },
  cb: { width: 22, height: 22, borderRadius: 4, borderWidth: 2, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.sunk },
  choice: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4, borderTopWidth: 1, borderTopColor: colors.sunk },
});

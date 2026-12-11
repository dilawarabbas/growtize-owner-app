import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { router, type Href } from 'expo-router';
import type { IdName } from '@/api/money';
import { Field } from '@/features/couriers/ui';
import { dmyToYmd, pkDay, toPaisa, ymdToDmy } from '@/features/couriers/util';
import { Card, Chip, Stack } from '@/ui/components';
import { Icon, type IconName } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors, type Tone } from '@/ui/theme';

/** Pieces the Money screens share. */

export const iconTones = {
  green: { bg: colors.accentSoft, fg: colors.accentDark },
  amber: { bg: colors.warnSoft, fg: colors.warn },
  blue: { bg: colors.infoSoft, fg: colors.info },
  red: { bg: colors.badSoft, fg: colors.bad },
  grey: { bg: colors.sunk, fg: colors.fg2 },
  purple: { bg: '#F1E7F6', fg: '#6B3D87' },
} as const;
export type IconTone = keyof typeof iconTones;

export function RoundIcon({ name, tone, size = 40 }: { name: IconName; tone: IconTone; size?: number }) {
  const t = iconTones[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={size * 0.5} color={t.fg} />
    </View>
  );
}

export function Avatar({ name, tone }: { name: string; tone: IconTone }) {
  const t = iconTones[tone];
  return (
    <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center' }}>
      <T v="body" b color={t.fg}>{name.slice(0, 1)}</T>
    </View>
  );
}

/** A quick-action tile: round icon, label, optional red badge. */
export function ActionTile({ icon, tone, label, badge, href, onPress }: { icon: IconName; tone: IconTone; label: string; badge?: number; href?: Href; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge}` : label}
      onPress={onPress ?? (() => href && router.push(href))}
      style={({ pressed }) => [{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 8, borderRadius: 12 }, pressed && { backgroundColor: colors.surface2 }]}
    >
      <View>
        <RoundIcon name={icon} tone={tone} size={44} />
        {badge ? (
          <View style={{ position: 'absolute', top: -4, right: -6, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: colors.bad, alignItems: 'center', justifyContent: 'center' }}>
            <T v="xs" b color="#fff" style={{ fontSize: 10, lineHeight: 12 }}>{badge}</T>
          </View>
        ) : null}
      </View>
      <T v="xs" center numberOfLines={2} style={{ fontSize: 12 }}>{label}</T>
    </Pressable>
  );
}

/** One row of 4 tiles (blank cells keep the columns). */
export function TileRow({ children }: { children: ReactNode[] }) {
  const cells = [...children];
  while (cells.length % 4) cells.push(<View key={`blank-${cells.length}`} style={{ flex: 1 }} />);
  const rows: ReactNode[][] = [];
  for (let i = 0; i < cells.length; i += 4) rows.push(cells.slice(i, i + 4));
  return (
    <Stack gap={4}>
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 4 }}>{r}</View>
      ))}
    </Stack>
  );
}

/** A labelled group of single-choice chips. */
export function ChoiceChips<K extends string | number>({ label, items, value, onChange, help, helpTone }: { label: string; items: { key: K; label: string }[]; value: K | null; onChange: (k: K) => void; help?: string; helpTone?: Tone }) {
  return (
    <Stack gap={6}>
      <T v="sm" b color={colors.fg2}>{label}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 6 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {items.map((it) => (
          <Chip key={String(it.key)} label={it.label} on={value === it.key} onPress={() => onChange(it.key)} />
        ))}
      </View>
      {help ? <T v="xs" tone={helpTone} b={!!helpTone} muted={!helpTone}>{help}</T> : null}
    </Stack>
  );
}

export const accountItems = (accounts: IdName[]) => accounts.map((a) => ({ key: a.id, label: a.name }));

/** An amount typed by the owner: rupees, digits and commas; null when it is not an amount. */
export function rupees(text: string): number | null {
  const p = toPaisa(text);
  return p === null ? null : p / 100;
}
export const grouped = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });

export function AmountField({ value, onChange, help, helpTone, label = 'Amount (Rs)' }: { value: string; onChange: (v: string) => void; help?: string; helpTone?: Tone; label?: string }) {
  return <Field label={label} value={value} onChangeText={onChange} keyboardType="decimal-pad" inputMode="decimal" autoComplete="off" selectTextOnFocus help={help} helpTone={helpTone} />;
}

/** A dd-mm-yyyy day, not in the future. */
export function useDay(initial = pkDay(0)) {
  const [text, setText] = useState(() => ymdToDmy(initial));
  const ymd = dmyToYmd(text);
  const error = !text.trim() ? 'Enter the day.' : ymd === null ? 'Write it as dd-mm-yyyy.' : ymd > pkDay(0) ? 'That day has not come yet.' : undefined;
  return { text, setText, ymd, error };
}

export function DayField({ day, label = 'Date', style }: { day: ReturnType<typeof useDay>; label?: string; style?: object }) {
  return <Field style={style} label={label} value={day.text} onChangeText={day.setText} placeholder="dd-mm-yyyy" keyboardType="numbers-and-punctuation" maxLength={10} help={day.error} helpTone={day.error ? 'bad' : undefined} />;
}

/** One idempotency key per form; a retry of the same tap sends the same key. */
export function useKey() {
  const [key, setKey] = useState(() => Crypto.randomUUID());
  return { key, renew: () => setKey(Crypto.randomUUID()) };
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  const e = error as { code?: string; message?: string };
  const text = e.code === 'NETWORK' ? 'No connection. Nothing was saved.' : e.code === 'FINGERPRINT_CANCELLED' ? 'Cancelled. Nothing was saved.' : e.code === 'VERSION_CONFLICT' ? 'Someone changed this meanwhile. Go back and look again; nothing was saved.' : (e.message ?? 'Nothing was saved.');
  return (
    <Card tight kind="rose">
      <T v="sm" tone="bad">{text}</T>
    </Card>
  );
}

/** Done: a tick, what happened, and the way back. */
export function DoneCard({ title, detail, action, onAction }: { title: string; detail?: string; action: string; onAction: () => void }) {
  return (
    <Card kind="mint" style={{ alignItems: 'center', paddingVertical: 24 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.okSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="check" size={32} color={colors.ok} strokeWidth={2.4} />
      </View>
      <T v="h2" center accessibilityRole="header">{title}</T>
      {detail ? <T v="sm" muted center>{detail}</T> : null}
      <Pressable accessibilityRole="button" onPress={onAction} style={{ paddingVertical: 12, paddingHorizontal: 20 }}>
        <T v="body" b color={colors.accent}>{action}</T>
      </Pressable>
    </Card>
  );
}

export function FootNote({ children }: { children: string }) {
  return <T v="xs" muted center style={{ paddingHorizontal: 8 }}>{children}</T>;
}

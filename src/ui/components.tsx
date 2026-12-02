import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Keyboard, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from './Icon';
import { T } from './Text';
import { colors, fonts, radius, space, tone as tones, TOUCH, type Tone } from './theme';

/* ---------- layout ---------- */

/** A scrolling screen with the app's background, pull-to-refresh and room for the bottom bar. */
/**
 * Pull to refresh: the spinner shows only while a pull the person made is reloading (the promise `reload` returns), not
 * during the background reloads queries make by themselves (Today's every minute, on focus, after a decision).
 */
export function usePullRefresh(reload: () => Promise<unknown>) {
  const [pulled, setPulled] = useState(false);
  const onRefresh = () => {
    setPulled(true);
    void reload().finally(() => setPulled(false));
  };
  return { refreshing: pulled, onRefresh };
}

const noReload = () => Promise.resolve();

export function Screen({ children, header, onRefresh, footer, padded = true, white }: {
  children: ReactNode;
  header?: ReactNode;
  /** reloads the screen; the spinner shows until the promise settles */
  onRefresh?: () => Promise<unknown>;
  footer?: ReactNode;
  padded?: boolean;
  white?: boolean;
}) {
  const insets = useSafeAreaInsets();
  // the RefreshControl itself must be the element given to the ScrollView: on Android it is cloned to wrap the content
  const pull = usePullRefresh(onRefresh ?? noReload);
  return (
    <View style={[styles.fill, { backgroundColor: white ? colors.surface : colors.bg, paddingTop: insets.top }]}>
      {header}
      <ScrollView
        contentContainerStyle={[padded && styles.pad, { paddingBottom: 24 }]}
        refreshControl={onRefresh ? <RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} colors={[colors.accent]} /> : undefined}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {footer}
    </View>
  );
}

export function Stack({ gap = space.md, children, style }: { gap?: number; children: ReactNode; style?: ViewStyle }) {
  return <View style={[{ gap }, style]}>{children}</View>;
}

export function Row({ gap = space.sm, children, between, wrap, top, style }: { gap?: number; children: ReactNode; between?: boolean; wrap?: boolean; top?: boolean; style?: ViewStyle }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: top ? 'flex-start' : 'center', gap }, between && { justifyContent: 'space-between' }, wrap && { flexWrap: 'wrap' }, style]}>
      {children}
    </View>
  );
}

export function Grid({ cols, gap = 10, children }: { cols: 2 | 3; gap?: number; children: ReactNode[] }) {
  // one row per `cols` children: percentage widths plus fixed gaps overflow narrow cards and wrap the last cell
  const rows: ReactNode[][] = [];
  for (let i = 0; i < children.length; i += cols) rows.push(children.slice(i, i + cols));
  return (
    <View style={{ gap }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', gap }}>
          {row.map((c, i) => (
            <View key={i} style={{ flex: 1, minWidth: 0 }}>
              {c}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/* ---------- top app bar ---------- */

export function AppBar({ title, sub, back = true, onBack, actions, avatar }: { title: string; sub?: string; back?: boolean; onBack?: () => void; actions?: ReactNode; avatar?: boolean }) {
  return (
    <View style={styles.appbar}>
      {back ? (
        <IconButton icon="back" label="Back" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} />
      ) : (
        <View style={{ width: 12 }} />
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T v="title" numberOfLines={1} accessibilityRole="header">{title}</T>
        {sub ? <T v="xs" muted numberOfLines={1}>{sub}</T> : null}
      </View>
      {actions}
      {avatar ? <MeButton /> : null}
    </View>
  );
}

export function MeButton() {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Me" onPress={() => router.push('/me')} style={styles.iconBtn} hitSlop={4}>
      <View style={styles.avatar}><Icon name="user" size={18} color={colors.accentDark} /></View>
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, badge }: { icon: IconName; label: string; onPress: () => void; badge?: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge} new` : label} onPress={onPress} style={({ pressed }) => [styles.iconBtn, pressed && { backgroundColor: colors.sunk }]}>
      <Icon name={icon} />
      {badge ? <View style={styles.badge}><T v="xs" b color="#fff" style={{ fontSize: 10, lineHeight: 12 }}>{badge}</T></View> : null}
    </Pressable>
  );
}

/** Material secondary tabs inside a screen (Numbers: Sales · Profit · Cash · Operations). */
export function Tabs<K extends string>({ items, value, onChange }: { items: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable key={it.key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(it.key)} style={[styles.tab, on && styles.tabOn]}>
            <T v="body" b color={on ? colors.accentDark : colors.muted}>{it.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------- surfaces ---------- */

type CardKind = 'plain' | 'mint' | 'amber' | 'rose';
const cardKinds: Record<CardKind, ViewStyle> = {
  plain: {},
  mint: { backgroundColor: colors.accentSofter, borderColor: colors.accentLine },
  amber: { backgroundColor: colors.warnSofter, borderColor: colors.warnLine },
  rose: { backgroundColor: colors.badSofter, borderColor: colors.badLine },
};

export function Card({ children, kind = 'plain', tight, onPress, label, style }: { children: ReactNode; kind?: CardKind; tight?: boolean; onPress?: () => void; label?: string; style?: ViewStyle }) {
  const s = [styles.card, tight && styles.cardTight, cardKinds[kind], style];
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [...s, pressed && { opacity: 0.85 }]}>
        {children}
      </Pressable>
    );
  }
  return <View style={s}>{children}</View>;
}

/** A card heading with an optional "Details ›" link on the right. */
export function CardHead({ title, link, color }: { title: string; link?: string; color?: string }) {
  return (
    <Row between>
      <T v="eyebrow" color={color}>{title}</T>
      {link ? (
        <Row gap={2}>
          <T v="sm" b color={colors.accent}>{link}</T>
          <Icon name="chevronRight" size={16} color={colors.accent} />
        </Row>
      ) : null}
    </Row>
  );
}

export function Tile({ label, value, sub, subTone, kind }: { label: string; value: string; sub?: string; subTone?: Tone; kind?: 'warn' }) {
  return (
    <View style={[styles.tile, kind === 'warn' && { backgroundColor: colors.warnSoft }]}>
      <T v="xs" muted={kind !== 'warn'} color={kind === 'warn' ? '#6E4300' : undefined}>{label}</T>
      <T v="kpi" numberOfLines={1} adjustsFontSizeToFit>{value}</T>
      {sub ? <T v="xs" tone={subTone} muted={!subTone} b={!!subTone}>{sub}</T> : null}
    </View>
  );
}

export function Pill({ children, tone = 'muted' }: { children: ReactNode; tone?: Tone }) {
  return (
    <View style={[styles.pill, { backgroundColor: tones[tone].bg }]}>
      <T v="xs" b color={tones[tone].fg} numberOfLines={1}>{children}</T>
    </View>
  );
}

export function Chip({ label, on, onPress, count, icon }: { label: string; on?: boolean; onPress?: () => void; count?: number | string; icon?: IconName }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
      hitSlop={{ top: 8, bottom: 8 }}
    >
      {on ? <Icon name="check" size={16} color={colors.onAccentSoft} strokeWidth={2.4} /> : icon ? <Icon name={icon} size={16} /> : null}
      <T v="sm" color={on ? colors.onAccentSoft : colors.fg} style={{ fontFamily: fonts.medium }}>{label}</T>
      {count !== undefined ? <T v="sm" num color={on ? colors.onAccentSoft : colors.muted}>{count}</T> : null}
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.md }}>
      {children}
    </ScrollView>
  );
}

type BtnKind = 'primary' | 'secondary' | 'danger' | 'tonal' | 'text' | 'dangerFill';
export function Button({ title, onPress, kind = 'primary', icon, disabled, busy, full, flex }: { title: string; onPress?: () => void; kind?: BtnKind; icon?: IconName; disabled?: boolean; busy?: boolean; full?: boolean; flex?: number }) {
  const k = btnKinds[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [styles.btn, k.box, full && { alignSelf: 'stretch' }, flex !== undefined && { flex }, (disabled || busy) && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
    >
      {busy ? <ActivityIndicator color={k.fg} /> : icon ? <Icon name={icon} size={20} color={k.fg} /> : null}
      <T v="body" color={k.fg} style={{ fontFamily: fonts.semibold, fontSize: 15 }}>{title}</T>
    </Pressable>
  );
}
const btnKinds: Record<BtnKind, { box: ViewStyle; fg: string }> = {
  primary: { box: { backgroundColor: colors.accent }, fg: colors.accentFg },
  secondary: { box: { backgroundColor: colors.surface, borderColor: colors.line2 }, fg: colors.fg },
  danger: { box: { backgroundColor: colors.surface, borderColor: '#E9B8B3' }, fg: colors.bad },
  dangerFill: { box: { backgroundColor: colors.bad }, fg: '#FFFFFF' },
  tonal: { box: { backgroundColor: colors.accentSoft }, fg: colors.onAccentSoft },
  text: { box: { backgroundColor: 'transparent', paddingHorizontal: 12 }, fg: colors.accent },
};

/* ---------- lists ---------- */

export function List({ children, flat }: { children: ReactNode; flat?: boolean }) {
  return <View style={[styles.list, flat && { borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent' }]}>{children}</View>;
}

export function ListRow({ title, sub, right, left, onPress, first, chevron, label }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; left?: ReactNode; onPress?: () => void; first?: boolean; chevron?: boolean; label?: string }) {
  const body = (
    <>
      {left}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        {typeof title === 'string' ? <T v="sm" b>{title}</T> : title}
        {typeof sub === 'string' ? <T v="xs" muted>{sub}</T> : sub}
      </View>
      {right}
      {chevron ? <Icon name="chevronRight" size={20} color={colors.muted} /> : null}
    </>
  );
  const s = [styles.li, !first && styles.liBorder];
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [...s, pressed && { backgroundColor: colors.surface2 }]}>{body}</Pressable>
  ) : (
    <View style={s}>{body}</View>
  );
}

export function SwitchRow({ title, sub, value, onChange, first, disabled }: { title: string; sub?: string; value: boolean; onChange?: (v: boolean) => void; first?: boolean; disabled?: boolean }) {
  return (
    <ListRow
      first={first}
      title={title}
      sub={sub}
      right={
        <Switch
          accessibilityLabel={title}
          value={value}
          disabled={disabled}
          onValueChange={onChange}
          trackColor={{ false: colors.line, true: colors.accent }}
          thumbColor={colors.surface}
        />
      }
    />
  );
}

export function SectionLabel({ children }: { children: string }) {
  return <T v="eyebrow" style={{ paddingHorizontal: 4, paddingTop: 4 }}>{children}</T>;
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.line }} />;
}

/** A horizontal progress bar, 0–1. */
export function Bar({ value, color = colors.accent, marker, height = 8 }: { value: number; color?: string; marker?: number; height?: number }) {
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: '#E6EDE8' }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}>
      <View style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, height, borderRadius: height / 2, backgroundColor: color }} />
      {marker !== undefined ? <View style={{ position: 'absolute', left: `${marker * 100}%`, top: -4, width: 2, height: height + 8, backgroundColor: colors.turmeric }} /> : null}
    </View>
  );
}

/** A label/value line ("Placed · 24-11-2026"). */
export function KV({ k, v, vTone, bold }: { k: string; v: ReactNode; vTone?: Tone; bold?: boolean }) {
  return (
    <Row between gap={12}>
      <T v="sm" muted={!bold} b={bold}>{k}</T>
      {typeof v === 'string' ? <T v="sm" num tone={vTone} b={bold || !!vTone} style={{ flexShrink: 1, textAlign: 'right' }}>{v}</T> : v}
    </Row>
  );
}

/* ---------- states ---------- */

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <View style={styles.state} accessibilityLabel={label}>
      <ActivityIndicator color={colors.accent} size="large" />
    </View>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = errorText(error);
  return (
    <Card kind="rose">
      <T v="h2">{msg.title}</T>
      <T v="sm" muted>{msg.detail}</T>
      {onRetry ? <Button title="Try again" kind="secondary" onPress={onRetry} /> : null}
    </Card>
  );
}

export function Empty({ title, detail, icon = 'check' }: { title: string; detail?: string; icon?: IconName }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
      <View style={[styles.circle, { backgroundColor: colors.sunk }]}><Icon name={icon} color={colors.muted} /></View>
      <T v="h2" center>{title}</T>
      {detail ? <T v="sm" muted center>{detail}</T> : null}
    </Card>
  );
}

function errorText(error: unknown): { title: string; detail: string } {
  const e = error as { status?: number; code?: string; message?: string } | undefined;
  if (e?.code === 'NETWORK') return { title: 'No connection', detail: 'Check the phone’s internet and try again.' };
  if (e?.status === 404) return { title: 'Not in Growtize yet', detail: 'This part of Growtize is still being built. It will show here once it is live.' };
  if (e?.status === 403) return { title: 'Not allowed', detail: e.message ?? 'Your role cannot see this.' };
  return { title: 'Something went wrong', detail: e?.message ?? 'Please try again.' };
}

/* ---------- bottom sheet ---------- */

export function Sheet({ visible, onClose, children, label }: { visible: boolean; onClose: () => void; children: ReactNode; label: string }) {
  const insets = useSafeAreaInsets();
  const kb = useKeyboardHeight();
  const { height } = useWindowDimensions();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: kb ? kb + insets.bottom + 16 : 28 + insets.bottom, maxHeight: height - insets.top - 16 }]} accessibilityViewIsModal accessibilityLabel={label}>
        <View style={styles.handle} />
        {children}
      </View>
    </Modal>
  );
}

/**
 * The on-screen keyboard's height (0 when hidden). A sheet is a full-screen edge-to-edge Modal that the window does not
 * resize or pan for the keyboard, so the sheet lifts its own content above it. The height reported leaves out the
 * navigation bar, which the sheet also reaches under (hence + insets.bottom).
 */
function useKeyboardHeight(): number {
  const [h, setH] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => setH(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setH(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return h;
}

export function Banner({ children, icon = 'offline', action }: { children: string; icon?: IconName; action?: ReactNode }) {
  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Icon name={icon} size={20} color="#fff" />
      <T v="sm" color="#fff" style={{ flex: 1 }}>{children}</T>
      {action}
    </View>
  );
}

export const styles = StyleSheet.create({
  fill: { flex: 1 },
  pad: { padding: space.lg, gap: space.md },
  appbar: { minHeight: 64, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 8, paddingLeft: 4, paddingRight: 8 },
  iconBtn: { width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 8, right: 8, minWidth: 16, height: 16, paddingHorizontal: 4, borderRadius: 8, backgroundColor: colors.bad, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line },
  tab: { flex: 1, alignItems: 'center', paddingTop: 14, paddingBottom: 11, borderBottomWidth: 3, borderBottomColor: 'transparent', minHeight: TOUCH },
  tabOn: { borderBottomColor: colors.accent },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: space.lg, gap: 10 },
  cardTight: { paddingVertical: 12, paddingHorizontal: 14, gap: 6 },
  tile: { backgroundColor: colors.surface2, borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  pill: { alignSelf: 'flex-start', minHeight: 24, paddingHorizontal: 9, borderRadius: radius.sm, justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.line2, backgroundColor: colors.surface },
  chipOn: { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft },
  btn: { minHeight: TOUCH, paddingHorizontal: 20, borderRadius: 24, borderWidth: 1, borderColor: 'transparent', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  list: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, overflow: 'hidden' },
  li: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, minHeight: 56 },
  liBorder: { borderTopWidth: 1, borderTopColor: colors.sunk },
  state: { paddingVertical: 48, alignItems: 'center' },
  circle: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  scrim: { flex: 1, backgroundColor: colors.scrim },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingTop: 12, paddingHorizontal: 20, gap: 14 },
  handle: { width: 32, height: 4, borderRadius: 2, backgroundColor: colors.line2, alignSelf: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 16, backgroundColor: colors.fg2 },
});

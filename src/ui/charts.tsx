import { View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { T } from './Text';
import { colors, fonts } from './theme';

/**
 * Small charts drawn with plain Views/SVG (no chart library). Each takes an accessibility label that says what the
 * chart shows in words, since a screen reader cannot read bars.
 */

/** Paired bars: this period (accent) over the previous one (pale). */
export function PairBars({ now, prev, height = 64, label }: { now: number[]; prev?: number[]; height?: number; label: string }) {
  const max = Math.max(1, ...now, ...(prev ?? []));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height }}>
      {now.map((v, i) => (
        <View key={i} style={{ flex: 1, height, justifyContent: 'flex-end' }}>
          {prev ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: Math.max(2, ((prev[i] ?? 0) / max) * height), backgroundColor: colors.chartPrev, borderTopLeftRadius: 2, borderTopRightRadius: 2 }} /> : null}
          <View style={{ marginHorizontal: prev ? '22%' : 0, height: Math.max(2, (v / max) * height), backgroundColor: colors.accent, borderTopLeftRadius: 2, borderTopRightRadius: 2 }} />
        </View>
      ))}
    </View>
  );
}

/** Bars with their value above, last one highlighted (net profit by month). */
export function ValueBars({ values, labels, format, height = 90, label }: { values: number[]; labels: string[]; format: (n: number) => string; height?: number; label: string }) {
  const max = Math.max(1, ...values.map(Math.abs));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, height: height + 18 }}>
        {values.map((v, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
            <T v="xs" muted num>{format(v)}</T>
            <View style={{ alignSelf: 'stretch', height: Math.max(2, (Math.abs(v) / max) * height), borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: i === values.length - 1 ? colors.accent : colors.chartPrev }} />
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

/** One bar split into parts (channels, outcomes). */
export function StackedBar({ parts, label, height = 12 }: { parts: { value: number; color: string }[]; label: string; height?: number }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ flexDirection: 'row', height, borderRadius: height / 2, overflow: 'hidden', gap: 2 }}>
      {parts.filter((p) => p.value > 0).map((p, i) => (
        <View key={i} style={{ flex: p.value / total, backgroundColor: p.color }} />
      ))}
    </View>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {items.map((it) => (
        <View key={it.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: it.color }} />
          <T v="xs" muted>{it.label}</T>
        </View>
      ))}
    </View>
  );
}

/** A line over N points with an optional dashed minimum (cash forecast). */
export function LineChart({ values, min, lowestLabel, label, height = 130 }: { values: number[]; min?: number; lowestLabel?: string; label: string; height?: number }) {
  const W = 360;
  const lo = Math.min(...values, min ?? Infinity) * 0.9;
  const hi = Math.max(...values) * 1.05;
  const y = (v: number) => height - 10 - ((v - lo) / (hi - lo || 1)) * (height - 30);
  const x = (i: number) => (i / Math.max(1, values.length - 1)) * W;
  const lowest = values.reduce((b, v, i) => (v < (values[b] ?? Infinity) ? i : b), 0);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg width="100%" height={height} viewBox={`0 0 ${W} ${height}`}>
        {min !== undefined ? <Line x1={0} y1={y(min)} x2={W} y2={y(min)} stroke={colors.turmeric} strokeWidth={1.5} strokeDasharray="5 4" /> : null}
        <Polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke={colors.accent} strokeWidth={2.5} strokeLinejoin="round" />
        <Circle cx={x(lowest)} cy={y(values[lowest] ?? 0)} r={4.5} fill="#fff" stroke={colors.accent} strokeWidth={2} />
        {lowestLabel ? (
          <SvgText x={x(lowest)} y={Math.min(height - 2, y(values[lowest] ?? 0) + 18)} fontSize={11} fill={colors.fg} fontFamily={fonts.semibold} textAnchor="middle">
            {lowestLabel}
          </SvgText>
        ) : null}
      </Svg>
    </View>
  );
}

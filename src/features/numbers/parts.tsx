import { type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import type { UseQueryResult } from '@tanstack/react-query';
import { Card, Chip, ChipRow, ErrorState, Loading, Row } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors, TOUCH, type Tone } from '@/ui/theme';
import { PERIOD_CHIP, type PeriodKey } from './period';

/** A card's body once its query has answered: a spinner while loading, the error with Try again, else the content. */
export function Block<D>({ q, children, title }: { q: UseQueryResult<D>; children: (d: D) => ReactNode; title?: string }) {
  if (q.data !== undefined) return <>{children(q.data)}</>;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return (
    <Card>
      {title ? <T v="eyebrow">{title}</T> : null}
      <Loading label={title ? `Loading ${title.toLowerCase()}` : 'Loading'} />
    </Card>
  );
}

export function PeriodChips({ keys, value, onChange }: { keys: PeriodKey[]; value: PeriodKey; onChange: (k: PeriodKey) => void }) {
  return (
    <ChipRow>
      {keys.map((k) => (
        <Chip key={k} label={PERIOD_CHIP[k]} on={value === k} onPress={() => onChange(k)} />
      ))}
    </ChipRow>
  );
}

export type Cell = { text: string; tone?: Tone; muted?: boolean; bold?: boolean };
const cell = (c: string | Cell): Cell => (typeof c === 'string' ? { text: c } : c);

/** A plain table: the first column on the left, the rest right-aligned numbers. The last row can be a bold total. */
export function Table({ head, rows, totalRow, label }: { head?: string[]; rows: (string | Cell)[][]; totalRow?: boolean; label?: string }) {
  return (
    <View accessibilityLabel={label}>
      {head ? (
        <Row gap={8} style={{ paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: colors.line }}>
          {head.map((h, i) => (
            <T key={h} v="xs" b muted style={{ flex: i === 0 ? 1.6 : 1, textAlign: i === 0 ? 'left' : 'right' }}>{h}</T>
          ))}
        </Row>
      ) : null}
      {rows.map((r, ri) => {
        const total = totalRow && ri === rows.length - 1;
        return (
          <Row key={ri} gap={8} style={{ paddingVertical: 8, borderTopWidth: ri === 0 && head ? 0 : ri === 0 ? 0 : 1, borderTopColor: total ? colors.line2 : colors.sunk }}>
            {r.map((raw, i) => {
              const c = cell(raw);
              return (
                <T key={i} v="sm" num={i > 0} b={total || c.bold} tone={c.tone} muted={c.muted} style={{ flex: i === 0 ? 1.6 : 1, textAlign: i === 0 ? 'left' : 'right' }}>
                  {c.text}
                </T>
              );
            })}
          </Row>
        );
      })}
    </View>
  );
}

/** Opens the orders behind a figure (the Drill screen reads these params and passes the query ones to Growtize). */
export function openDrill(p: { title: string; sub: string; source: 'realised-profit' | 'order-intel'; from: string; to: string; store: number | null; by?: string; key?: string; losing?: boolean; view?: string; dim?: string }) {
  const params: Record<string, string> = { title: p.title, sub: p.sub, source: p.source, from: p.from, to: p.to };
  if (p.store) params.store = String(p.store);
  if (p.by) params.by = p.by;
  if (p.key !== undefined) params.key = p.key;
  if (p.losing) params.losing = '1';
  if (p.view) params.view = p.view;
  if (p.dim) params.dim = p.dim;
  router.push({ pathname: '/drill', params });
}

/** A sign and a whole percentage between two figures: "+8.1%" / "−3.0%"; null when there is nothing before. */
export function delta(now: number, before: number, digits = 1): { text: string; tone: Tone } | null {
  if (!before) return null;
  const c = ((now - before) / Math.abs(before)) * 100;
  return { text: `${c >= 0 ? '+' : '−'}${Math.abs(c).toFixed(digits)}%`, tone: c >= 0 ? 'ok' : 'bad' };
}

/** A row flush with its card's padding (ListRow adds its own): title and sub on the left, a figure on the right. */
export function LineRow({ title, sub, right, onPress, label, first, line = colors.sunk, chevron }: { title: string; sub?: string; right?: ReactNode; onPress?: () => void; label?: string; first?: boolean; line?: string; chevron?: boolean }) {
  const body = (
    <>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <T v="sm" b>{title}</T>
        {sub ? <T v="xs" muted>{sub}</T> : null}
      </View>
      {right}
      {chevron ? <Icon name="chevronRight" size={18} color={colors.muted} /> : null}
    </>
  );
  const style = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: TOUCH, paddingVertical: 8, borderTopWidth: first ? 0 : 1, borderTopColor: line };
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}>
      {body}
    </Pressable>
  ) : (
    <View style={style} accessible={!!label} accessibilityLabel={label}>
      {body}
    </View>
  );
}

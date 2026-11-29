import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from './theme';

/** Stroke icons drawn for the design (24×24, 2px). Decorative unless a label is given to the parent control. */
const shapes = {
  home: <Path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  approvals: (
    <>
      <Rect x={3} y={3} width={18} height={18} rx={3} />
      <Path d="m8 12 3 3 5-6" />
    </>
  ),
  numbers: <Path d="M3 21h18M6 17v-6M11 17V5M16 17v-8M21 17v-4" />,
  truck: (
    <>
      <Path d="M2 6h12v10H2zM14 9h4l4 4v3h-8" />
      <Circle cx={6.5} cy={18} r={2} />
      <Circle cx={17.5} cy={18} r={2} />
    </>
  ),
  tag: (
    <>
      <Path d="M20.6 12.6 12.6 20.6a2 2 0 0 1-2.8 0L3 13.8V3h10.8l6.8 6.8a2 2 0 0 1 0 2.8z" />
      <Circle cx={8} cy={8} r={1.5} />
    </>
  ),
  bell: (
    <>
      <Path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
      <Path d="M10 20a2 2 0 0 0 4 0" />
    </>
  ),
  user: (
    <>
      <Circle cx={12} cy={8} r={4} />
      <Path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  back: <Path d="M19 12H5M11 6l-6 6 6 6" />,
  chevronRight: <Path d="m9 6 6 6-6 6" />,
  chevronDown: <Path d="m6 9 6 6 6-6" />,
  check: <Path d="m5 12 5 5 9-10" />,
  search: (
    <>
      <Circle cx={11} cy={11} r={7} />
      <Path d="m20 20-3.5-3.5" />
    </>
  ),
  download: <Path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  eye: (
    <>
      <Path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <Circle cx={12} cy={12} r={3} />
    </>
  ),
  history: <Path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2" />,
  lock: (
    <>
      <Rect x={5} y={11} width={14} height={10} rx={2} />
      <Path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </>
  ),
  moon: <Path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
  target: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Circle cx={12} cy={12} r={5} />
      <Circle cx={12} cy={12} r={1} />
    </>
  ),
  shield: <Path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />,
  phone: <Path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />,
  whatsapp: <Path d="M21 11.5a8.4 8.4 0 0 1-12.6 7.3L3 20l1.3-5A8.5 8.5 0 1 1 21 11.5z" />,
  offline: <Path d="M2 2l20 20M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 4.2-2.6M14.8 10.3A10 10 0 0 1 19 12.9M12 20h.01" />,
  alert: (
    <>
      <Path d="M12 9v4M12 17h.01" />
      <Path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
    </>
  ),
  device: (
    <>
      <Rect x={6} y={2} width={12} height={20} rx={2} />
      <Path d="M11 18h2" />
    </>
  ),
  fingerprint: (
    <>
      <Path d="M12 11v3a8 8 0 0 1-1 4" />
      <Path d="M8.5 7.5A5 5 0 0 1 17 11v1.5" />
      <Path d="M7 11a5 5 0 0 1 .3-1.7" />
      <Path d="M7 14.5c0 1.2-.3 2.4-.8 3.5" />
      <Path d="M14.8 15.5c-.2 1.7-.7 3.3-1.5 4.7" />
      <Path d="M17 15.5c0 .8-.1 1.6-.2 2.4" />
      <Path d="M4.5 9A8 8 0 0 1 19 7" />
      <Path d="M20 11v1" />
      <Path d="M4 13v-1" />
      <Path d="M9.5 20.5c.4-.8.7-1.6.9-2.5" />
    </>
  ),
} as const;

export type IconName = keyof typeof shapes;

export function Icon({ name, size = 24, color = colors.fg, strokeWidth = 2 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {shapes[name]}
    </Svg>
  );
}

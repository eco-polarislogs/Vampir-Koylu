import Svg, { Circle, Path } from 'react-native-svg';
import { colors } from '../../theme/tokens';

/** Uygulamanın çizgi ikonları (tasarım tuvaliyle aynı yollar). */
const PATHS = {
  back: ['M15 18l-6-6 6-6'],
  sliders: ['M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12'],
  crown: ['M3 18h18l-2-11-5 5-2-7-2 7-5-5z'],
  copy: ['M9 9h10v10H9z', 'M5 15V5h10'],
  share: ['M12 3v12', 'M7 8l5-5 5 5', 'M5 13v6h14v-6'],
  check: ['M5 12l5 5 9-10'],
  minus: ['M5 12h14'],
  plus: ['M12 5v14M5 12h14'],
  exit: ['M14 4h5v16h-5', 'M10 8l-4 4 4 4', 'M6 12h10'],
  eye: ['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z'],
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  size = 20,
  color = colors.text.primary,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {PATHS[name].map((d) => (
        <Path
          key={d}
          d={d}
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {name === 'sliders' && (
        <>
          <Circle cx={16} cy={6} r={2} stroke={color} strokeWidth={2} />
          <Circle cx={10} cy={12} r={2} stroke={color} strokeWidth={2} />
          <Circle cx={18} cy={18} r={2} stroke={color} strokeWidth={2} />
        </>
      )}
      {name === 'eye' && <Circle cx={12} cy={12} r={3} stroke={color} strokeWidth={2} />}
    </Svg>
  );
}

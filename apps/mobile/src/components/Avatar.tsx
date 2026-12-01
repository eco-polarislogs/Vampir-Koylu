import { memo } from 'react';
import { View } from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
import { characterFor, type Character } from '../theme/avatars';
import { darken, lighten } from '../theme/color';

/**
 * Çizim karakter portresi (madalyon). Tek bir parametrik SVG: arka plan, pelerin, yüz, gözler
 * ve karaktere özgü başlık/saç. 100×100 tasarım alanında çizilir, istenen boyuta ölçeklenir.
 */
export const Avatar = memo(function Avatar({
  avatar,
  nickname,
  size = 34,
  dimmed,
  ring,
}: {
  avatar: string;
  nickname: string;
  size?: number;
  dimmed?: boolean;
  /** Seçili/vurgulu halka rengi; verilmezse ince doğal kenar */
  ring?: string;
}) {
  const c = characterFor(avatar);
  const id = `av-${c.key}`;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={nickname}
      style={{ width: size, height: size, opacity: dimmed ? 0.45 : 1 }}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={`${id}-bg`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c.bg[0]} />
            <Stop offset="1" stopColor={c.bg[1]} />
          </LinearGradient>
          <LinearGradient id={`${id}-cloak`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={lighten(c.cloak, 0.15)} />
            <Stop offset="1" stopColor={darken(c.cloak, 0.35)} />
          </LinearGradient>
          <ClipPath id={`${id}-clip`}>
            <Circle cx={50} cy={50} r={48} />
          </ClipPath>
        </Defs>
        <G clipPath={`url(#${id}-clip)`}>
          <Rect x={0} y={0} width={100} height={100} fill={`url(#${id}-bg)`} />
          {/* arka plandan sızan ışık */}
          <Circle cx={50} cy={40} r={34} fill="#FFFFFF" opacity={0.07} />
          <BackLayer c={c} id={id} />
          {/* boyun + pelerin */}
          <Rect x={43} y={66} width={14} height={14} rx={4} fill={darken(c.skin, 0.18)} />
          <Path
            d="M6 102 C 8 84, 28 74, 50 74 C 72 74, 92 84, 94 102 Z"
            fill={`url(#${id}-cloak)`}
          />
          <Path d="M40 74 L 50 88 L 60 74 Z" fill={darken(c.skin, 0.12)} />
          <Path
            d="M36 75 L 50 92 L 64 75"
            stroke={lighten(c.cloak, 0.35)}
            strokeWidth={2}
            fill="none"
          />
          <Face c={c} />
          <FrontLayer c={c} />
        </G>
        {dimmed && <Circle cx={50} cy={50} r={48} fill="#0A0B14" opacity={0.35} />}
        <Circle
          cx={50}
          cy={50}
          r={ring ? 46.5 : 47.5}
          fill="none"
          stroke={ring ?? '#FFFFFF'}
          strokeOpacity={ring ? 1 : 0.18}
          strokeWidth={ring ? 5 : 2}
        />
      </Svg>
    </View>
  );
});

function Face({ c }: { c: Character }) {
  const shade = darken(c.skin, 0.14);
  return (
    <>
      {/* kulaklar */}
      {c.headwear !== 'hood' && c.headwear !== 'longhair' && (
        <>
          <Ellipse cx={29} cy={53} rx={4} ry={5.5} fill={shade} />
          <Ellipse cx={71} cy={53} rx={4} ry={5.5} fill={shade} />
        </>
      )}
      <Ellipse cx={50} cy={51} rx={21} ry={23} fill={c.skin} />
      {/* yüz gölgesi */}
      <Path d="M50 74 C 62 74, 71 64, 71 51 C 66 64, 58 70, 50 70 Z" fill={shade} opacity={0.55} />
      {/* yanaklar */}
      <Ellipse cx={38} cy={60} rx={4.5} ry={2.8} fill="#FF7A8A" opacity={0.28} />
      <Ellipse cx={62} cy={60} rx={4.5} ry={2.8} fill="#FF7A8A" opacity={0.28} />
      {/* kaşlar */}
      <Path
        d="M36.5 44 Q 41.5 41.5 46 43.5"
        stroke={darken(c.hair, 0.1)}
        strokeWidth={2.2}
        strokeLinecap="round"
        fill="none"
      />
      <Path
        d="M54 43.5 Q 58.5 41.5 63.5 44"
        stroke={darken(c.hair, 0.1)}
        strokeWidth={2.2}
        strokeLinecap="round"
        fill="none"
      />
      <Eye x={41.5} c={c} />
      <Eye x={58.5} c={c} />
      {/* ağız */}
      <Path
        d="M45.5 63.5 Q 50 66.5 54.5 63.5"
        stroke={darken(c.skin, 0.45)}
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
      />
    </>
  );
}

function Eye({ x, c }: { x: number; c: Character }) {
  return (
    <>
      <Ellipse cx={x} cy={52} rx={4.2} ry={4.8} fill="#FFFFFF" />
      <Circle cx={x + 0.4} cy={52.6} r={3.1} fill={c.eye} />
      <Circle cx={x + 0.4} cy={52.8} r={1.5} fill="#0A0B14" />
      <Circle cx={x + 1.6} cy={51.2} r={1.1} fill="#FFFFFF" />
    </>
  );
}

/** Başın ARKASINDA kalan parçalar (uzun saç, kukuletanın içi, topuz). */
function BackLayer({ c, id }: { c: Character; id: string }) {
  switch (c.headwear) {
    case 'hood':
      return (
        <Path d="M18 80 C 14 40, 30 16, 50 16 C 70 16, 86 40, 82 80 Z" fill={`url(#${id}-cloak)`} />
      );
    case 'longhair':
      return <Path d="M24 80 C 20 40, 32 24, 50 24 C 68 24, 80 40, 76 80 Z" fill={c.hair} />;
    case 'bun':
      return <Circle cx={50} cy={22} r={10} fill={c.hair} />;
    default:
      return null;
  }
}

const HAIR_CAP =
  'M28.5 50 C 27 31, 38 26, 50 26 C 62 26, 73 31, 71.5 50 C 67 39, 59 35.5, 50 35.5 C 41 35.5, 33 39, 28.5 50 Z';

/** Başın ÖNÜNDE kalan parçalar (saç kapağı, şapkalar, kulaklar, boynuzlar). */
function FrontLayer({ c }: { c: Character }) {
  const hair = <Path d={HAIR_CAP} fill={c.hair} />;
  const accent = c.color;
  switch (c.headwear) {
    case 'hood':
      return (
        <>
          <Path
            d="M27 50 C 27 30, 38 22, 50 22 C 62 22, 73 30, 73 50 C 68 36, 60 31, 50 31 C 40 31, 32 36, 27 50 Z"
            fill={lighten(c.cloak, 0.1)}
          />
          <Path
            d="M27 50 C 32 36, 40 31, 50 31 C 60 31, 68 36, 73 50"
            stroke={darken(c.cloak, 0.4)}
            strokeWidth={1.5}
            fill="none"
          />
        </>
      );
    case 'witch':
      return (
        <>
          {hair}
          <Path d="M36 31 L 58 2 Q 62 -2 62 6 L 66 31 Z" fill={c.hair} />
          <Path d="M37.5 27 L 65 27 L 66 31 L 36 31 Z" fill={accent} />
          <Ellipse cx={50} cy={32} rx={31} ry={6} fill={lighten(c.hair, 0.08)} />
        </>
      );
    case 'tophat':
      return (
        <>
          {hair}
          <Rect x={35} y={4} width={30} height={28} rx={3} fill="#151826" />
          <Rect x={35} y={24} width={30} height={5} fill={accent} />
          <Ellipse cx={50} cy={32} rx={25} ry={5} fill="#1E2236" />
        </>
      );
    case 'crown':
      return (
        <>
          {hair}
          <Path d="M33 34 L 33 18 L 41 26 L 50 14 L 59 26 L 67 18 L 67 34 Z" fill="#F5C542" />
          <Path d="M33 31 L 67 31 L 67 34 L 33 34 Z" fill="#C9961A" />
          <Circle cx={50} cy={25} r={2.4} fill="#E11D48" />
          <Circle cx={41} cy={29} r={1.6} fill="#38BDF8" />
          <Circle cx={59} cy={29} r={1.6} fill="#38BDF8" />
        </>
      );
    case 'bandana':
      return (
        <>
          {hair}
          <Path
            d="M28.5 44 C 30 32, 40 27, 50 27 C 60 27, 70 32, 71.5 44 C 64 38, 36 38, 28.5 44 Z"
            fill={accent}
          />
          <Path d="M71 40 L 82 34 L 80 44 Z" fill={darken(accent, 0.15)} />
          <Path d="M71 41 L 84 44 L 77 50 Z" fill={darken(accent, 0.25)} />
          <Circle cx={42} cy={34} r={1.4} fill="#FFFFFF" opacity={0.6} />
          <Circle cx={56} cy={32} r={1.4} fill="#FFFFFF" opacity={0.6} />
        </>
      );
    case 'beret':
      return (
        <>
          {hair}
          <Path
            d="M24 36 C 26 22, 44 16, 60 18 C 74 20, 80 30, 72 36 C 60 33, 38 32, 24 36 Z"
            fill={accent}
          />
          <Circle cx={56} cy={16} r={2.2} fill={darken(accent, 0.3)} />
        </>
      );
    case 'ears':
      return (
        <>
          <Path d="M29 38 L 26 12 L 44 28 Z" fill={c.hair} />
          <Path d="M71 38 L 74 12 L 56 28 Z" fill={c.hair} />
          <Path d="M31 33 L 29.5 18 L 40 28 Z" fill="#FFD7C2" />
          <Path d="M69 33 L 70.5 18 L 60 28 Z" fill="#FFD7C2" />
          {hair}
          <Path d="M40 36 L 44 42 L 47 35.5 Z" fill={c.hair} />
          <Path d="M53 35.5 L 56 42 L 60 36 Z" fill={c.hair} />
        </>
      );
    case 'longhair':
      return (
        <Path
          d="M28.5 52 C 26 32, 38 26, 50 26 C 62 26, 74 32, 71.5 52 C 68 40, 62 37, 56 38 C 50 42, 40 40, 36 38 C 32 42, 30 46, 28.5 52 Z"
          fill={c.hair}
        />
      );
    case 'bun':
      return (
        <>
          {hair}
          <Path
            d="M42 26 Q 50 30 58 26"
            stroke={accent}
            strokeWidth={3}
            strokeLinecap="round"
            fill="none"
          />
        </>
      );
    case 'cap':
      return (
        <>
          <Path d="M28 42 C 28 26, 40 20, 50 20 C 60 20, 72 26, 72 42 Z" fill={accent} />
          <Path
            d="M28 42 C 40 38, 76 38, 84 44 C 76 46, 40 46, 28 42 Z"
            fill={darken(accent, 0.3)}
          />
          <Circle cx={50} cy={21} r={2} fill={lighten(accent, 0.4)} />
        </>
      );
    case 'flower':
      return (
        <>
          {hair}
          <G>
            {[0, 72, 144, 216, 288].map((a) => (
              <Circle
                key={a}
                cx={68 + 5 * Math.cos((a * Math.PI) / 180)}
                cy={34 + 5 * Math.sin((a * Math.PI) / 180)}
                r={4}
                fill={accent}
              />
            ))}
            <Circle cx={68} cy={34} r={3} fill="#FDE68A" />
          </G>
        </>
      );
    case 'horns':
      return (
        <>
          {hair}
          <Path d="M33 32 C 26 24, 26 14, 32 8 C 31 16, 34 22, 40 28 Z" fill="#E8DCC8" />
          <Path d="M67 32 C 74 24, 74 14, 68 8 C 69 16, 66 22, 60 28 Z" fill="#E8DCC8" />
        </>
      );
  }
}

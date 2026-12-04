import type { ColorValue } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { filledIconPaths, iconPaths, type IconName } from '@/components/icon-paths';

export type { IconName } from '@/components/icon-paths';

type Props = {
  name: IconName;
  color: ColorValue;
  size?: number;
  // Drawn solid, for the icons that have a solid form: the open tab, and
  // marks that are a state rather than a button.
  filled?: boolean;
};

// One of the app's icons, a Material Symbol. It's decoration: whatever it
// sits in says what it's for, so a screen reader passes over it.
export function Icon({ name, color, size = 24, filled = false }: Props) {
  const outline = (filled && filledIconPaths[name]) || iconPaths[name];

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 -960 960 960"
      accessible={false}
      importantForAccessibility="no"
    >
      <Path d={outline} fill={color} />
    </Svg>
  );
}

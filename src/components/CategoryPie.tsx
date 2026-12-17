import React, { useMemo } from 'react';
import { GestureResponderEvent, Pressable } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { CategoryTotal } from '../types';
import { computePieSlices, findPieSliceAt, pieSlicePath } from '../utils/pie';

interface CategoryPieProps {
  data: CategoryTotal[];
  size: number;
  accessibilityLabel: string;
  onSelect: (category: CategoryTotal) => void;
}

/** Gráfico de pastel en el que cada porción se puede pulsar. */
export const CategoryPie: React.FC<CategoryPieProps> = ({
  data,
  size,
  accessibilityLabel,
  onSelect,
}) => {
  const radius = size / 2;
  const slices = useMemo(() => computePieSlices(data.map((d) => d.total)), [data]);

  const handlePress = (event: GestureResponderEvent) => {
    const { locationX, locationY } = event.nativeEvent;
    const index = findPieSliceAt(slices, radius, locationX, locationY);
    if (index >= 0) onSelect(data[index]);
  };

  // Para lectores de pantalla es una imagen: las mismas categorías están como
  // botones en la lista de debajo.
  return (
    <Pressable
      onPress={handlePress}
      style={{ width: size, height: size }}
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      {/* Sin toques propios: así locationX/Y son siempre relativos al Pressable. */}
      <Svg width={size} height={size} pointerEvents="none">
        {slices.map((slice, index) => (
          <Path
            key={data[index].categoryId}
            d={pieSlicePath(slice, radius)}
            fill={data[index].color}
          />
        ))}
      </Svg>
    </Pressable>
  );
};

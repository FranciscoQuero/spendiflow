import React, { useEffect, useState } from 'react';
import { Dimensions, Keyboard, Platform, StyleSheet, View, ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface FormScrollViewProps extends ViewProps {
  children: React.ReactNode;
}

/**
 * Alto del teclado que hay que esquivar (solo iOS; 0 si está oculto).
 *
 * No se usa `KeyboardAvoidingView` porque compara la posición del teclado en
 * pantalla con la del contenedor relativa a su padre: en las hojas modales,
 * que empiezan más abajo, se queda corto y el teclado tapa los botones.
 */
const useKeyboardHeight = (): number => {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const change = Keyboard.addListener('keyboardWillChangeFrame', (event) => {
      const { screenY } = event.endCoordinates;
      Keyboard.scheduleLayoutAnimation(event);
      // Con "Preferir fundido encadenado" iOS manda screenY = 0 al ocultarse.
      setHeight(screenY === 0 ? 0 : Math.max(Dimensions.get('screen').height - screenY, 0));
    });
    const hide = Keyboard.addListener('keyboardWillHide', (event) => {
      Keyboard.scheduleLayoutAnimation(event);
      setHeight(0);
    });
    return () => {
      change.remove();
      hide.remove();
    };
  }, []);

  return height;
};

/**
 * Envoltorio consistente para pantallas de formulario (ScrollView + botón de
 * guardar, o el contenido de un Modal con inputs). Debe llegar hasta el borde
 * inferior de un `SafeAreaView`.
 *
 * - iOS: añade un padding inferior igual a lo que ocupa el teclado por encima
 *   del área segura. Tanto las pantallas como las hojas modales llegan al
 *   borde inferior del dispositivo, así que vale para ambas.
 * - Android: `app.json` fija `android.softwareKeyboardLayoutMode: "resize"`,
 *   por lo que la ventana ya se redimensiona sola. Cada ScrollView debe
 *   añadir su propio padding inferior extra en `contentContainerStyle` y
 *   `keyboardShouldPersistTaps="handled"` para que los botones sigan
 *   funcionando con el teclado abierto.
 */
export const FormScrollView: React.FC<FormScrollViewProps> = ({ children, style, ...rest }) => {
  const keyboardHeight = useKeyboardHeight();
  const { bottom } = useSafeAreaInsets();

  return (
    <View
      style={[styles.flex, style, { paddingBottom: Math.max(keyboardHeight - bottom, 0) }]}
      {...rest}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
});

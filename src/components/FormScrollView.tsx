import React, { useEffect, useState } from 'react';
import { Dimensions, Keyboard, Platform, StyleSheet, View, ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface FormScrollViewProps extends ViewProps {
  children: React.ReactNode;
}

/**
 * Alto del teclado por encima del área segura inferior (0 si está oculto).
 *
 * No se usa `KeyboardAvoidingView` porque compara la posición del teclado en
 * pantalla con la del contenedor relativa a su padre: en las hojas modales,
 * que empiezan más abajo, se queda corto y el teclado tapa los botones.
 */
const useKeyboardOverlap = (): number => {
  const [height, setHeight] = useState(0);
  const { bottom } = useSafeAreaInsets();

  useEffect(() => {
    if (Platform.OS !== 'ios') {
      const show = Keyboard.addListener('keyboardDidShow', (event) =>
        setHeight(event.endCoordinates.height)
      );
      const didHide = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
      return () => {
        show.remove();
        didHide.remove();
      };
    }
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

  // Android ya descuenta la barra de navegación en el alto que comunica.
  return Platform.OS === 'ios' ? Math.max(height - bottom, 0) : height;
};

/**
 * Envoltorio consistente para pantallas de formulario (ScrollView + botón de
 * guardar, o el contenido de un Modal con inputs). Debe llegar hasta el borde
 * inferior de un `SafeAreaView`.
 *
 * Añade un padding inferior igual a lo que ocupa el teclado por encima del
 * área segura. En Android también hace falta: con la app de borde a borde
 * (obligatorio desde Android 15) la ventana ya no se redimensiona sola aunque
 * `app.json` fije `softwareKeyboardLayoutMode: "resize"`.
 */
export const FormScrollView: React.FC<FormScrollViewProps> = ({ children, style, ...rest }) => {
  const keyboardOverlap = useKeyboardOverlap();

  return (
    <View
      style={[styles.flex, style, { paddingBottom: keyboardOverlap }]}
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

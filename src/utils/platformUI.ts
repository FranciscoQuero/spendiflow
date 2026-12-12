import { Platform } from 'react-native';

/**
 * Convenciones de navegación por plataforma:
 * - iOS (HIG): chevron de "atrás" y acción principal "+" en la cabecera.
 * - Android (Material 3): flecha de "atrás" y botón flotante (FAB).
 */
export const BACK_ICON: 'chevron-back' | 'arrow-back' =
  Platform.OS === 'ios' ? 'chevron-back' : 'arrow-back';

export const USE_FAB = Platform.OS !== 'ios';

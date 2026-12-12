import React from 'react';
import { View, Text, Pressable, StyleSheet, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/useTheme';
import { Theme } from '../theme/colors';
import { TintedIcon } from './TintedIcon';

interface EmptyStateAction {
  label: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
}

interface EmptyStateProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  message: string;
  primaryAction?: EmptyStateAction;
  secondaryActions?: EmptyStateAction[];
  style?: ViewStyle;
}

/**
 * Estado vacío de primera ejecución: icono, título, explicación y la acción
 * para dar el primer paso. Se usa cuando la pantalla no tiene datos (no para
 * búsquedas o filtros sin resultados).
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  message,
  primaryAction,
  secondaryActions = [],
  style,
}) => {
  const theme = useTheme();
  const styles = createStyles(theme);

  return (
    <View style={[styles.container, style]}>
      <TintedIcon name={icon} color={theme.primary} size={88} iconSize={40} />
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.message}>{message}</Text>

      {primaryAction && (
        <Pressable
          onPress={primaryAction.onPress}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={primaryAction.label}
        >
          {primaryAction.icon && (
            <Ionicons name={primaryAction.icon} size={20} color="#FFFFFF" />
          )}
          <Text style={styles.primaryLabel}>{primaryAction.label}</Text>
        </Pressable>
      )}

      {secondaryActions.map((action) => (
        <Pressable
          key={action.label}
          onPress={action.onPress}
          style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          hitSlop={4}
        >
          <Text style={styles.secondaryLabel}>{action.label}</Text>
        </Pressable>
      ))}
    </View>
  );
};

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      alignItems: 'center',
      paddingHorizontal: 32,
      paddingVertical: 48,
    },
    title: {
      marginTop: 20,
      fontSize: 22,
      fontWeight: '700',
      color: theme.text,
      textAlign: 'center',
    },
    message: {
      marginTop: 8,
      fontSize: 16,
      lineHeight: 22,
      color: theme.textSecondary,
      textAlign: 'center',
      maxWidth: 320,
    },
    primaryButton: {
      marginTop: 28,
      minHeight: 50,
      paddingHorizontal: 24,
      borderRadius: 25,
      backgroundColor: theme.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      alignSelf: 'stretch',
      maxWidth: 320,
      width: '100%',
    },
    primaryLabel: {
      color: '#FFFFFF',
      fontSize: 17,
      fontWeight: '600',
    },
    secondaryButton: {
      marginTop: 12,
      minHeight: 44,
      paddingHorizontal: 16,
      justifyContent: 'center',
    },
    secondaryLabel: {
      color: theme.primary,
      fontSize: 16,
      fontWeight: '600',
    },
    pressed: {
      opacity: 0.7,
    },
  });

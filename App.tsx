import React, { useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Appearance,
} from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RootNavigator } from './src/navigation';
import { useStore, onHydrationError } from './src/store/useStore';
import { setLocale, t } from './src/locales/i18n';
import { useThemeMode } from './src/theme/useTheme';
import { lightTheme } from './src/theme/colors';
import { getNavigationTheme } from './src/theme/navigationTheme';
import { configureNotificationHandler, syncDailyReminder } from './src/utils/reminders';

// Muestra la notificación local aunque la app esté en primer plano.
configureNotificationHandler();

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Error caught by boundary:', error, info);
  }
  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };
  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.title}>{t('errorBoundary.title')}</Text>
            <Text style={styles.message}>{t('errorBoundary.message')}</Text>
            {__DEV__ && this.state.error && (
              <Text style={styles.devStack}>
                {this.state.error.message}
                {'\n\n'}
                {this.state.error.stack}
              </Text>
            )}
            <Pressable style={styles.retryButton} onPress={this.handleRetry}>
              <Text style={styles.retryText}>{t('errorBoundary.retry')}</Text>
            </Pressable>
          </ScrollView>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: lightTheme.background,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: lightTheme.text,
    textAlign: 'center',
  },
  message: {
    marginTop: 8,
    fontSize: 15,
    color: lightTheme.textSecondary,
    textAlign: 'center',
  },
  devStack: {
    marginTop: 16,
    fontSize: 12,
    color: lightTheme.textSecondary,
    fontFamily: 'monospace',
  },
  retryButton: {
    marginTop: 24,
    backgroundColor: lightTheme.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  retryText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
});

function AppContent() {
  const mode = useThemeMode();
  const navigationTheme = getNavigationTheme(mode);

  return (
    <NavigationContainer theme={navigationTheme}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <RootNavigator />
    </NavigationContainer>
  );
}

type HydrationStatus = 'loading' | 'ready' | 'error';

const useHydrationStatus = (): HydrationStatus => {
  const [status, setStatus] = useState<HydrationStatus>(() =>
    useStore.persist.hasHydrated() ? 'ready' : 'loading'
  );
  useEffect(() => {
    if (useStore.persist.hasHydrated()) {
      setStatus('ready');
      return;
    }
    const offFinish = useStore.persist.onFinishHydration(() => setStatus('ready'));
    const offError = onHydrationError(() => setStatus('error'));
    return () => {
      offFinish();
      offError();
    };
  }, []);
  return status;
};

const safeSyncDailyReminder = () => {
  syncDailyReminder(useStore.getState().settings).catch((error) => {
    console.warn('Spendiflow: could not sync daily reminder', error);
  });
};

export default function App() {
  const settings = useStore((state) => state.settings);
  const hydration = useHydrationStatus();

  useEffect(() => {
    setLocale(settings.language);
  }, [settings.language]);

  // Aplica el tema elegido también a los componentes nativos (barra de
  // pestañas, alertas, hojas de acciones, teclado): sin esto, con "Oscuro"
  // en la app y el sistema en claro, la barra nativa seguiría clara.
  useEffect(() => {
    Appearance.setColorScheme(settings.theme === 'system' ? 'unspecified' : settings.theme);
  }, [settings.theme]);

  // Sincroniza el recordatorio diario una vez al arrancar, ya con los
  // ajustes guardados: las reinstalaciones del binario en Android borran las
  // notificaciones programadas. Los cambios posteriores (activar, hora,
  // idioma, borrar datos, importar) los sincroniza la pantalla de Ajustes.
  const didInitialSync = useRef(false);
  useEffect(() => {
    if (hydration !== 'ready' || didInitialSync.current) return;
    didInitialSync.current = true;
    safeSyncDailyReminder();
  }, [hydration]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ErrorBoundary>
          {hydration === 'ready' ? (
            <AppContent />
          ) : hydration === 'error' ? (
            <View style={styles.container}>
              <View style={styles.content}>
                <Text style={styles.title}>{t('storageError.title')}</Text>
                <Text style={styles.message}>{t('storageError.message')}</Text>
              </View>
            </View>
          ) : (
            <View style={[styles.container, styles.content]}>
              <ActivityIndicator color={lightTheme.primary} />
            </View>
          )}
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

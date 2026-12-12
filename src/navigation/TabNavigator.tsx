import React, { useEffect, useState } from 'react';
import { ImageSourcePropType, Platform } from 'react-native';
import { createNativeBottomTabNavigator } from '@bottom-tabs/react-navigation';
import type { AppleIcon } from 'react-native-bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import {
  HomeScreen,
  TransactionsScreen,
  ChartsScreen,
  AccountsScreen,
  SettingsScreen,
} from '../screens';
import { useStore } from '../store/useStore';
import { useTheme } from '../theme/useTheme';
import { t } from '../locales/i18n';
import { TabParamList } from './types';

/**
 * Barra de pestañas nativa: UITabBarController en iOS (Liquid Glass en
 * iOS 26, SF Symbols) y BottomNavigationView de Material 3 en Android, para
 * seguir las guías de diseño de cada plataforma.
 */
const Tab = createNativeBottomTabNavigator<TabParamList>();

type TabIcon = {
  sf: AppleIcon['sfSymbol'];
  sfFocused: AppleIcon['sfSymbol'];
  ion: keyof typeof Ionicons.glyphMap;
  ionFocused: keyof typeof Ionicons.glyphMap;
};

const ICONS: Record<keyof TabParamList, TabIcon> = {
  Home: { sf: 'house', sfFocused: 'house.fill', ion: 'home-outline', ionFocused: 'home' },
  Transactions: {
    sf: 'list.bullet.rectangle',
    sfFocused: 'list.bullet.rectangle.fill',
    ion: 'receipt-outline',
    ionFocused: 'receipt',
  },
  Charts: { sf: 'chart.pie', sfFocused: 'chart.pie.fill', ion: 'pie-chart-outline', ionFocused: 'pie-chart' },
  Accounts: { sf: 'creditcard', sfFocused: 'creditcard.fill', ion: 'wallet-outline', ionFocused: 'wallet' },
  Settings: { sf: 'gearshape', sfFocused: 'gearshape.fill', ion: 'settings-outline', ionFocused: 'settings' },
};

type AndroidIconMap = Record<string, ImageSourcePropType>;

/**
 * En Android la barra nativa necesita imágenes: se rasterizan los Ionicons
 * una vez al montar (la barra los tiñe con los colores activo/inactivo).
 */
const useAndroidTabIcons = (): AndroidIconMap | null => {
  const [icons, setIcons] = useState<AndroidIconMap | null>(Platform.OS === 'ios' ? {} : null);
  useEffect(() => {
    if (Platform.OS === 'ios') return;
    let cancelled = false;
    const names = Object.values(ICONS).flatMap((i) => [i.ion, i.ionFocused]);
    Promise.all(names.map((n) => Ionicons.getImageSource(n, 24, '#000000')))
      .then((sources) => {
        if (cancelled) return;
        const map: AndroidIconMap = {};
        names.forEach((n, i) => {
          if (sources[i]) map[n] = sources[i] as ImageSourcePropType;
        });
        setIcons(map);
      })
      .catch(() => !cancelled && setIcons({}));
    return () => {
      cancelled = true;
    };
  }, []);
  return icons;
};

const makeTabIcon =
  (name: keyof TabParamList, androidIcons: AndroidIconMap) =>
  ({ focused }: { focused: boolean }): ImageSourcePropType | AppleIcon => {
    const icon = ICONS[name];
    if (Platform.OS === 'ios') {
      return { sfSymbol: focused ? icon.sfFocused : icon.sf } as AppleIcon;
    }
    return androidIcons[focused ? icon.ionFocused : icon.ion] ?? androidIcons[icon.ion];
  };

export const TabNavigator: React.FC = () => {
  const theme = useTheme();
  // Nos suscribimos al idioma para que las etiquetas (resueltas por `t()`
  // más abajo) se recalculen al cambiarlo.
  const language = useStore((state) => state.settings.language);
  const androidIcons = useAndroidTabIcons();
  if (!androidIcons) return null;
  const tabIcon = (name: keyof TabParamList) => makeTabIcon(name, androidIcons);

  return (
    <Tab.Navigator
      key={language}
      tabBarActiveTintColor={theme.primary}
      tabBarInactiveTintColor={theme.textSecondary}
      // En iOS se respeta el material del sistema (Liquid Glass); en Android
      // se usan los colores del tema para la barra y el indicador activo.
      tabBarStyle={Platform.OS === 'android' ? { backgroundColor: theme.card } : undefined}
      activeIndicatorColor={Platform.OS === 'android' ? theme.primaryLight + '33' : undefined}
      hapticFeedbackEnabled
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{ tabBarLabel: t('nav.home'), tabBarIcon: tabIcon('Home') }}
      />
      <Tab.Screen
        name="Transactions"
        component={TransactionsScreen}
        options={{ tabBarLabel: t('nav.transactionsShort'), tabBarIcon: tabIcon('Transactions') }}
      />
      <Tab.Screen
        name="Charts"
        component={ChartsScreen}
        options={{ tabBarLabel: t('nav.charts'), tabBarIcon: tabIcon('Charts') }}
      />
      <Tab.Screen
        name="Accounts"
        component={AccountsScreen}
        options={{ tabBarLabel: t('nav.accounts'), tabBarIcon: tabIcon('Accounts') }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ tabBarLabel: t('nav.settings'), tabBarIcon: tabIcon('Settings') }}
      />
    </Tab.Navigator>
  );
};

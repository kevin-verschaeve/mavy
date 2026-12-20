import React, { useRef, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from './src/components/Toast';
import { useReminderNotifications } from './src/hooks/useReminderNotifications';
import { useNotificationNavigation } from './src/hooks/useNotificationNavigation';
import { useAppShortcuts } from './src/hooks/useAppShortcuts';
import { isShortcutUrl } from './src/services/appShortcuts';
import HomeScreen from './src/screens/HomeScreen';
import CategoryScreen from './src/screens/CategoryScreen';
import ActionHistoryScreen from './src/screens/ActionHistoryScreen';
import ConfigureActionScreen from './src/screens/ConfigureActionScreen';
import AddEntryScreen from './src/screens/AddEntryScreen';
import EditEntryScreen from './src/screens/EditEntryScreen';
import AboutScreen from './src/screens/AboutScreen';
import ArchivesScreen from './src/screens/ArchivesScreen';

const Stack = createNativeStackNavigator();

// Liens profonds du widget : `mavy://add-entry/<id>` ouvre l'ajout d'une entrée
// pour une action à champs, qui ne peut pas s'enregistrer en un tap.
// Les liens des raccourcis de l'icône (`mavy://shortcut/<id>`) déclenchent un
// enregistrement, pas un écran : ils sont écartés ici et traités par
// `useAppShortcuts`.
const linking = {
  prefixes: ['mavy://'],
  config: {
    screens: {
      AddEntry: 'add-entry/:actionId',
    },
  },
  async getInitialURL() {
    const url = await Linking.getInitialURL();
    return isShortcutUrl(url) ? null : url;
  },
  subscribe(listener) {
    const subscription = Linking.addEventListener('url', ({ url }) => {
      if (!isShortcutUrl(url)) listener(url);
    });
    return () => subscription.remove();
  },
};

function HomeStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="Home"
        component={HomeScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Category"
        component={CategoryScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="ActionHistory"
        component={ActionHistoryScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="ConfigureAction"
        component={ConfigureActionScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="AddEntry"
        component={AddEntryScreen}
        // Un lien du widget vers une autre action, AddEntry déjà ouvert, doit
        // ouvrir un nouvel écran et non réutiliser celui de la première action.
        getId={({ params }) => String(params?.action?.id ?? params?.actionId)}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="EditEntry"
        component={EditEntryScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="About"
        component={AboutScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Archives"
        component={ArchivesScreen}
        options={{ headerShown: false }}
      />
    </Stack.Navigator>
  );
}

function AppContent() {
  const navigationRef = useRef(null);
  const [isNavigationReady, setIsNavigationReady] = useState(false);

  useReminderNotifications();
  useNotificationNavigation(navigationRef, isNavigationReady);
  useAppShortcuts(navigationRef, isNavigationReady);

  return (
    <NavigationContainer
      ref={navigationRef}
      linking={linking}
      onReady={() => setIsNavigationReady(true)}
    >
      <HomeStack />
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ToastProvider>
        <AppContent />
      </ToastProvider>
    </SafeAreaProvider>
  );
}

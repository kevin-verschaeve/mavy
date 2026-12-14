import React, { useRef, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from './src/components/Toast';
import { useReminderNotifications } from './src/hooks/useReminderNotifications';
import { useNotificationNavigation } from './src/hooks/useNotificationNavigation';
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
const linking = {
  prefixes: ['mavy://'],
  config: {
    screens: {
      AddEntry: 'add-entry/:actionId',
    },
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

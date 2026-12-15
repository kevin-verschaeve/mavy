import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

// Absent hors Android et dans Expo Go : les appels deviennent sans effet.
const AppShortcuts = Platform.OS === 'android' ? requireOptionalNativeModule('AppShortcuts') : null;

export function getMaxCount() {
  return AppShortcuts ? AppShortcuts.getMaxCount() : 0;
}

/** @param {{ id: string, title: string, uri: string }[]} items */
export function setShortcuts(items) {
  return AppShortcuts ? AppShortcuts.setShortcuts(items) : false;
}

export function isLaunchedFromHistory() {
  return AppShortcuts ? AppShortcuts.isLaunchedFromHistory() : false;
}

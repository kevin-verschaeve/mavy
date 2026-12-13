/**
 * Informations affichées sur la page « À propos » : version, installation,
 * environnement et statistiques du profil courant.
 */
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { isRunningInExpoGo } from 'expo';
import { getTursoClient } from '../config/turso';
import { getCurrentUserId } from './userService';
import changelog from '../constants/changelog.json';

/** Le journal des versions, de la plus récente à la plus ancienne. */
export { changelog };

/**
 * `expo-application` est natif : absent d'un build antérieur à son ajout.
 * Chargé paresseusement pour que la page s'affiche quand même, sans ces infos.
 */
function getApplicationModule() {
  try {
    return require('expo-application');
  } catch (error) {
    return null;
  }
}

/** Convertit une valeur en `Date` valide, ou `null`. */
function toValidDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Version, build et dates d'installation.
 *
 * `version` vient du JS (le journal des versions) ; `nativeVersion` et
 * `buildNumber` viennent de l'APK installé. Un écart entre les deux révèle
 * un APK plus ancien que le code : un correctif JS n'y est alors pas embarqué.
 */
export async function getAppInfo() {
  const Application = getApplicationModule();

  let installedAt = null;
  let updatedAt = null;
  if (Application) {
    try {
      installedAt = toValidDate(await Application.getInstallationTimeAsync());
    } catch (error) {
      // Non pris en charge (web) : on n'affiche simplement pas la ligne
    }
    if (Platform.OS === 'android') {
      try {
        updatedAt = toValidDate(await Application.getLastUpdateTimeAsync());
      } catch (error) {
        // idem
      }
    }
  }

  const sdkVersion = Constants.expoConfig?.sdkVersion ?? null;
  const nativeVersion = Application?.nativeApplicationVersion ?? null;
  // Dans Expo Go, `nativeApplicationVersion` est celle d'Expo Go (ex. 58.0.5),
  // dont le majeur est celui du SDK : filet de sécurité si la détection échoue.
  const sdkMajor = sdkVersion?.split('.')[0];
  const isExpoGo = isRunningInExpoGo()
    || Constants.executionEnvironment === 'storeClient'
    || Boolean(sdkMajor && nativeVersion?.split('.')[0] === sdkMajor);

  const tursoUrl = Constants.expoConfig?.extra?.tursoUrl || process.env.EXPO_PUBLIC_TURSO_DATABASE_URL || '';

  return {
    version: changelog[0]?.version ?? Constants.expoConfig?.version ?? '?',
    releaseDate: changelog[0]?.date ?? null,
    nativeVersion,
    buildNumber: Application?.nativeBuildVersion ?? null,
    installedAt,
    updatedAt,
    isExpoGo,
    isDev: __DEV__,
    sdkVersion,
    os: `${Platform.OS === 'android' ? 'Android' : Platform.OS} ${Platform.constants?.Release ?? Platform.Version}`,
    // Seul le nom d'hôte est utile pour reconnaître la base ; le token n'apparaît jamais
    database: tursoUrl.replace(/^[a-z]+:\/\//, '').split('/')[0] || null,
  };
}

/**
 * Statistiques du profil courant, en une requête.
 * @returns {Promise<{categories: number, actions: number, reminders: number,
 *   entries: number, firstEntryAt: string|null}>}
 */
export async function getStats() {
  const db = getTursoClient();
  const userId = await getCurrentUserId();
  if (!userId) {
    throw new Error('Aucun utilisateur sélectionné');
  }

  const result = await db.execute({
    sql: `
      SELECT
        (SELECT COUNT(*) FROM categories WHERE user_id = ?) AS categories,
        (SELECT COUNT(*) FROM actions a JOIN categories c ON a.category_id = c.id
          WHERE c.user_id = ?) AS actions,
        (SELECT COUNT(*) FROM actions a JOIN categories c ON a.category_id = c.id
          WHERE c.user_id = ?
            AND (a.reminder_date IS NOT NULL OR a.reminder_interval_days IS NOT NULL)) AS reminders,
        (SELECT COUNT(*) FROM entries e JOIN actions a ON e.action_id = a.id
          JOIN categories c ON a.category_id = c.id WHERE c.user_id = ?) AS entries,
        (SELECT MIN(e.created_at) FROM entries e JOIN actions a ON e.action_id = a.id
          JOIN categories c ON a.category_id = c.id WHERE c.user_id = ?) AS first_entry_at
    `,
    // Un `?` par sous-requête : les paramètres numérotés (`?1`) ne sont pas
    // garantis par tous les transports libsql.
    args: [userId, userId, userId, userId, userId],
  });

  const row = result.rows[0] ?? {};
  return {
    categories: Number(row.categories ?? 0),
    actions: Number(row.actions ?? 0),
    reminders: Number(row.reminders ?? 0),
    entries: Number(row.entries ?? 0),
    firstEntryAt: row.first_entry_at ?? null,
  };
}

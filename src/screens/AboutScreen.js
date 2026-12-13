/**
 * Page « À propos » : version, installation, état des rappels, statistiques
 * du profil et journal des versions.
 *
 * L'état des rappels y figure car des notifications coupées dans les réglages
 * système sont, sinon, totalement invisibles depuis l'app.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  Linking,
  ActivityIndicator,
  AppState,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Header from '../components/Header';
import { changelog, getAppInfo, getStats } from '../services/appInfoService';
import { getNotificationStatus, rescheduleAll } from '../services/notificationService';
import { isBackgroundRefreshRegistered } from '../services/backgroundRefresh';
import { parseISODate } from '../utils/dateUtils';
import { colors, spacing, typography, borderRadius, shadows, statusColors } from '../constants/theme';

const appIcon = require('../../assets/icon.png');

/** Date longue en français ; accepte `Date` ou `YYYY-MM-DD` (lu en heure locale). */
function formatLongDate(value) {
  if (!value) return '—';
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? parseISODate(value)
    : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Date et heure courtes, pour la prochaine notification. */
function formatDateTime(date) {
  if (!date) return '—';
  return `${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} à ${date
    .toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}

/** Ancienneté lisible depuis une date (« 3 mois », « 1 an et 2 mois »). */
function formatSince(value) {
  if (!value) return null;
  const date = new Date(value);
  const days = Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24));
  if (Number.isNaN(days) || days < 0) return null;
  if (days < 1) return "aujourd'hui";
  if (days < 31) return days === 1 ? '1 jour' : `${days} jours`;
  const months = Math.floor(days / 30.44);
  if (months < 12) return `${months} mois`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const yearText = years === 1 ? '1 an' : `${years} ans`;
  return rest ? `${yearText} et ${rest} mois` : yearText;
}

function Section({ title, icon, children }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Ionicons name={icon} size={18} color={colors.primary} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function Row({ label, value, valueColor, last = false }) {
  return (
    <View style={[styles.row, !last && styles.rowBorder]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, valueColor && { color: valueColor }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function Stat({ value, label }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export default function AboutScreen({ navigation }) {
  const [info, setInfo] = useState(null);
  const [stats, setStats] = useState(null);
  const [statsError, setStatsError] = useState(false);
  const [notif, setNotif] = useState(null);
  const [background, setBackground] = useState(null);

  const loadNotifications = useCallback(async () => {
    const [status, registered] = await Promise.all([
      getNotificationStatus(),
      isBackgroundRefreshRegistered(),
    ]);
    setNotif(status);
    setBackground(registered);
  }, []);

  useEffect(() => {
    getAppInfo().then(setInfo).catch(() => setInfo({}));
    getStats().then(setStats).catch(() => setStatsError(true));
    loadNotifications();

    // Retour depuis les réglages système : l'autorisation a pu changer
    const subscription = AppState.addEventListener('change', async (state) => {
      if (state !== 'active') return;
      await rescheduleAll().catch(() => {});
      loadNotifications();
    });
    return () => subscription.remove();
  }, [loadNotifications]);

  if (!info) {
    return (
      <View style={styles.container}>
        <Header title="À propos" onBack={() => navigation.goBack()} />
        <ActivityIndicator style={styles.loader} color={colors.primary} />
      </View>
    );
  }

  // APK plus ancien que le code : les correctifs JS récents n'y sont pas
  const versionMismatch = info.nativeVersion && !info.isExpoGo && !info.isDev
    && info.nativeVersion !== info.version;

  const since = formatSince(stats?.firstEntryAt);

  return (
    <View style={styles.container}>
      <Header title="À propos" onBack={() => navigation.goBack()} />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* En-tête : logo, nom, version */}
        <View style={styles.hero}>
          <Image source={appIcon} style={styles.icon} />
          <Text style={styles.appName}>Mavy</Text>
          <Text style={styles.tagline}>La mémoire de ce que vous faites</Text>
          <View style={styles.versionPill}>
            <Text style={styles.versionText}>
              Version {info.version}
              {info.releaseDate ? ` · ${formatLongDate(info.releaseDate)}` : ''}
            </Text>
          </View>
          <View style={styles.badges}>
            {info.isDev && <Text style={[styles.badge, styles.badgeDev]}>DEV</Text>}
            {info.isExpoGo && <Text style={[styles.badge, styles.badgeGo]}>Expo Go</Text>}
          </View>
        </View>

        {/* Rappels */}
        <Section title="Rappels" icon="notifications-outline">
          {!notif ? (
            <ActivityIndicator style={styles.inlineLoader} color={colors.primary} />
          ) : !notif.available ? (
            <Row label="Notifications" value="Indisponibles ici" valueColor={statusColors.neutral.text} last />
          ) : (
            <>
              <Row
                label="Notifications"
                value={notif.granted ? 'Autorisées' : 'Désactivées'}
                valueColor={notif.granted ? statusColors.ok.text : statusColors.overdue.text}
              />
              <Row label="Programmées" value={String(notif.scheduledCount)} />
              <Row label="Prochaine" value={formatDateTime(notif.nextDate)} />
              <Row
                label="Rafraîchissement en fond"
                value={background === null ? '—' : background ? 'Actif' : 'Inactif'}
                last={notif.granted}
              />
              {!notif.granted && (
                <TouchableOpacity style={styles.settingsButton} onPress={() => Linking.openSettings()}>
                  <Ionicons name="settings-outline" size={18} color={colors.textInverse} />
                  <Text style={styles.settingsButtonText}>Activer dans les réglages</Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </Section>

        {/* Statistiques du profil */}
        <Section title="Votre mémoire" icon="albums-outline">
          {statsError ? (
            <Text style={styles.muted}>Statistiques indisponibles (connexion ?)</Text>
          ) : !stats ? (
            <ActivityIndicator style={styles.inlineLoader} color={colors.primary} />
          ) : (
            <>
              <View style={styles.statsGrid}>
                <Stat value={stats.categories} label="catégories" />
                <Stat value={stats.actions} label="actions" />
                <Stat value={stats.reminders} label="rappels" />
                <Stat value={stats.entries} label="entrées" />
              </View>
              {stats.firstEntryAt && (
                <Text style={styles.since}>
                  Mavy se souvient pour vous depuis le {formatLongDate(stats.firstEntryAt)}
                  {since ? ` (${since})` : ''}.
                </Text>
              )}
            </>
          )}
        </Section>

        {/* Installation */}
        <Section title="Installation" icon="phone-portrait-outline">
          {/* Dans Expo Go, expo-application décrit Expo Go lui-même (sa version,
              sa date d'installation) et non Mavy : on l'affiche comme tel. */}
          {info.isExpoGo ? (
            <Row
              label="Lancée via"
              value={`Expo Go ${info.nativeVersion ?? ''}`.trim()}
            />
          ) : (
            <>
              <Row label="Installée le" value={formatLongDate(info.installedAt)} />
              {info.updatedAt && <Row label="Mise à jour le" value={formatLongDate(info.updatedAt)} />}
              <Row
                label="Version de l'APK"
                value={info.nativeVersion
                  ? `${info.nativeVersion}${info.buildNumber ? ` (build ${info.buildNumber})` : ''}`
                  : '—'}
                valueColor={versionMismatch ? statusColors.warning.text : undefined}
              />
            </>
          )}
          <Row label="Système" value={info.os} />
          <Row label="Expo SDK" value={info.sdkVersion ?? '—'} />
          <Row label="Base de données" value={info.database ?? '—'} last />
          {versionMismatch && (
            <Text style={styles.warning}>
              L'APK installé est en {info.nativeVersion} mais le code en {info.version} :
              refaites un build pour embarquer les dernières corrections.
            </Text>
          )}
        </Section>

        {/* Journal des versions */}
        <Section title="Nouveautés" icon="sparkles-outline">
          {changelog.map((release, index) => (
            <View
              key={release.version}
              style={[styles.release, index < changelog.length - 1 && styles.rowBorder]}
            >
              <View style={styles.releaseHeader}>
                <Text style={styles.releaseVersion}>{release.version}</Text>
                <Text style={styles.releaseDate}>{formatLongDate(release.date)}</Text>
              </View>
              {release.changes.map((change) => (
                <View key={change} style={styles.change}>
                  <Text style={styles.bullet}>•</Text>
                  <Text style={styles.changeText}>{change}</Text>
                </View>
              ))}
            </View>
          ))}
        </Section>

        <Text style={styles.footer}>Fait avec soin pour Kevin et Fanny</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loader: {
    marginTop: spacing.huge,
  },
  inlineLoader: {
    paddingVertical: spacing.lg,
  },
  content: {
    padding: spacing.xl,
    paddingBottom: spacing.huge,
  },

  // Hero
  hero: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  icon: {
    width: 88,
    height: 88,
    borderRadius: borderRadius.xl,
    marginBottom: spacing.md,
  },
  appName: {
    fontSize: typography.sizes.xxl,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
  },
  tagline: {
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  versionPill: {
    marginTop: spacing.md,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.full,
    backgroundColor: colors.primary + '15',
  },
  versionText: {
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.medium,
    color: colors.primaryDark,
  },
  badges: {
    flexDirection: 'row',
    marginTop: spacing.sm,
  },
  badge: {
    fontSize: typography.sizes.xs,
    fontWeight: typography.weights.bold,
    color: colors.textInverse,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
    marginHorizontal: spacing.xs,
    overflow: 'hidden',
  },
  badgeDev: {
    backgroundColor: colors.success,
  },
  badgeGo: {
    backgroundColor: colors.warmGray600,
  },

  // Sections
  section: {
    marginBottom: spacing.xl,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
    marginLeft: spacing.xs,
  },
  sectionTitle: {
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
    marginLeft: spacing.sm,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    ...shadows.sm,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  rowLabel: {
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    marginRight: spacing.md,
  },
  rowValue: {
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.medium,
    color: colors.textPrimary,
    flexShrink: 1,
    textAlign: 'right',
  },
  muted: {
    fontSize: typography.sizes.sm,
    color: colors.textMuted,
    paddingVertical: spacing.md,
  },
  warning: {
    fontSize: typography.sizes.sm,
    color: statusColors.warning.text,
    backgroundColor: statusColors.warning.tint,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
  },
  settingsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.md,
    marginVertical: spacing.md,
  },
  settingsButtonText: {
    color: colors.textInverse,
    fontWeight: typography.weights.bold,
    marginLeft: spacing.sm,
  },

  // Statistiques
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: typography.sizes.xl,
    fontWeight: typography.weights.bold,
    color: colors.primary,
  },
  statLabel: {
    fontSize: typography.sizes.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  since: {
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingBottom: spacing.md,
    fontStyle: 'italic',
  },

  // Journal des versions
  release: {
    paddingVertical: spacing.md,
  },
  releaseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: spacing.xs,
  },
  releaseVersion: {
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
  },
  releaseDate: {
    fontSize: typography.sizes.xs,
    color: colors.textMuted,
  },
  change: {
    flexDirection: 'row',
    marginTop: 2,
  },
  bullet: {
    color: colors.primary,
    marginRight: spacing.sm,
  },
  changeText: {
    flex: 1,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
  },

  footer: {
    textAlign: 'center',
    fontSize: typography.sizes.xs,
    color: colors.textMuted,
  },
});

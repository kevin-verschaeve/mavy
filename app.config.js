// La version vient du journal des versions : ajouter une entrée en tête de
// `changelog.json` suffit à la faire évoluer, et la page « À propos » suit.
const changelog = require('./src/constants/changelog.json');

export default {
  expo: {
    name: 'mavy',
    slug: 'mavy',
    version: changelog[0].version,
    scheme: 'mavy',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'light',
    splash: {
      image: './assets/splash-icon.png',
      resizeMode: 'contain',
      backgroundColor: '#1c1917'
    },
    ios: {
      supportsTablet: true
    },
    android: {
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#1c1917'
      },
      edgeToEdgeEnabled: true,
      package: 'com.keversc.mavy'
    },
    web: {
      favicon: './assets/favicon.png'
    },
    plugins: [
      '@react-native-community/datetimepicker',
      'expo-notifications',
      'expo-background-task',
      'expo-font',
      [
        'react-native-android-widget',
        {
          widgets: [
            {
              name: 'Favorites',
              label: 'Favoris mavy',
              description: 'Enregistrez vos actions favorites en un tap',
              minWidth: '250dp',
              minHeight: '180dp',
              targetCellWidth: 4,
              targetCellHeight: 3,
              resizeMode: 'horizontal|vertical',
              // Les dates relatives (« Aujourd'hui », « Hier »…) sont figées au rendu :
              // sans mise à jour périodique, elles ne vieillissent jamais.
              // Une fois par jour suffit à les faire avancer.
              updatePeriodMillis: 24 * 60 * 60 * 1000
            }
          ]
        }
      ],
      'expo-status-bar',
      // Depuis le SDK 58, R8 est activé par défaut en release. Il retire des
      // constructeurs que WorkManager (expo-background-task) et le chargeur de
      // tâches d'Expo appellent par réflexion : l'app plantait au lancement
      // (NoSuchMethodException sur WorkDatabase_Impl). On le désactive plutôt
      // que d'entretenir des règles ProGuard au cas par cas.
      [
        'expo-build-properties',
        {
          android: {
            enableMinifyInReleaseBuilds: false,
            enableShrinkResourcesInReleaseBuilds: false
          }
        }
      ]
    ],
    extra: {
      eas: {
        projectId: '2dfe9ebf-5f57-43b0-a220-451e647521b3'
      },
      tursoUrl: process.env.TURSO_URL,
      tursoAuthToken: process.env.TURSO_AUTH_TOKEN
    }
  }
};

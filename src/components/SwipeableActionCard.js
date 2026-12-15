import React, { useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  PanResponder,
  TouchableOpacity,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, borderRadius } from '../constants/theme';

// Balayage vers la droite : au-delà de ce seuil, le favori bascule au relâcher.
const FAVORITE_THRESHOLD = 90;
const FAVORITE_MAX = 130;
// Balayage vers la gauche : révèle « Archiver » et « Supprimer ».
const BUTTON_WIDTH = 78;
const OPEN_OFFSET = -BUTTON_WIDTH * 2;
const OPEN_THRESHOLD = 50;

const SPRING = { useNativeDriver: true, friction: 9, tension: 80 };

// Superposition sur toute la carte. Écrit à la main : `StyleSheet.absoluteFillObject`
// n'existe plus dans les versions récentes de React Native.
const FILL = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 };

/**
 * Enveloppe une carte d'action et lui ajoute deux gestes :
 *   – vers la droite : bascule le favori (au relâcher, passé le seuil) ;
 *   – vers la gauche : révèle « Archiver » et « Supprimer ».
 *
 * `onOpen(close)` prévient l'écran qu'une carte est ouverte, pour qu'il referme
 * la précédente : une seule carte ouverte à la fois.
 * Les mêmes opérations sont proposées aux lecteurs d'écran par des actions
 * d'accessibilité, les gestes n'étant pas utilisables avec TalkBack/VoiceOver.
 */
export default function SwipeableActionCard({
  children,
  isFavorite,
  onToggleFavorite,
  onArchive,
  onDelete,
  onOpen,
}) {
  const translateX = useRef(new Animated.Value(0)).current;
  // Position de repos courante : 0 (fermée) ou OPEN_OFFSET (ouverte)
  const restOffset = useRef(0);
  const [isOpen, setIsOpen] = React.useState(false);

  const animateTo = (value, done) => {
    restOffset.current = value;
    setIsOpen(value !== 0);
    Animated.spring(translateX, { toValue: value, ...SPRING }).start(done);
  };

  const close = () => animateTo(0);

  // Les gestionnaires sont recréés par le PanResponder figé au premier rendu :
  // on passe par une ref pour toujours appeler les props à jour.
  const handlers = useRef({});
  handlers.current = { onToggleFavorite, onOpen };

  const panResponder = useRef(
    PanResponder.create({
      // Ne prendre la main que sur un geste nettement horizontal : le défilement
      // vertical de la liste doit rester prioritaire.
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        const next = restOffset.current + g.dx;
        translateX.setValue(Math.max(OPEN_OFFSET - 20, Math.min(next, FAVORITE_MAX)));
      },
      onPanResponderRelease: (_, g) => {
        const position = restOffset.current + g.dx;
        if (position > FAVORITE_THRESHOLD) {
          animateTo(0);
          handlers.current.onToggleFavorite?.();
        } else if (position < -OPEN_THRESHOLD) {
          animateTo(OPEN_OFFSET);
          handlers.current.onOpen?.(close);
        } else {
          animateTo(0);
        }
      },
      onPanResponderTerminate: () => animateTo(0),
    })
  ).current;

  const leftOpacity = translateX.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const rightOpacity = translateX.interpolate({
    inputRange: [-1, 0],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  // L'étoile grossit à l'approche du seuil : le geste annonce qu'il va agir
  const starScale = translateX.interpolate({
    inputRange: [0, FAVORITE_THRESHOLD, FAVORITE_MAX],
    outputRange: [0.6, 1.15, 1.15],
    extrapolate: 'clamp',
  });

  const runAndClose = (fn) => () => {
    close();
    fn?.();
  };

  const accessibilityActions = [
    { name: 'favorite', label: isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris' },
    { name: 'archive', label: 'Archiver' },
    { name: 'delete', label: 'Supprimer' },
  ];

  const onAccessibilityAction = ({ nativeEvent }) => {
    if (nativeEvent.actionName === 'favorite') onToggleFavorite?.();
    if (nativeEvent.actionName === 'archive') onArchive?.();
    if (nativeEvent.actionName === 'delete') onDelete?.();
  };

  return (
    <View
      style={styles.container}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
    >
      {/* Fond révélé vers la droite : favori */}
      <Animated.View style={[styles.leftBackground, { opacity: leftOpacity }]}>
        <Animated.View style={[styles.leftContent, { transform: [{ scale: starScale }] }]}>
          <Ionicons name={isFavorite ? 'star-outline' : 'star'} size={24} color="#451a03" />
          <Text style={styles.leftText}>{isFavorite ? 'Retirer' : 'Favori'}</Text>
        </Animated.View>
      </Animated.View>

      {/* Boutons révélés vers la gauche */}
      <Animated.View style={[styles.rightBackground, { opacity: rightOpacity }]}>
        <TouchableOpacity
          style={[styles.rightButton, styles.archiveButton]}
          onPress={runAndClose(onArchive)}
          accessibilityRole="button"
          accessibilityLabel="Archiver"
        >
          <Ionicons name="archive-outline" size={22} color={colors.textInverse} />
          <Text style={styles.rightText}>Archiver</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.rightButton, styles.deleteButton]}
          onPress={runAndClose(onDelete)}
          accessibilityRole="button"
          accessibilityLabel="Supprimer"
        >
          <Ionicons name="trash-outline" size={22} color={colors.textInverse} />
          <Text style={styles.rightText}>Supprimer</Text>
        </TouchableOpacity>
      </Animated.View>

      <Animated.View
        style={{ transform: [{ translateX }] }}
        {...panResponder.panHandlers}
      >
        {children}
        {/* Carte ouverte : un tap dessus la referme au lieu d'ouvrir l'action */}
        {isOpen && (
          <Pressable
            style={styles.fill}
            onPress={close}
            accessibilityLabel="Refermer"
          />
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: FILL,
  container: {
    marginHorizontal: spacing.xl,
    marginVertical: spacing.xs,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
  },
  leftBackground: {
    ...FILL,
    backgroundColor: '#f59e0b',
    justifyContent: 'center',
    paddingLeft: spacing.lg,
  },
  leftContent: {
    width: 72,
    alignItems: 'center',
  },
  leftText: {
    marginTop: 2,
    fontSize: typography.sizes.xs,
    fontWeight: typography.weights.bold,
    color: '#451a03',
  },
  rightBackground: {
    ...FILL,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    backgroundColor: colors.warmGray100,
  },
  rightButton: {
    width: BUTTON_WIDTH,
    justifyContent: 'center',
    alignItems: 'center',
  },
  archiveButton: {
    backgroundColor: colors.warmGray600,
  },
  deleteButton: {
    backgroundColor: colors.danger,
  },
  rightText: {
    marginTop: 4,
    fontSize: typography.sizes.xs,
    fontWeight: typography.weights.bold,
    color: colors.textInverse,
  },
});

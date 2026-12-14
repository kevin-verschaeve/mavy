import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import { formatRelativeDate } from '../utils/dateUtils';

// Un widget n'a pas de scroll : on borne la liste à ce qui tient dans une taille standard.
export const MAX_WIDGET_FAVORITES = 6;

// Reprend la palette « Clair & calme » de l'app (src/constants/theme.js)
const COLORS = {
  background: '#f7f7f5',
  surface: '#ffffff',
  text: '#18181b',
  muted: '#71717a',
  primary: '#0f766e',
};

export function FavoritesWidget({ favorites, error }) {
  const shown = favorites.slice(0, MAX_WIDGET_FAVORITES);

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: 'column',
        padding: 8,
        backgroundColor: COLORS.background,
        borderRadius: 16,
      }}
      clickAction="OPEN_APP"
    >
      <TextWidget
        text="Favoris"
        style={{ fontSize: 14, fontWeight: 'bold', color: COLORS.text, marginBottom: 4 }}
      />
      {error || shown.length === 0 ? (
        <TextWidget
          text={error ? 'Impossible de charger les favoris' : 'Aucun favori'}
          style={{ fontSize: 12, color: COLORS.muted }}
        />
      ) : (
        shown.map((action) => {
          const configurable = action.is_configurable === 1;
          return (
            <FlexWidget
              key={String(action.id)}
              style={{
                width: 'match_parent',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: 8,
                marginBottom: 4,
                backgroundColor: COLORS.surface,
                borderRadius: 12,
              }}
              clickAction={configurable ? 'OPEN_URI' : 'RECORD_FAVORITE'}
              clickActionData={
                configurable
                  ? { uri: `mavy://add-entry/${action.id}` }
                  : { actionId: Number(action.id) }
              }
            >
              <FlexWidget style={{ flexDirection: 'column' }}>
                <TextWidget
                  text={String(action.name)}
                  style={{ fontSize: 13, fontWeight: 'bold', color: COLORS.text }}
                  maxLines={1}
                  truncate="END"
                />
                <TextWidget
                  text={formatRelativeDate(action.last_entry_at)}
                  style={{ fontSize: 11, color: COLORS.muted }}
                  maxLines={1}
                />
              </FlexWidget>
              <TextWidget
                text="✓"
                style={{ fontSize: 20, fontWeight: 'bold', color: COLORS.primary }}
              />
            </FlexWidget>
          );
        })
      )}
    </FlexWidget>
  );
}

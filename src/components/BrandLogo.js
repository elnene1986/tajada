// BrandLogo — the Tajada mark: a rounded square with a saffron folded
// corner (the "tajada" — a slice taken from the whole).
//
// Geometry is measured from the reference render and is not up for
// improvisation:
//   • corner radius = 9.2% of the side
//   • the fold starts 61% across the top edge and runs 39% down the right
//   • the fold's OUTER corner follows the square's radius — it must never
//     end in a hard point sticking past the rounded silhouette
//
// Both numbers come from FOLD: the wedge is 39% deep, so it necessarily
// starts at 100 − 39 = 61% across. Change one and the other follows.
//
// How the rounding works: the saffron triangle sits INSIDE the rounded
// square, which clips it (overflow: hidden). The previous version instead
// painted a background-colored triangle over the corner to fake the cut,
// which meant the glyph only looked right on a surface matching its `bg`
// prop — every call site relied on the default, so the mark broke on any
// screen with a different background. There is no `bg` prop now; the
// clip needs no knowledge of what is behind it.
//
// Colors come from the theme, so dark mode gives the reversed colorway
// (paper square, brighter gold) for free.
//
// Props:
//   size  — glyph width/height in px (default 56)
//   style — outer spacing (e.g. margin)

import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme';

// Fractions of the side. See the note above before touching these.
export var RADIUS_RATIO = 0.092;
export var FOLD_RATIO = 0.39;

export default function BrandLogo({ style, size }) {
  var { colors } = useTheme();
  var w = size || 56;
  var fold = Math.round(w * FOLD_RATIO);
  var radius = Math.round(w * RADIUS_RATIO);

  return (
    <View
      style={[
        {
          width: w,
          height: w,
          borderRadius: radius,
          backgroundColor: colors.heroText,
          overflow: 'hidden',
        },
        style,
      ]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {/* The fold. A border-triangle pinned to the top-right: its vertices
          land at (w − fold, 0), (w, 0) and (w, fold). The parent's radius
          clips the (w, 0) corner, which is what rounds it. */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          width: 0,
          height: 0,
          borderTopWidth: fold,
          borderTopColor: colors.accent,
          borderLeftWidth: fold,
          borderLeftColor: 'transparent',
        }}
      />
    </View>
  );
}

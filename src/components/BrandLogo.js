// BrandLogo — the Tajada mark: a page with its top-right corner folded
// down, the saffron underside showing. A "tajada" is a slice taken from
// the whole, so the corner is genuinely GONE, not covered up.
//
// Geometry, measured from the reference render and not up for
// improvisation (all fractions of the side):
//   RADIUS 0.092 — the square's corner radius
//   FOLD   0.39  — how far the fold runs down the right edge, which means
//                  it necessarily starts at 1 − 0.39 = 0.61 across the top
//   The flap's inner corner is rounded by the SAME radius as the square,
//   so one number governs every curve in the mark. Its two 45° tips stay
//   sharp — that is what makes it read as folded paper.
//
// Why SVG: the cut corner has to be genuinely transparent so whatever is
// behind shows through. The previous version faked it by painting a
// background-colored triangle over the corner, which meant the glyph only
// looked right on a surface matching its `bg` prop — and every call site
// used the default, so the mark broke on any other background. There is
// no `bg` prop now; nothing here needs to know what is behind it.
//
// Colors come from the theme, so dark mode gives the reversed colorway
// (paper page, brighter gold) for free.
//
// Props:
//   size  — glyph width/height in px (default 56)
//   style — outer spacing (e.g. margin)

import React from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../theme';

export var RADIUS_RATIO = 0.092;
export var FOLD_RATIO = 0.39;

// Drawn in a 207-unit box — the size of the reference render, so the
// numbers below can be checked against it directly — then scaled by the
// viewBox to whatever `size` the caller asks for.
var BOX = 207;
var R = BOX * RADIUS_RATIO;   // 19.04
var F = BOX * FOLD_RATIO;     // 80.73
var AX = BOX - F;             // 126.27 — where the fold meets the top edge

// The page: a rounded square with the top-right corner cut off by the fold
// line. Clockwise from the top-left curve.
var PAGE =
  'M ' + R + ',0' +
  ' L ' + AX + ',0' +
  ' L ' + BOX + ',' + F +
  ' L ' + BOX + ',' + (BOX - R) +
  ' A ' + R + ',' + R + ' 0 0 1 ' + (BOX - R) + ',' + BOX +
  ' L ' + R + ',' + BOX +
  ' A ' + R + ',' + R + ' 0 0 1 0,' + (BOX - R) +
  ' L 0,' + R +
  ' A ' + R + ',' + R + ' 0 0 1 ' + R + ',0 Z';

// The folded-back flap. Sharp where it meets the top and right edges;
// rounded where it turns back into the page.
var FLAP =
  'M ' + AX + ',0' +
  ' L ' + AX + ',' + (F - R) +
  ' Q ' + AX + ',' + F + ' ' + (AX + R) + ',' + F +
  ' L ' + BOX + ',' + F +
  ' Z';

export default function BrandLogo({ style, size }) {
  var { colors } = useTheme();
  var w = size || 56;

  return (
    <View
      style={[{ width: w, height: w }, style]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={w} height={w} viewBox={'0 0 ' + BOX + ' ' + BOX}>
        <Path d={PAGE} fill={colors.heroText} />
        <Path d={FLAP} fill={colors.accent} />
      </Svg>
    </View>
  );
}

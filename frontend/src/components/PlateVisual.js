import React from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { getEmirateConfig } from '../constants/emirates';

/**
 * Authentic UAE physical license plate preview component.
 * Renders emirate-specific visual layout (Abu Dhabi red category bar,
 * Sharjah orange accent, Dubai clean modern white plate, Northern Emirates).
 */
export default function PlateVisual({ emirate, code, number, compact = false }) {
  const cfg = getEmirateConfig(emirate);
  const cleanCode = (code || '').trim().toUpperCase().replace(/^CAT\s+/i, '');
  const cleanNum = (number || '').trim() || '•••••';
  const isPlaceholder = !(number || '').trim();

  if (cfg.id === 'abu dhabi') {
    return (
      <View style={[styles.plateFrame, compact && styles.plateFrameCompact]}>
        <View style={[styles.adRedBand, compact && styles.adRedBandCompact]}>
          <Text style={[styles.adCodeText, compact && styles.adCodeTextCompact]}>
            {cleanCode || '—'}
          </Text>
          <Text style={styles.adUaeLabel}>U.A.E</Text>
          <Text style={styles.adSubLabel}>A.D</Text>
        </View>
        <View style={styles.adRightBody}>
          <Text
            style={[
              styles.mainNumber,
              compact && styles.mainNumberCompact,
              isPlaceholder && styles.placeholderText,
            ]}
            adjustsFontSizeToFit
            numberOfLines={1}
          >
            {cleanNum}
          </Text>
        </View>
      </View>
    );
  }

  if (cfg.id === 'sharjah') {
    return (
      <View style={[styles.plateFrame, compact && styles.plateFrameCompact]}>
        <View style={styles.shjAccentStrip} />
        <View style={styles.standardInner}>
          <View style={styles.leftColumn}>
            <Text style={[styles.shjCode, compact && styles.codeTextCompact]}>
              {cleanCode || 'SHJ'}
            </Text>
            <Text style={styles.tinyUae}>U.A.E</Text>
          </View>
          <View style={styles.centerColumn}>
            <Text style={[styles.emirateSmallHeader, { color: '#C2590B' }]}>SHARJAH</Text>
            <Text
              style={[
                styles.mainNumber,
                compact && styles.mainNumberCompact,
                isPlaceholder && styles.placeholderText,
              ]}
              adjustsFontSizeToFit
              numberOfLines={1}
            >
              {cleanNum}
            </Text>
          </View>
        </View>
      </View>
    );
  }

  // Dubai & Northern Emirates classic modern UAE plate
  return (
    <View style={[styles.plateFrame, compact && styles.plateFrameCompact]}>
      {cfg.id !== 'dubai' && (
        <View style={[styles.topTrimBar, { backgroundColor: cfg.accentColor }]} />
      )}
      <View style={styles.standardInner}>
        <View style={styles.leftColumn}>
          <Text style={[styles.emirateTopLabel, compact && styles.emirateTopLabelCompact]}>
            {cfg.headerText}
          </Text>
          <Text
            style={[
              styles.codeText,
              compact && styles.codeTextCompact,
              !cleanCode && styles.placeholderText,
            ]}
          >
            {cleanCode || 'A'}
          </Text>
        </View>
        <View style={styles.dividerLine} />
        <View style={styles.numberColumn}>
          <Text
            style={[
              styles.mainNumber,
              compact && styles.mainNumberCompact,
              isPlaceholder && styles.placeholderText,
            ]}
            adjustsFontSizeToFit
            numberOfLines={1}
          >
            {cleanNum}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  plateFrame: {
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#1E1E1E',
    minHeight: 72,
    width: '100%',
    maxWidth: '100%',
    flexDirection: 'row',
    overflow: 'hidden',
    alignItems: 'center',
    ...Platform.select({
      web: {
        boxShadow: '0px 3px 6px rgba(0, 0, 0, 0.35)',
      },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.35,
        shadowRadius: 6,
        elevation: 4,
      },
    }),
  },
  plateFrameCompact: {
    minHeight: 58,
    borderRadius: 8,
  },
  topTrimBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
  },
  standardInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  leftColumn: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 64,
    paddingRight: 10,
  },
  emirateTopLabel: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.5,
    color: '#111',
    marginBottom: 1,
  },
  emirateTopLabelCompact: {
    fontSize: 8,
  },
  codeText: {
    fontSize: 26,
    fontWeight: '900',
    color: '#000',
    letterSpacing: 1,
  },
  codeTextCompact: {
    fontSize: 20,
  },
  dividerLine: {
    width: 1.5,
    height: 36,
    backgroundColor: '#D4D4D8',
    marginRight: 12,
  },
  numberColumn: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainNumber: {
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: 3,
    color: '#000',
  },
  mainNumberCompact: {
    fontSize: 26,
    letterSpacing: 2,
  },
  placeholderText: {
    color: '#A1A1AA',
  },

  // Abu Dhabi Red Band
  adRedBand: {
    width: 72,
    alignSelf: 'stretch',
    backgroundColor: '#C8102E',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  adRedBandCompact: {
    width: 58,
  },
  adCodeText: {
    color: '#FFF',
    fontSize: 24,
    fontWeight: '900',
  },
  adCodeTextCompact: {
    fontSize: 19,
  },
  adUaeLabel: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 1,
  },
  adSubLabel: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 1,
  },
  adRightBody: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },

  // Sharjah
  shjAccentStrip: {
    width: 8,
    alignSelf: 'stretch',
    backgroundColor: '#E87722',
  },
  shjCode: {
    fontSize: 22,
    fontWeight: '900',
    color: '#111',
  },
  tinyUae: {
    fontSize: 8,
    fontWeight: '800',
    color: '#555',
    letterSpacing: 1,
  },
  centerColumn: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  emirateSmallHeader: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 2.5,
    marginBottom: 1,
  },
});

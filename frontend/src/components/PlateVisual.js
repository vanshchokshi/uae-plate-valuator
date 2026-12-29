import React, { useRef, useState } from 'react';
import { View, Text, TextInput, StyleSheet, Platform, Pressable } from 'react-native';
import { getEmirateConfig } from '../constants/emirates';

const INPUT_BOX_HEIGHT = 48;

/**
 * Authentic UAE physical license plate component.
 * Guarantees pixel-aligned horizontal symmetry between the code and number boxes
 * across all 7 Emirates in both editable and display-only modes.
 */
export default function PlateVisual({
  emirate,
  code,
  number,
  compact = false,
  editable = false,
  onChangeCode,
  onChangeNumber,
  onSubmit,
}) {
  const cfg = getEmirateConfig(emirate);
  const codeInputRef = useRef(null);
  const numberInputRef = useRef(null);
  const [focusedField, setFocusedField] = useState(null);

  const cleanCode = (code || '').trim().toUpperCase().replace(/^CAT\s+/i, '');
  const cleanNum = (number || '').trim();
  const displayNum = cleanNum || '•••••';
  const isPlaceholder = !cleanNum;

  const handleCodeInput = (text) => {
    if (!onChangeCode) return;
    const formatted =
      cfg.codeType === 'numeric'
        ? text.replace(/[^0-9]/g, '')
        : text.toUpperCase().replace(/[^A-Z]/g, '');
    onChangeCode(formatted);
  };

  const handleNumberInput = (text) => {
    if (!onChangeNumber) return;
    const digitsOnly = text.replace(/[^0-9]/g, '').replace(/^0+/, '');
    onChangeNumber(digitsOnly);
  };

  const frameStyle = [
    styles.plateFrame,
    compact && styles.plateFrameCompact,
    editable && styles.plateFrameEditable,
    editable && focusedField && styles.plateFrameFocused,
  ];

  // --- ABU DHABI PLATE ---
  // Both left red band and right white body share identical top header height & padding
  // so the category box and number box sit on the exact same horizontal line.
  if (cfg.id === 'abu dhabi') {
    return (
      <View style={frameStyle}>
        <Pressable
          style={[styles.adRedBand, compact && styles.adRedBandCompact]}
          onPress={() => editable && codeInputRef.current?.focus()}
        >
          <View style={[styles.topLabelSlot, compact && styles.topLabelSlotCompact]}>
            <Text style={styles.adTopLabel}>U.A.E · A.D</Text>
          </View>
          <View style={[styles.valueSlot, compact && styles.valueSlotCompact]}>
            {editable ? (
              <TextInput
                ref={codeInputRef}
                style={[
                  styles.adCodeInput,
                  focusedField === 'code' && styles.adCodeInputFocused,
                ]}
                value={cleanCode}
                onChangeText={handleCodeInput}
                onFocus={() => setFocusedField('code')}
                onBlur={() => setFocusedField(null)}
                placeholder="1"
                placeholderTextColor="rgba(255,255,255,0.45)"
                keyboardType="numeric"
                maxLength={cfg.maxCodeLength}
                returnKeyType="next"
                onSubmitEditing={() => numberInputRef.current?.focus()}
                autoCorrect={false}
                spellCheck={false}
                accessibilityLabel="Abu Dhabi plate category"
              />
            ) : (
              <Text style={[styles.adCodeText, compact && styles.adCodeTextCompact]}>
                {cleanCode || '—'}
              </Text>
            )}
          </View>
        </Pressable>

        <Pressable
          style={[styles.adRightBody, compact && styles.adRightBodyCompact]}
          onPress={() => editable && numberInputRef.current?.focus()}
        >
          <View style={[styles.topLabelSlot, compact && styles.topLabelSlotCompact]}>
            <Text style={styles.adWhiteTopLabel}>ABU DHABI</Text>
          </View>
          <View style={[styles.valueSlot, compact && styles.valueSlotCompact]}>
            {editable ? (
              <TextInput
                ref={numberInputRef}
                style={[
                  styles.numberInput,
                  focusedField === 'number' && styles.numberInputFocused,
                ]}
                value={cleanNum}
                onChangeText={handleNumberInput}
                onFocus={() => setFocusedField('number')}
                onBlur={() => setFocusedField(null)}
                placeholder="77777"
                placeholderTextColor="#B5B5BD"
                keyboardType="numeric"
                maxLength={5}
                returnKeyType="go"
                onSubmitEditing={() => onSubmit && onSubmit()}
                autoCorrect={false}
                spellCheck={false}
                accessibilityLabel="Plate number"
              />
            ) : (
              <Text
                style={[
                  styles.mainNumber,
                  compact && styles.mainNumberCompact,
                  isPlaceholder && styles.placeholderText,
                ]}
                adjustsFontSizeToFit
                numberOfLines={1}
              >
                {displayNum}
              </Text>
            )}
          </View>
        </Pressable>
      </View>
    );
  }

  // --- DUBAI, SHARJAH & NORTHERN EMIRATES ---
  // Top emirate header row + one unified horizontal row for [Code] | [Number]
  // guaranteeing exact same-line alignment across every screen size.
  const isSharjah = cfg.id === 'sharjah';
  const showTopTrim = cfg.id !== 'dubai' && !isSharjah;
  const codePlaceholder = cfg.codeType === 'numeric' ? '3' : 'A';
  const numberPlaceholder = isSharjah ? '786' : '333';

  return (
    <View style={frameStyle}>
      {isSharjah && <View style={styles.shjAccentStrip} />}
      {showTopTrim && (
        <View style={[styles.topTrimBar, { backgroundColor: cfg.accentColor }]} />
      )}

      <View style={[styles.unifiedBody, compact && styles.unifiedBodyCompact]}>
        {/* Top Emirate Header Strip */}
        <View style={[styles.headerStrip, compact && styles.headerStripCompact]}>
          <Text
            style={[
              styles.emirateHeaderText,
              compact && styles.emirateHeaderTextCompact,
              isSharjah && { color: '#C2590B' },
            ]}
          >
            {cfg.headerText}
          </Text>
          <Text style={styles.uaeTag}>U.A.E</Text>
        </View>

        {/* Single Horizontal Row: Code Box + Divider + Number Box */}
        <View style={styles.alignedInputRow}>
          <Pressable
            style={[styles.codeZone, compact && styles.codeZoneCompact]}
            onPress={() => editable && codeInputRef.current?.focus()}
          >
            {editable ? (
              <TextInput
                ref={codeInputRef}
                style={[
                  styles.codeInput,
                  focusedField === 'code' && styles.codeInputFocused,
                ]}
                value={cleanCode}
                onChangeText={handleCodeInput}
                onFocus={() => setFocusedField('code')}
                onBlur={() => setFocusedField(null)}
                placeholder={codePlaceholder}
                placeholderTextColor="#B5B5BD"
                autoCapitalize="characters"
                keyboardType={cfg.codeType === 'numeric' ? 'numeric' : 'default'}
                maxLength={cfg.maxCodeLength}
                returnKeyType="next"
                onSubmitEditing={() => numberInputRef.current?.focus()}
                autoCorrect={false}
                spellCheck={false}
                accessibilityLabel={`${cfg.label} plate code`}
              />
            ) : (
              <Text
                style={[
                  styles.codeText,
                  compact && styles.codeTextCompact,
                  !cleanCode && styles.placeholderText,
                ]}
              >
                {cleanCode || (isSharjah ? '—' : 'A')}
              </Text>
            )}
          </Pressable>

          <View style={[styles.dividerLine, compact && styles.dividerLineCompact]} />

          <Pressable
            style={styles.numberZone}
            onPress={() => editable && numberInputRef.current?.focus()}
          >
            {editable ? (
              <TextInput
                ref={numberInputRef}
                style={[
                  styles.numberInput,
                  focusedField === 'number' && styles.numberInputFocused,
                ]}
                value={cleanNum}
                onChangeText={handleNumberInput}
                onFocus={() => setFocusedField('number')}
                onBlur={() => setFocusedField(null)}
                placeholder={numberPlaceholder}
                placeholderTextColor="#B5B5BD"
                keyboardType="numeric"
                maxLength={5}
                returnKeyType="go"
                onSubmitEditing={() => onSubmit && onSubmit()}
                autoCorrect={false}
                spellCheck={false}
                accessibilityLabel="Plate number"
              />
            ) : (
              <Text
                style={[
                  styles.mainNumber,
                  compact && styles.mainNumberCompact,
                  isPlaceholder && styles.placeholderText,
                ]}
                adjustsFontSizeToFit
                numberOfLines={1}
              >
                {displayNum}
              </Text>
            )}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  plateFrame: {
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#1E1E1E',
    width: '100%',
    maxWidth: '100%',
    flexDirection: 'row',
    overflow: 'hidden',
    alignItems: 'stretch',
    ...Platform.select({
      web: {
        boxShadow: '0px 3px 8px rgba(0, 0, 0, 0.4)',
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
    borderRadius: 8,
  },
  plateFrameEditable: {
    borderColor: '#3A3A3A',
  },
  plateFrameFocused: {
    borderColor: '#E5A93C',
  },
  topTrimBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    zIndex: 1,
  },
  shjAccentStrip: {
    width: 8,
    backgroundColor: '#E87722',
  },

  // Unified body for Dubai, Sharjah & Northern Emirates
  unifiedBody: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 12,
    minWidth: 0,
  },
  unifiedBodyCompact: {
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 8,
  },
  headerStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: 16,
    marginBottom: 6,
  },
  headerStripCompact: {
    height: 13,
    marginBottom: 4,
  },
  emirateHeaderText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 2,
    color: '#111',
  },
  emirateHeaderTextCompact: {
    fontSize: 8.5,
    letterSpacing: 1.5,
  },
  uaeTag: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: '#6B7280',
  },

  // Single horizontal row keeping code & number on the EXACT same baseline
  alignedInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  codeZone: {
    width: 74,
    height: INPUT_BOX_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeZoneCompact: {
    width: 56,
    height: 34,
  },
  dividerLine: {
    width: 1.5,
    height: 34,
    backgroundColor: '#D4D4D8',
    marginHorizontal: 10,
  },
  dividerLineCompact: {
    height: 24,
    marginHorizontal: 8,
  },
  numberZone: {
    flex: 1,
    minWidth: 0,
    height: INPUT_BOX_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Shared exact-height input boxes
  codeInput: {
    width: '100%',
    height: INPUT_BOX_HEIGHT,
    backgroundColor: '#ECECEF',
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#D4D4D8',
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '900',
    color: '#000',
    paddingHorizontal: 4,
    paddingVertical: 0,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none', boxSizing: 'border-box' } : {}),
  },
  codeInputFocused: {
    backgroundColor: '#FFFBEB',
    borderColor: '#E5A93C',
  },
  numberInput: {
    width: '100%',
    minWidth: 0,
    height: INPUT_BOX_HEIGHT,
    backgroundColor: '#F0F0F3',
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#E2E2E6',
    textAlign: 'center',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 3,
    color: '#000',
    paddingHorizontal: 8,
    paddingVertical: 0,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none', boxSizing: 'border-box' } : {}),
  },
  numberInputFocused: {
    backgroundColor: '#FFFBEB',
    borderColor: '#E5A93C',
  },

  // Display-only typography
  codeText: {
    fontSize: 26,
    fontWeight: '900',
    color: '#000',
    letterSpacing: 1,
  },
  codeTextCompact: {
    fontSize: 20,
  },
  mainNumber: {
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: 3,
    color: '#000',
  },
  mainNumberCompact: {
    fontSize: 24,
    letterSpacing: 2,
  },
  placeholderText: {
    color: '#A1A1AA',
  },

  // Abu Dhabi matching two-column vertical rhythm
  adRedBand: {
    width: 88,
    backgroundColor: '#C8102E',
    paddingTop: 8,
    paddingBottom: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  adRedBandCompact: {
    width: 68,
    paddingTop: 6,
    paddingBottom: 8,
    paddingHorizontal: 6,
  },
  adRightBody: {
    flex: 1,
    minWidth: 0,
    paddingTop: 8,
    paddingBottom: 12,
    paddingHorizontal: 14,
  },
  adRightBodyCompact: {
    paddingTop: 6,
    paddingBottom: 8,
    paddingHorizontal: 10,
  },
  topLabelSlot: {
    height: 16,
    marginBottom: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  topLabelSlotCompact: {
    height: 13,
    marginBottom: 4,
  },
  valueSlot: {
    height: INPUT_BOX_HEIGHT,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  valueSlotCompact: {
    height: 34,
  },
  adTopLabel: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  adWhiteTopLabel: {
    color: '#6B7280',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 2,
  },
  adCodeText: {
    color: '#FFF',
    fontSize: 24,
    fontWeight: '900',
  },
  adCodeTextCompact: {
    fontSize: 19,
  },
  adCodeInput: {
    width: '100%',
    height: INPUT_BOX_HEIGHT,
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
    color: '#FFF',
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '900',
    paddingHorizontal: 4,
    paddingVertical: 0,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none', boxSizing: 'border-box' } : {}),
  },
  adCodeInputFocused: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderColor: '#FDE68A',
  },
});

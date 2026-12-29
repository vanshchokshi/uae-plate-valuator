import React, { useRef, useState } from 'react';
import { View, Text, TextInput, StyleSheet, Platform, Pressable } from 'react-native';
import { getEmirateConfig } from '../constants/emirates';

/**
 * Authentic UAE physical license plate component.
 * Supports display-only mode (for comp cards) and interactive editable mode
 * where users tap directly on the code slot and white number area to type.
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
  if (cfg.id === 'abu dhabi') {
    return (
      <View style={frameStyle}>
        <Pressable
          style={[styles.adRedBand, compact && styles.adRedBandCompact]}
          onPress={() => editable && codeInputRef.current?.focus()}
        >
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
          <Text style={styles.adUaeLabel}>U.A.E</Text>
          <Text style={styles.adSubLabel}>A.D</Text>
        </Pressable>

        <Pressable
          style={styles.adRightBody}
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
        </Pressable>
      </View>
    );
  }

  // --- SHARJAH PLATE ---
  if (cfg.id === 'sharjah') {
    return (
      <View style={frameStyle}>
        <View style={styles.shjAccentStrip} />
        <View style={styles.standardInner}>
          <Pressable
            style={styles.leftColumn}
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
                placeholder="3"
                placeholderTextColor="#B5B5BD"
                keyboardType="numeric"
                maxLength={cfg.maxCodeLength}
                returnKeyType="next"
                onSubmitEditing={() => numberInputRef.current?.focus()}
                autoCorrect={false}
                spellCheck={false}
                accessibilityLabel="Sharjah plate code (optional)"
              />
            ) : (
              <Text style={[styles.shjCode, compact && styles.codeTextCompact]}>
                {cleanCode || 'SHJ'}
              </Text>
            )}
            <Text style={styles.tinyUae}>U.A.E</Text>
          </Pressable>

          <View style={styles.dividerLine} />

          <Pressable
            style={styles.centerColumn}
            onPress={() => editable && numberInputRef.current?.focus()}
          >
            <Text style={[styles.emirateSmallHeader, { color: '#C2590B' }]}>SHARJAH</Text>
            {editable ? (
              <TextInput
                ref={numberInputRef}
                style={[
                  styles.numberInput,
                  styles.shjNumberInput,
                  focusedField === 'number' && styles.numberInputFocused,
                ]}
                value={cleanNum}
                onChangeText={handleNumberInput}
                onFocus={() => setFocusedField('number')}
                onBlur={() => setFocusedField(null)}
                placeholder="786"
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
    );
  }

  // --- DUBAI & NORTHERN EMIRATES PLATE ---
  return (
    <View style={frameStyle}>
      {cfg.id !== 'dubai' && (
        <View style={[styles.topTrimBar, { backgroundColor: cfg.accentColor }]} />
      )}
      <View style={styles.standardInner}>
        <Pressable
          style={styles.leftColumn}
          onPress={() => editable && codeInputRef.current?.focus()}
        >
          <Text style={[styles.emirateTopLabel, compact && styles.emirateTopLabelCompact]}>
            {cfg.headerText}
          </Text>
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
              placeholder="A"
              placeholderTextColor="#B5B5BD"
              autoCapitalize="characters"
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
              {cleanCode || 'A'}
            </Text>
          )}
        </Pressable>

        <View style={styles.dividerLine} />

        <Pressable
          style={styles.numberColumn}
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
              placeholder="333"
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
  );
}

const styles = StyleSheet.create({
  plateFrame: {
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#1E1E1E',
    minHeight: 74,
    width: '100%',
    maxWidth: '100%',
    flexDirection: 'row',
    overflow: 'hidden',
    alignItems: 'center',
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
    minHeight: 58,
    borderRadius: 8,
  },
  plateFrameEditable: {
    minHeight: 88,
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
  },
  standardInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    minWidth: 0,
  },
  leftColumn: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 78,
    paddingRight: 8,
  },
  emirateTopLabel: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.5,
    color: '#111',
    marginBottom: 3,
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
  codeInput: {
    width: 62,
    height: 42,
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
  dividerLine: {
    width: 1.5,
    height: 44,
    backgroundColor: '#D4D4D8',
    marginRight: 10,
  },
  numberColumn: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberInput: {
    width: '100%',
    minWidth: 0,
    height: 54,
    backgroundColor: '#F0F0F3',
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#E2E2E6',
    textAlign: 'center',
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: 3,
    color: '#000',
    paddingHorizontal: 8,
    paddingVertical: 0,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none', boxSizing: 'border-box' } : {}),
  },
  shjNumberInput: {
    height: 44,
    fontSize: 28,
  },
  numberInputFocused: {
    backgroundColor: '#FFFBEB',
    borderColor: '#E5A93C',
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
    width: 78,
    alignSelf: 'stretch',
    backgroundColor: '#C8102E',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 6,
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
  adCodeInput: {
    width: 58,
    height: 38,
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
    color: '#FFF',
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '900',
    paddingHorizontal: 4,
    paddingVertical: 0,
    marginBottom: 3,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none', boxSizing: 'border-box' } : {}),
  },
  adCodeInputFocused: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderColor: '#FDE68A',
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
    paddingVertical: 10,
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
    marginTop: 3,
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
    marginBottom: 3,
  },
});

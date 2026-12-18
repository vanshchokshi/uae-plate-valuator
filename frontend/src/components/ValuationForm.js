import React from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  Platform,
} from 'react-native';
import { EMIRATES_CONFIG, QUICK_EXAMPLES, getEmirateConfig } from '../constants/emirates';
import PlateVisual from './PlateVisual';

export default function ValuationForm({
  selectedEmirate,
  onSelectEmirate,
  valCode,
  onChangeCode,
  valPlate,
  onChangePlate,
  checkLive,
  onToggleLive,
  valLoading,
  valError,
  onSubmit,
  onSelectExample,
}) {
  const cfg = getEmirateConfig(selectedEmirate);

  // Code is optional for Sharjah and for 1-digit Abu Dhabi heritage plates
  const codeOptional =
    cfg.id === 'sharjah' || (cfg.id === 'abu dhabi' && valPlate.trim().length === 1);
  const canSubmit = !valLoading && valPlate.trim().length > 0 && (codeOptional || valCode.trim().length > 0);

  const handleCodeChange = (text) => {
    const formatted =
      cfg.codeType === 'numeric'
        ? text.replace(/[^0-9]/g, '')
        : text.toUpperCase().replace(/[^A-Z]/g, '');
    onChangeCode(formatted);
  };

  const handlePlateChange = (text) => {
    // Numeric only and disallow leading zeros
    const digitsOnly = text.replace(/[^0-9]/g, '').replace(/^0+/, '');
    onChangePlate(digitsOnly);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>VALUATION ENGINE</Text>

      {/* All 7 Emirates Selector */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.emirateTabsScroll}
        style={styles.emirateTabsWrap}
      >
        {EMIRATES_CONFIG.map((em) => {
          const isSelected = em.label.toLowerCase() === selectedEmirate.toLowerCase();
          return (
            <TouchableOpacity
              key={em.id}
              accessibilityRole="button"
              accessibilityLabel={`Select ${em.label}`}
              style={[styles.emirateTab, isSelected && styles.emirateTabActive]}
              onPress={() => onSelectEmirate(em.label)}
            >
              <Text style={[styles.emirateTabText, isSelected && styles.emirateTabTextActive]}>
                {em.label.toUpperCase()}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Live Interactive Physical Plate Preview */}
      <View style={styles.livePreviewBox}>
        <PlateVisual emirate={selectedEmirate} code={valCode} number={valPlate} />
      </View>

      {/* Code & Plate Number Inputs */}
      <View style={styles.inputRow}>
        <View style={styles.codeInputWrap}>
          <TextInput
            style={styles.input}
            placeholder={cfg.codeType === 'numeric' ? (cfg.id === 'sharjah' ? 'CODE (1-4)' : 'CAT (1-50)') : 'CODE (A-Z)'}
            placeholderTextColor="#666"
            value={valCode}
            onChangeText={handleCodeChange}
            autoCapitalize="characters"
            autoCorrect={false}
            spellCheck={false}
            keyboardType={cfg.codeType === 'numeric' ? 'numeric' : 'default'}
            maxLength={cfg.maxCodeLength}
            returnKeyType="next"
            accessibilityLabel="Plate code"
          />
        </View>
        <View style={styles.plateInputWrap}>
          <TextInput
            style={styles.input}
            placeholder="PLATE NO. (786)"
            placeholderTextColor="#666"
            value={valPlate}
            onChangeText={handlePlateChange}
            keyboardType="numeric"
            autoCorrect={false}
            spellCheck={false}
            maxLength={5}
            returnKeyType="go"
            onSubmitEditing={() => canSubmit && onSubmit()}
            accessibilityLabel="Plate number"
          />
        </View>
      </View>

      <Text style={styles.hintText}>{cfg.codeHint}</Text>

      {/* Quick-Try Iconic Plates */}
      <View style={styles.examplesRow}>
        <Text style={styles.examplesLabel}>TRY:</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.examplesScroll}>
          {QUICK_EXAMPLES.map((ex) => (
            <TouchableOpacity
              key={ex.label}
              style={styles.exampleChip}
              onPress={() => onSelectExample(ex)}
              accessibilityRole="button"
              accessibilityLabel={`Try example ${ex.label}`}
            >
              <Text style={styles.exampleChipText}>{ex.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Live Probe Toggle */}
      <TouchableOpacity
        style={[styles.liveToggleRow, checkLive && styles.liveToggleRowActive]}
        onPress={onToggleLive}
        accessibilityRole="switch"
        accessibilityState={{ checked: checkLive }}
      >
        <View style={[styles.liveIndicatorDot, checkLive && styles.liveIndicatorDotActive]} />
        <Text style={[styles.liveToggleText, checkLive && styles.liveToggleTextActive]}>
          {checkLive
            ? 'LIVE CRAWL ON: PROBE EMIRATES AUCTION IF MISSING'
            : 'INSTANT VALUATION (MULTI-SOURCE ARCHIVE + ML)'}
        </Text>
      </TouchableOpacity>

      {/* Submit Button */}
      <TouchableOpacity
        style={[styles.valButton, !canSubmit && styles.valButtonDisabled]}
        onPress={onSubmit}
        disabled={!canSubmit}
        accessibilityRole="button"
        accessibilityLabel="Calculate plate valuation"
      >
        {valLoading ? (
          <ActivityIndicator color="#000" size="small" />
        ) : (
          <Text style={styles.valButtonText}>
            {checkLive ? 'SEARCH LIVE & VALUATE' : 'CALCULATE VALUATION'}
          </Text>
        )}
      </TouchableOpacity>

      {valError ? <Text style={styles.valErrorText}>{valError}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 8,
  },
  sectionTitle: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 12,
  },
  emirateTabsWrap: {
    marginBottom: 14,
  },
  emirateTabsScroll: {
    backgroundColor: '#111',
    borderRadius: 10,
    padding: 4,
    borderWidth: 1,
    borderColor: '#222',
    gap: 4,
  },
  emirateTab: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    alignItems: 'center',
    borderRadius: 8,
  },
  emirateTabActive: {
    backgroundColor: '#E5A93C',
  },
  emirateTabText: {
    color: '#888',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  emirateTabTextActive: {
    color: '#000',
  },
  livePreviewBox: {
    marginBottom: 14,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    gap: 10,
    marginBottom: 6,
  },
  codeInputWrap: {
    flex: 4,
    minWidth: 0,
  },
  plateInputWrap: {
    flex: 6,
    minWidth: 0,
  },
  input: {
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    borderRadius: 10,
    color: '#FFF',
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
    fontWeight: '700',
    width: '100%',
    minWidth: 0,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none', boxSizing: 'border-box' } : {}),
  },
  hintText: {
    color: '#666',
    fontSize: 11,
    marginBottom: 12,
  },
  examplesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  examplesLabel: {
    color: '#666',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    marginRight: 8,
  },
  examplesScroll: {
    gap: 6,
  },
  exampleChip: {
    backgroundColor: '#161616',
    borderWidth: 1,
    borderColor: '#2B2B2B',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  exampleChipText: {
    color: '#D4D4D8',
    fontSize: 10,
    fontWeight: '700',
  },
  liveToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#121212',
    borderWidth: 1,
    borderColor: '#262626',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  liveToggleRowActive: {
    borderColor: '#25D366',
    backgroundColor: '#0F1A12',
  },
  liveIndicatorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#555',
    marginRight: 8,
  },
  liveIndicatorDotActive: {
    backgroundColor: '#25D366',
  },
  liveToggleText: {
    color: '#888',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    flex: 1,
  },
  liveToggleTextActive: {
    color: '#25D366',
  },
  valButton: {
    backgroundColor: '#E5A93C',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 12,
  },
  valButtonDisabled: {
    opacity: 0.45,
  },
  valButtonText: {
    color: '#000',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  valErrorText: {
    color: '#FF453A',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 14,
  },
});

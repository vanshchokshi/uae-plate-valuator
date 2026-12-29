import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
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
  valLoading,
  valError,
  onSubmit,
  onSelectExample,
  onClear,
}) {
  const cfg = getEmirateConfig(selectedEmirate);

  // Code is optional for Sharjah and for 1-digit Abu Dhabi heritage plates
  const codeOptional =
    cfg.id === 'sharjah' || (cfg.id === 'abu dhabi' && valPlate.trim().length === 1);
  const canSubmit =
    !valLoading && valPlate.trim().length > 0 && (codeOptional || valCode.trim().length > 0);
  const hasInput = Boolean(valCode.trim() || valPlate.trim());

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>CHECK PLATE VALUE</Text>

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

      {/* Interactive Editable Physical Plate */}
      <View style={styles.plateInputContainer}>
        <PlateVisual
          emirate={selectedEmirate}
          code={valCode}
          number={valPlate}
          editable
          onChangeCode={onChangeCode}
          onChangeNumber={onChangePlate}
          onSubmit={() => canSubmit && onSubmit()}
        />
      </View>

      <View style={styles.hintRow}>
        <Text style={styles.hintText}>
          Tap the plate to type code & number · {cfg.codeHint}
        </Text>
        {hasInput && onClear && (
          <TouchableOpacity onPress={onClear} accessibilityRole="button">
            <Text style={styles.clearLink}>CLEAR</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Quick-Try Iconic Plates */}
      <View style={styles.examplesRow}>
        <Text style={styles.examplesLabel}>TRY:</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.examplesScroll}
        >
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
          <Text style={styles.valButtonText}>GET VALUATION</Text>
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
  plateInputContainer: {
    marginBottom: 8,
  },
  hintRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  hintText: {
    color: '#777',
    fontSize: 11,
    flex: 1,
  },
  clearLink: {
    color: '#E5A93C',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  examplesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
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
  valButton: {
    backgroundColor: '#E5A93C',
    borderRadius: 10,
    paddingVertical: 15,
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

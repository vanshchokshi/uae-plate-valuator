import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { formatAED } from '../utils/format';

export default function RecentSearches({ items, onSelect, onClear }) {
  if (!items || items.length === 0) return null;

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>RECENT SEARCHES</Text>
        <TouchableOpacity onPress={onClear} accessibilityRole="button" accessibilityLabel="Clear recent searches">
          <Text style={styles.clearText}>CLEAR</Text>
        </TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {items.map((item, idx) => (
          <TouchableOpacity
            key={`${item.plate_display}-${idx}`}
            style={styles.pill}
            onPress={() => onSelect(item)}
            accessibilityRole="button"
            accessibilityLabel={`Re-valuate ${item.plate_display}`}
          >
            <Text style={styles.pillText}>{item.plate_display}</Text>
            <Text style={[styles.pillPrice, !item.price && styles.pillPriceStandard]}>
              {item.price > 0 ? `AED ${formatAED(item.price)}` : 'Standard Issue'}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: 6,
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  title: {
    color: '#777',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  clearText: {
    color: '#666',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  scroll: {
    gap: 8,
  },
  pill: {
    backgroundColor: '#141414',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#282828',
  },
  pillText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
  },
  pillPrice: {
    color: '#E5A93C',
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
  },
  pillPriceStandard: {
    color: '#94A3B8',
  },
});

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import PlateVisual from './PlateVisual';
import { formatAED, parsePlateDisplay } from '../utils/format';

export default function CompCard({ item, onPressComp }) {
  const parsed = parsePlateDisplay(item.plate, item.emirate);
  const displayPrice = item.adjusted_price_aed || item.price_aed;
  const hasAppreciation = item.appreciation_pct > 0 && item.adjusted_price_aed;

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={() => onPressComp && onPressComp(parsed)}
      accessibilityRole="button"
      accessibilityLabel={`Evaluate ${item.plate}`}
    >
      <View style={styles.cardHeader}>
        <View style={styles.badgesLeft}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{item.digit_count} DIGITS</Text>
          </View>
          {item.is_verified && (
            <View style={styles.verifiedBadge}>
              <Text style={styles.verifiedBadgeText}>VERIFIED</Text>
            </View>
          )}
        </View>
        <Text style={styles.sourceText} numberOfLines={1}>
          {item.source}
        </Text>
      </View>

      <View style={styles.plateWrap}>
        <PlateVisual
          emirate={item.emirate || parsed.emirate}
          code={parsed.code}
          number={parsed.number}
          compact
        />
      </View>

      <View style={styles.cardFooter}>
        <View>
          <Text style={styles.dateText}>{item.date}</Text>
          {hasAppreciation && (
            <Text style={styles.origPriceText}>
              Sold AED {formatAED(item.price_aed)} · +{item.appreciation_pct}%
            </Text>
          )}
        </View>
        <View style={styles.priceRight}>
          <Text style={styles.priceText}>
            <Text style={styles.currency}>AED </Text>
            {formatAED(displayPrice)}
          </Text>
          <Text style={styles.tapHint}>TAP TO VALUATE</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#0A0A0A',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1C1C1C',
    padding: 16,
    marginBottom: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  badgesLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  badge: {
    backgroundColor: '#171717',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#2E2E2E',
  },
  badgeText: {
    color: '#E5A93C',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  verifiedBadge: {
    backgroundColor: '#0F1A12',
    paddingVertical: 4,
    paddingHorizontal: 7,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#25D366',
  },
  verifiedBadgeText: {
    color: '#25D366',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  sourceText: {
    color: '#666',
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    flexShrink: 1,
    textAlign: 'right',
  },
  plateWrap: {
    marginBottom: 14,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  dateText: {
    color: '#777',
    fontSize: 12,
    fontWeight: '600',
  },
  origPriceText: {
    color: '#25D366',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
  priceRight: {
    alignItems: 'flex-end',
  },
  priceText: {
    color: '#FFF',
    fontSize: 20,
    fontWeight: '800',
  },
  currency: {
    fontSize: 14,
    color: '#E5A93C',
    fontWeight: '800',
  },
  tapHint: {
    color: '#555',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 2,
  },
});

import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Linking,
  Alert,
  Share,
  Platform,
} from 'react-native';
import { BROKER_WHATSAPP_NUMBER } from '../config';
import { formatAED } from '../utils/format';

// Hide internal system labels so users only see clear, human-friendly plate traits
const isUserFriendlyPattern = (pat) => {
  const lower = (pat || '').toLowerCase();
  return (
    !lower.startsWith('ground truth:') &&
    !lower.includes('exact auction comp') &&
    !lower.includes('indexed for') &&
    !lower.includes('standard baseline')
  );
};

export default function ValuationCard({ result, isMobile }) {
  const [copied, setCopied] = useState(false);

  if (!result) return null;

  const cleanPatterns = (result.patterns || []).filter(isUserFriendlyPattern);
  const hasRange = result.low_estimate_aed > 0 && result.high_estimate_aed > 0;

  const handleOpenWhatsApp = () => {
    const text = `Hello, I would like to inquire about buying/selling plate ${result.plate_display} (Estimated Value: AED ${formatAED(result.fair_market_value_aed)}).`;
    const url = `https://wa.me/${BROKER_WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
    Linking.openURL(url).catch(() => {
      if (Platform.OS === 'web') {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        Alert.alert('WhatsApp Unavailable', 'Unable to open WhatsApp on this device.');
      }
    });
  };

  const handleShareSummary = async () => {
    const summary = [
      `${result.plate_display} — UAE Plate Valuation`,
      `Estimated Value: AED ${formatAED(result.fair_market_value_aed)}`,
      hasRange
        ? `Typical Range: AED ${formatAED(result.low_estimate_aed)} – AED ${formatAED(result.high_estimate_aed)}`
        : null,
      `Quick Cash Sale: AED ${formatAED(result.liquidation_value_aed)}`,
      `Asking Price: AED ${formatAED(result.dealer_ask_aed)}`,
    ]
      .filter(Boolean)
      .join('\n');

    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(summary);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        return;
      } catch {
        // Fall through
      }
    }

    try {
      await Share.share({ message: summary });
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <View style={styles.card}>
      {/* Header Row */}
      <View style={styles.resultHeader}>
        <Text
          style={[styles.resultPlateDisplay, isMobile && { fontSize: 15 }]}
          numberOfLines={1}
        >
          {result.plate_display}
        </Text>
        <View
          style={[
            styles.statusBadge,
            result.matched_verified ? styles.verifiedBadge : styles.estimateBadge,
          ]}
        >
          <Text
            style={[
              styles.statusBadgeText,
              result.matched_verified ? styles.verifiedBadgeText : styles.estimateBadgeText,
            ]}
          >
            {result.matched_verified ? 'VERIFIED SALE' : 'MARKET ESTIMATE'}
          </Text>
        </View>
      </View>

      {result.matched_source && (
        <Text style={styles.sourceLine}>
          Matched verified record from {result.matched_source}
        </Text>
      )}

      {/* Clean Plate Trait Pills */}
      {cleanPatterns.length > 0 && (
        <View style={styles.patternsWrapper}>
          {cleanPatterns.map((pat, idx) => (
            <View key={idx} style={styles.patternPill}>
              <Text style={styles.patternPillText}>{pat}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Primary Hero Valuation */}
      <View style={styles.heroPriceContainer}>
        <Text style={styles.heroPriceLabel}>
          {result.matched_verified ? 'VERIFIED MARKET VALUE' : 'ESTIMATED MARKET VALUE'}
        </Text>
        <Text
          style={[styles.heroPriceValue, isMobile && { fontSize: 28 }]}
          adjustsFontSizeToFit
          numberOfLines={1}
        >
          <Text style={styles.currency}>AED </Text>
          {formatAED(result.fair_market_value_aed)}
        </Text>
        {hasRange && (
          <Text style={styles.rangeText}>
            Typical Range: AED {formatAED(result.low_estimate_aed)} – AED {formatAED(result.high_estimate_aed)}
          </Text>
        )}
      </View>

      {/* Quick Cash vs Asking Price */}
      <View style={styles.financialTiersRow}>
        <View style={styles.tierBox}>
          <Text style={styles.tierLabel}>QUICK CASH SALE</Text>
          <Text style={styles.tierSublabel}>Instant Dealer Buyout</Text>
          <Text
            style={[styles.tierValue, isMobile && { fontSize: 13.5 }]}
            adjustsFontSizeToFit
            numberOfLines={1}
          >
            AED {formatAED(result.liquidation_value_aed)}
          </Text>
        </View>
        <View style={styles.tierBox}>
          <Text style={styles.tierLabel}>ASKING PRICE</Text>
          <Text style={styles.tierSublabel}>Dubizzle / Showroom</Text>
          <Text
            style={[styles.tierValue, isMobile && { fontSize: 13.5 }]}
            adjustsFontSizeToFit
            numberOfLines={1}
          >
            AED {formatAED(result.dealer_ask_aed)}
          </Text>
        </View>
      </View>

      {/* Action Buttons Row */}
      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={styles.shareButton}
          onPress={handleShareSummary}
          accessibilityRole="button"
          accessibilityLabel="Copy or share valuation summary"
        >
          <Text style={styles.shareButtonText}>{copied ? 'COPIED!' : 'SHARE / COPY'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.whatsAppButton}
          onPress={handleOpenWhatsApp}
          accessibilityRole="button"
          accessibilityLabel="Inquire via WhatsApp brokerage"
        >
          <Text style={styles.whatsAppButtonText}>BROKER THIS PLATE</Text>
        </TouchableOpacity>
      </View>

      {/* Similar Sold Plates */}
      {result.comps && result.comps.length > 0 && (
        <View style={styles.miniCompsContainer}>
          <Text style={styles.miniCompsHeader}>SIMILAR SOLD PLATES</Text>
          {result.comps.map((c, i) => (
            <View key={`${c.plate}-${i}`} style={styles.miniCompRow}>
              <View style={styles.miniCompLeft}>
                <View style={styles.miniCompTitleRow}>
                  <Text style={styles.miniCompPlate}>{c.plate}</Text>
                  {c.is_verified && (
                    <View style={styles.verifiedDotBadge}>
                      <Text style={styles.verifiedDotText}>VERIFIED</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.miniCompSubtext}>
                  {c.source} · {c.date}
                </Text>
              </View>
              <View style={styles.miniCompRight}>
                <Text style={styles.miniCompPrice}>
                  AED {formatAED(c.adjusted_price_aed || c.price_aed)}
                </Text>
                {c.appreciation_pct > 0 && (
                  <Text style={styles.miniCompSubtext}>
                    Sold AED {formatAED(c.price_aed)}
                  </Text>
                )}
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#0D0D0D',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#E5A93C',
    padding: 16,
    marginBottom: 20,
  },
  resultHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  resultPlateDisplay: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.5,
    flexShrink: 1,
  },
  statusBadge: {
    borderWidth: 1,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  verifiedBadge: {
    backgroundColor: '#0F1A12',
    borderColor: '#25D366',
  },
  estimateBadge: {
    backgroundColor: '#1A1810',
    borderColor: '#E5A93C',
  },
  statusBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  verifiedBadgeText: {
    color: '#25D366',
  },
  estimateBadgeText: {
    color: '#E5A93C',
  },
  sourceLine: {
    color: '#25D366',
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 10,
  },
  patternsWrapper: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
    marginBottom: 14,
  },
  patternPill: {
    backgroundColor: '#1E1E1E',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2F2F2F',
  },
  patternPillText: {
    color: '#E5A93C',
    fontSize: 10,
    fontWeight: '700',
  },
  heroPriceContainer: {
    alignItems: 'center',
    paddingVertical: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#222',
    marginBottom: 14,
  },
  heroPriceLabel: {
    color: '#888',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 6,
  },
  heroPriceValue: {
    color: '#FFF',
    fontSize: 34,
    fontWeight: '900',
  },
  currency: {
    fontSize: 16,
    color: '#E5A93C',
    fontWeight: '800',
  },
  rangeText: {
    color: '#A1A1AA',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 6,
    textAlign: 'center',
  },
  financialTiersRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  tierBox: {
    flex: 1,
    minWidth: 0,
    backgroundColor: '#141414',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#262626',
  },
  tierLabel: {
    color: '#E5A93C',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  tierSublabel: {
    color: '#777',
    fontSize: 9.5,
    marginTop: 2,
    marginBottom: 6,
  },
  tierValue: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '800',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  shareButton: {
    flex: 0.42,
    minWidth: 0,
    backgroundColor: '#1A1A1A',
    borderWidth: 1,
    borderColor: '#333',
    borderRadius: 10,
    paddingVertical: 13,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareButtonText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  whatsAppButton: {
    flex: 0.58,
    minWidth: 0,
    backgroundColor: '#25D366',
    borderRadius: 10,
    paddingVertical: 13,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  whatsAppButtonText: {
    color: '#000',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  miniCompsContainer: {
    borderTopWidth: 1,
    borderColor: '#222',
    paddingTop: 12,
  },
  miniCompsHeader: {
    color: '#777',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 8,
  },
  miniCompRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderColor: '#181818',
  },
  miniCompLeft: {
    flex: 0.58,
    paddingRight: 8,
  },
  miniCompTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  miniCompRight: {
    flex: 0.42,
    alignItems: 'flex-end',
  },
  miniCompPlate: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  verifiedDotBadge: {
    backgroundColor: '#0F1A12',
    borderWidth: 1,
    borderColor: '#25D366',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  verifiedDotText: {
    color: '#25D366',
    fontSize: 7,
    fontWeight: '800',
  },
  miniCompSubtext: {
    color: '#666',
    fontSize: 9.5,
    marginTop: 2,
  },
  miniCompPrice: {
    color: '#E5A93C',
    fontSize: 12,
    fontWeight: '800',
  },
});

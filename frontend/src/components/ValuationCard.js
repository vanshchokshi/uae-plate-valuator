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

export default function ValuationCard({ result, isMobile, marketYear = 2026 }) {
  const [copied, setCopied] = useState(false);

  if (!result) return null;

  const breakdown = result.breakdown;

  const handleOpenWhatsApp = () => {
    const text = `Hello, I would like to inquire about brokerage/liquidation for plate ${result.plate_display} (Estimated Fair Market Value: AED ${formatAED(result.fair_market_value_aed)}).`;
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
      `Fair Market Value: AED ${formatAED(result.fair_market_value_aed)}`,
      `Instant Liquidation: AED ${formatAED(result.liquidation_value_aed)}`,
      `Marketplace Ask: AED ${formatAED(result.dealer_ask_aed)}`,
      `Confidence: ${Math.round(result.confidence_score * 100)}%`,
    ].join('\n');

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
          style={[styles.resultPlateDisplay, isMobile && { fontSize: 14, flex: 1, marginRight: 6 }]}
          numberOfLines={1}
        >
          {result.plate_display}
        </Text>
        <View style={styles.headerBadgesRow}>
          <View style={styles.confidenceBadge}>
            <Text style={styles.confidenceText}>
              {Math.round(result.confidence_score * 100)}% CONFIDENCE
            </Text>
          </View>
          {result.ml_enhanced && (
            <View style={styles.mlBadge}>
              <Text style={styles.mlBadgeText}>ML TUNED</Text>
            </View>
          )}
        </View>
      </View>

      {result.matched_source && (
        <View style={styles.sourceMatchBadge}>
          <Text style={styles.sourceMatchBadgeText}>
            VERIFIED GROUND TRUTH: {result.matched_source.toUpperCase()}
          </Text>
        </View>
      )}

      {/* Pattern Tags */}
      <View style={styles.patternsWrapper}>
        {result.patterns.map((pat, idx) => (
          <View key={idx} style={styles.patternPill}>
            <Text style={styles.patternPillText}>{pat}</Text>
          </View>
        ))}
      </View>

      {/* Primary Hero Valuation */}
      <View style={styles.heroPriceContainer}>
        <Text style={styles.heroPriceLabel}>
          FAIR MARKET VALUE {result.appreciation_adjusted ? `(${marketYear} INDEXED)` : ''}
        </Text>
        <Text
          style={[styles.heroPriceValue, isMobile && { fontSize: 28 }]}
          adjustsFontSizeToFit
          numberOfLines={1}
        >
          <Text style={styles.currency}>AED </Text>
          {formatAED(result.fair_market_value_aed)}
        </Text>
        <Text style={styles.fairValueExplainer}>
          Target Transaction Settlement (Filters Speculative Listing Markups)
        </Text>
      </View>

      {/* Liquidation vs Marketplace Ask */}
      <View style={styles.financialTiersRow}>
        <View style={styles.tierBox}>
          <Text style={styles.tierLabel}>INSTANT LIQUIDATION</Text>
          <Text style={styles.tierSublabel}>Cash Buyout (-22%)</Text>
          <Text
            style={[styles.tierValue, isMobile && { fontSize: 13.5 }]}
            adjustsFontSizeToFit
            numberOfLines={1}
          >
            AED {formatAED(result.liquidation_value_aed)}
          </Text>
        </View>
        <View style={[styles.tierBox, styles.tierBoxRight]}>
          <Text style={styles.tierLabel}>MARKETPLACE ASKING</Text>
          <Text style={styles.tierSublabel}>Showroom / List (+25%)</Text>
          <Text
            style={[styles.tierValue, isMobile && { fontSize: 13.5 }]}
            adjustsFontSizeToFit
            numberOfLines={1}
          >
            AED {formatAED(result.dealer_ask_aed)}
          </Text>
        </View>
      </View>

      {/* Transparent Factor Breakdown */}
      {breakdown && (
        <View style={styles.breakdownBox}>
          <Text style={styles.breakdownTitle}>VALUATION FACTOR BREAKDOWN</Text>
          <View style={styles.breakdownGrid}>
            <View style={styles.breakdownCell}>
              <Text style={styles.breakdownLabel}>BASE ({result.digit_count}D)</Text>
              <Text style={styles.breakdownValue}>AED {formatAED(breakdown.base_value_aed)}</Text>
            </View>
            <View style={styles.breakdownCell}>
              <Text style={styles.breakdownLabel}>EMIRATE</Text>
              <Text style={styles.breakdownValue}>{breakdown.emirate_multiplier}x</Text>
            </View>
            <View style={styles.breakdownCell}>
              <Text style={styles.breakdownLabel}>CODE TIER</Text>
              <Text style={styles.breakdownValue}>{breakdown.code_multiplier}x</Text>
            </View>
            <View style={styles.breakdownCell}>
              <Text style={styles.breakdownLabel}>PATTERN</Text>
              <Text style={styles.breakdownValue}>{breakdown.pattern_multiplier}x</Text>
            </View>
            <View style={styles.breakdownCell}>
              <Text style={styles.breakdownLabel}>ML RESIDUAL</Text>
              <Text
                style={[
                  styles.breakdownValue,
                  result.ml_enhanced && { color: '#60A5FA' },
                ]}
              >
                {result.ml_enhanced
                  ? `${breakdown.ml_adjustment_pct >= 0 ? '+' : ''}${breakdown.ml_adjustment_pct}%`
                  : 'Exact Comp'}
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* Fair Pricing Intelligence */}
      <View style={styles.marketInsightBox}>
        <Text style={styles.marketInsightTitle}>FAIR PRICING INTELLIGENCE</Text>
        <Text style={styles.marketInsightText}>
          Secondary marketplace listings typically carry an unnegotiated +20% to +35% seller markup.
          Fair Market Value reflects where verified UAE auction and dealer transactions actually clear.
        </Text>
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

      {/* Nearest Comps */}
      {result.comps && result.comps.length > 0 && (
        <View style={styles.miniCompsContainer}>
          <Text style={styles.miniCompsHeader}>
            NEAREST BENCHMARK COMPS ({marketYear} INDEXED)
          </Text>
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
                  {c.source} ({c.date})
                </Text>
              </View>
              <View style={styles.miniCompRight}>
                <Text style={styles.miniCompPrice}>
                  AED {formatAED(c.adjusted_price_aed || c.price_aed)}
                </Text>
                {c.appreciation_pct > 0 && (
                  <Text style={styles.miniCompAppreciation}>
                    +{c.appreciation_pct}% since {c.sale_year}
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
    marginBottom: 12,
  },
  resultPlateDisplay: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.5,
    flexShrink: 1,
  },
  headerBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  confidenceBadge: {
    backgroundColor: '#1A1810',
    borderColor: '#E5A93C',
    borderWidth: 1,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  confidenceText: {
    color: '#E5A93C',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  mlBadge: {
    backgroundColor: '#0F1A2A',
    borderColor: '#3B82F6',
    borderWidth: 1,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  mlBadgeText: {
    color: '#60A5FA',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  sourceMatchBadge: {
    backgroundColor: '#0F1A12',
    borderWidth: 1,
    borderColor: '#25D366',
    borderRadius: 6,
    paddingVertical: 5,
    paddingHorizontal: 10,
    marginBottom: 12,
    alignSelf: 'flex-start',
  },
  sourceMatchBadgeText: {
    color: '#25D366',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  patternsWrapper: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 16,
  },
  patternPill: {
    backgroundColor: '#222',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#333',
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
    marginBottom: 16,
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
  fairValueExplainer: {
    color: '#8E8E93',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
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
    padding: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#262626',
  },
  tierBoxRight: {},
  tierLabel: {
    color: '#E5A93C',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  tierSublabel: {
    color: '#666',
    fontSize: 9,
    marginTop: 2,
    marginBottom: 6,
  },
  tierValue: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '800',
  },
  breakdownBox: {
    backgroundColor: '#121212',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#242424',
    padding: 12,
    marginBottom: 14,
  },
  breakdownTitle: {
    color: '#888',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 10,
  },
  breakdownGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  breakdownCell: {
    backgroundColor: '#1A1A1A',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    minWidth: 92,
    flexGrow: 1,
  },
  breakdownLabel: {
    color: '#777',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  breakdownValue: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 2,
  },
  marketInsightBox: {
    backgroundColor: '#121212',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#262626',
    padding: 12,
    marginBottom: 14,
  },
  marketInsightTitle: {
    color: '#E5A93C',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
    marginBottom: 4,
  },
  marketInsightText: {
    color: '#999',
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '500',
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
    fontSize: 9,
    marginTop: 2,
  },
  miniCompPrice: {
    color: '#E5A93C',
    fontSize: 12,
    fontWeight: '800',
  },
  miniCompAppreciation: {
    color: '#25D366',
    fontSize: 9,
    fontWeight: '700',
    marginTop: 1,
  },
});

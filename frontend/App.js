import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Image,
  FlatList,
  ActivityIndicator,
  StatusBar,
  RefreshControl,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { SafeAreaView, SafeAreaProvider } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { evaluatePlateAPI, fetchCompsAPI, fetchHealthAPI } from './src/api';
import ValuationForm from './src/components/ValuationForm';
import ValuationCard from './src/components/ValuationCard';
import CompCard from './src/components/CompCard';
import RecentSearches from './src/components/RecentSearches';

const RECENT_SEARCHES_KEY = '@uae_plate_recent_searches_v2';
const COMPS_CACHE_PREFIX = '@uae_plate_comps_cache_v1_';
const DIGIT_FILTERS = [null, 1, 2, 3, 4, 5];

export default function App() {
  const { width } = useWindowDimensions();
  const isMobile = width < 600;
  const flatListRef = useRef(null);

  // Market health & metadata
  const [engineMeta, setEngineMeta] = useState({
    compsCount: null,
    verifiedCount: null,
    marketYear: new Date().getFullYear(),
    online: true,
  });

  // Valuation form state
  const [selectedEmirate, setSelectedEmirate] = useState('Dubai');
  const [valCode, setValCode] = useState('');
  const [valPlate, setValPlate] = useState('');
  const [checkLive, setCheckLive] = useState(false);
  const [valuationResult, setValuationResult] = useState(null);
  const [valLoading, setValLoading] = useState(false);
  const [valError, setValError] = useState('');
  const [recentSearches, setRecentSearches] = useState([]);

  // Comps feed & filter state
  const [plates, setPlates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [usingCache, setUsingCache] = useState(false);
  const [digitFilter, setDigitFilter] = useState(null);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [compSearch, setCompSearch] = useState('');

  // Load recent searches & backend health ONCE on mount
  useEffect(() => {
    const controller = new AbortController();

    (async () => {
      try {
        const stored = await AsyncStorage.getItem(RECENT_SEARCHES_KEY);
        if (stored) {
          setRecentSearches(JSON.parse(stored));
        }
      } catch (e) {
        console.warn('Failed to load recent searches', e);
      }
    })();

    (async () => {
      try {
        const health = await fetchHealthAPI({ signal: controller.signal });
        setEngineMeta({
          compsCount: health.comps_in_db ?? null,
          verifiedCount: health.verified_comps_in_db ?? null,
          marketYear: health.current_market_year || new Date().getFullYear(),
          online: true,
        });
      } catch {
        // Ignore abort / offline errors here; fetchComps handles offline UI
      }
    })();

    return () => controller.abort();
  }, []);

  const loadComps = useCallback(
    async ({ signal, isRefresh = false } = {}) => {
      const cacheKey = `${COMPS_CACHE_PREFIX}${selectedEmirate.toLowerCase()}`;
      if (!isRefresh) setLoading(true);

      try {
        const json = await fetchCompsAPI({
          emirate: selectedEmirate,
          digitCount: digitFilter,
          search: compSearch,
          verifiedOnly,
          limit: 50,
          signal,
        });

        const records = json.data || [];
        setPlates(records);
        setErrorMsg('');
        setUsingCache(false);

        // Cache unfiltered emirate comps for genuine offline fallback
        if (!digitFilter && !compSearch && !verifiedOnly) {
          AsyncStorage.setItem(cacheKey, JSON.stringify(records)).catch(() => {});
        }
      } catch (err) {
        if (err.name === 'AbortError') return;

        // Fall back to real AsyncStorage cache if available
        try {
          const cached = await AsyncStorage.getItem(cacheKey);
          if (cached) {
            const parsed = JSON.parse(cached);
            setPlates(parsed);
            setUsingCache(true);
            setErrorMsg('Offline mode: showing cached auction comps.');
            return;
          }
        } catch {
          // Cache unreadable
        }

        setPlates([]);
        setUsingCache(false);
        setErrorMsg('Could not connect to backend valuation engine. Please ensure the API is running.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [selectedEmirate, digitFilter, compSearch, verifiedOnly]
  );

  // Fetch comps with AbortController whenever emirate or filters change
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      loadComps({ signal: controller.signal });
    }, compSearch ? 200 : 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loadComps, compSearch]);

  const saveRecentSearch = (newEntry) => {
    setRecentSearches((prev) => {
      const filtered = prev.filter((item) => item.plate_display !== newEntry.plate_display);
      const updated = [newEntry, ...filtered].slice(0, 6);
      AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    AsyncStorage.removeItem(RECENT_SEARCHES_KEY).catch(() => {});
  };

  const runValuation = async (overrideEmirate, overrideCode, overridePlate) => {
    const activeEmirate = overrideEmirate ?? selectedEmirate;
    const activeCode = (overrideCode !== undefined ? overrideCode : valCode).trim();
    const activePlate = (overridePlate !== undefined ? overridePlate : valPlate).trim();

    if (!activePlate) return;

    setValLoading(true);
    setValError('');
    setValuationResult(null);

    try {
      const json = await evaluatePlateAPI({
        emirate: activeEmirate,
        code: activeCode,
        number: activePlate,
        checkLive,
      });

      setValuationResult(json);

      saveRecentSearch({
        emirate: activeEmirate,
        code: activeCode,
        number: activePlate,
        plate_display: json.plate_display,
        price: json.fair_market_value_aed,
      });
    } catch (err) {
      setValError(
        err.message || 'Valuation service unreachable. Please ensure the backend is running.'
      );
    } finally {
      setValLoading(false);
    }
  };

  const handleSelectEmirate = (em) => {
    setSelectedEmirate(em);
    setValCode('');
    setValuationResult(null);
    setValError('');
    setDigitFilter(null);
    setCompSearch('');
  };

  const handleSelectQuickExample = (ex) => {
    setSelectedEmirate(ex.emirate);
    setValCode(ex.code);
    setValPlate(ex.number);
    runValuation(ex.emirate, ex.code, ex.number);
  };

  const handleSelectRecent = (item) => {
    setSelectedEmirate(item.emirate);
    setValCode(item.code);
    setValPlate(item.number);
    runValuation(item.emirate, item.code, item.number);
  };

  const handlePressCompCard = (parsed) => {
    setSelectedEmirate(parsed.emirate);
    setValCode(parsed.code);
    setValPlate(parsed.number);
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    runValuation(parsed.emirate, parsed.code, parsed.number);
  };

  const handleRefresh = () => {
    setRefreshing(true);
    loadComps({ isRefresh: true });
  };

  const listHeader = (
    <View>
      <ValuationForm
        selectedEmirate={selectedEmirate}
        onSelectEmirate={handleSelectEmirate}
        valCode={valCode}
        onChangeCode={setValCode}
        valPlate={valPlate}
        onChangePlate={setValPlate}
        checkLive={checkLive}
        onToggleLive={() => setCheckLive((v) => !v)}
        valLoading={valLoading}
        valError={valError}
        onSubmit={() => runValuation()}
        onSelectExample={handleSelectQuickExample}
      />

      <ValuationCard
        result={valuationResult}
        isMobile={isMobile}
        marketYear={engineMeta.marketYear}
      />

      <RecentSearches
        items={recentSearches}
        onSelect={handleSelectRecent}
        onClear={clearRecentSearches}
      />

      {/* Comps Feed Header & Interactive Filter Controls */}
      <View style={styles.feedHeaderBlock}>
        <Text style={styles.sectionTitle}>
          {selectedEmirate.toUpperCase()} AUCTION COMPS ({plates.length})
        </Text>

        {usingCache && (
          <View style={styles.offlineBanner}>
            <Text style={styles.offlineBannerText}>{errorMsg}</Text>
          </View>
        )}

        <View style={styles.filterRow}>
          <View style={styles.digitPills}>
            {DIGIT_FILTERS.map((d) => {
              const active = digitFilter === d;
              return (
                <TouchableOpacity
                  key={d === null ? 'all' : String(d)}
                  style={[styles.filterPill, active && styles.filterPillActive]}
                  onPress={() => setDigitFilter(d)}
                >
                  <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                    {d === null ? 'ALL' : `${d}D`}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            style={[styles.verifiedToggle, verifiedOnly && styles.verifiedToggleActive]}
            onPress={() => setVerifiedOnly((v) => !v)}
          >
            <Text style={[styles.verifiedToggleText, verifiedOnly && styles.verifiedToggleTextActive]}>
              VERIFIED ONLY
            </Text>
          </TouchableOpacity>
        </View>

        <TextInput
          style={styles.searchInput}
          placeholder={`Filter ${selectedEmirate} plates (e.g. 777, AA, 1971)...`}
          placeholderTextColor="#555"
          value={compSearch}
          onChangeText={setCompSearch}
          autoCapitalize="characters"
          autoCorrect={false}
          accessibilityLabel="Search comparable plates"
        />
      </View>
    </View>
  );

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#000" />

        {/* Brand Header */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={[styles.logoFrame, isMobile && styles.logoFrameMobile]}>
              <Image
                source={require('./assets/logo.png')}
                style={[styles.logoImage, isMobile && styles.logoImageMobile]}
                resizeMode="contain"
                accessibilityLabel="UAE Plate Valuator emblem"
              />
            </View>
            <View style={styles.brandTextGroup}>
              <Text style={[styles.logo, isMobile && styles.logoMobile]} numberOfLines={1}>
                UAE PLATE <Text style={styles.logoGold}>VALUATOR</Text>
              </Text>
              <Text style={[styles.subtitle, isMobile && styles.subtitleMobile]} numberOfLines={1}>
                MARKET INTELLIGENCE & FAIR PRICING
              </Text>
            </View>
          </View>
          {engineMeta.compsCount !== null && (
            <View style={styles.statusPill}>
              <View style={styles.statusDot} />
              <Text style={styles.statusText} numberOfLines={1}>
                {engineMeta.compsCount} LOTS · {engineMeta.verifiedCount} VERIFIED · {engineMeta.marketYear} INDEXED
              </Text>
            </View>
          )}
        </View>

        <KeyboardAvoidingView
          style={styles.flexOne}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {errorMsg && plates.length === 0 && !loading ? (
            <View style={styles.errorContainer}>
              <Text style={styles.errorText}>{errorMsg}</Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={() => loadComps()}
                accessibilityRole="button"
              >
                <Text style={styles.retryText}>RETRY CONNECTION</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <FlatList
              ref={flatListRef}
              data={plates}
              keyExtractor={(item, index) => (item.id ? `comp-${item.id}` : `comp-${index}`)}
              renderItem={({ item }) => (
                <CompCard item={item} onPressComp={handlePressCompCard} />
              )}
              ListHeaderComponent={listHeader}
              ListEmptyComponent={
                loading ? (
                  <View style={styles.emptyContainer}>
                    <ActivityIndicator size="large" color="#E5A93C" />
                  </View>
                ) : (
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>
                      No comparable auction records match the current filters for {selectedEmirate}.
                    </Text>
                  </View>
                )
              }
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={handleRefresh}
                  tintColor="#E5A93C"
                  colors={['#E5A93C']}
                />
              }
            />
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flexOne: { flex: 1 },
  container: {
    flex: 1,
    backgroundColor: '#000',
    ...(Platform.OS === 'web' ? { minHeight: '100dvh', overflowX: 'hidden', width: '100%' } : {}),
  },
  header: {
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 14,
    paddingHorizontal: 14,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '100%',
    gap: 10,
  },
  logoFrame: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(229, 169, 60, 0.45)',
    backgroundColor: '#050505',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  logoFrameMobile: {
    width: 40,
    height: 40,
    borderRadius: 10,
  },
  logoImage: {
    width: 46,
    height: 46,
  },
  logoImageMobile: {
    width: 38,
    height: 38,
  },
  brandTextGroup: {
    alignItems: 'flex-start',
    flexShrink: 1,
    minWidth: 0,
  },
  logo: { fontSize: 19, fontWeight: '900', color: '#FFF', letterSpacing: 1.8 },
  logoMobile: { fontSize: 16, letterSpacing: 1.2 },
  logoGold: { color: '#E5A93C' },
  subtitle: {
    fontSize: 9.5,
    color: '#9A8455',
    letterSpacing: 1.8,
    marginTop: 3,
    fontWeight: '700',
  },
  subtitleMobile: {
    fontSize: 8.5,
    letterSpacing: 1.2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111',
    borderWidth: 1,
    borderColor: '#222',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 8,
    gap: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#25D366',
  },
  statusText: {
    color: '#888',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 60,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  sectionTitle: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 10,
  },
  feedHeaderBlock: {
    marginTop: 18,
    marginBottom: 14,
  },
  offlineBanner: {
    backgroundColor: '#1F160A',
    borderWidth: 1,
    borderColor: '#E5A93C',
    borderRadius: 8,
    padding: 8,
    marginBottom: 10,
  },
  offlineBannerText: {
    color: '#E5A93C',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  filterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  digitPills: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  filterPill: {
    backgroundColor: '#121212',
    borderWidth: 1,
    borderColor: '#262626',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  filterPillActive: {
    backgroundColor: '#E5A93C',
    borderColor: '#E5A93C',
  },
  filterPillText: {
    color: '#888',
    fontSize: 10,
    fontWeight: '800',
  },
  filterPillTextActive: {
    color: '#000',
  },
  verifiedToggle: {
    backgroundColor: '#121212',
    borderWidth: 1,
    borderColor: '#262626',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  verifiedToggleActive: {
    backgroundColor: '#0F1A12',
    borderColor: '#25D366',
  },
  verifiedToggleText: {
    color: '#777',
    fontSize: 10,
    fontWeight: '800',
  },
  verifiedToggleTextActive: {
    color: '#25D366',
  },
  searchInput: {
    backgroundColor: '#111',
    borderWidth: 1,
    borderColor: '#242424',
    borderRadius: 10,
    color: '#FFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    fontWeight: '600',
    width: '100%',
    minWidth: 0,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none', boxSizing: 'border-box' } : {}),
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  errorText: {
    color: '#FF453A',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 16,
  },
  retryButton: {
    backgroundColor: '#1A1A1A',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#333',
  },
  retryText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  emptyContainer: {
    alignItems: 'center',
    marginTop: 28,
    paddingHorizontal: 16,
  },
  emptyText: {
    color: '#666',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
});

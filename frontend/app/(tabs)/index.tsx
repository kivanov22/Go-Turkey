import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator,
  RefreshControl, Dimensions,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/src/api';
import { colors, spacing, radius } from '@/src/theme';
import { useI18n } from '@/src/i18n';
import { getCurrentLocation, distanceKm, Coords } from '@/src/utils/location';
import { localized } from '@/src/utils/localized';
import { WEATHER_CITIES } from '@/src/utils/weatherCities';
import { Modal } from 'react-native';

const { width } = Dimensions.get('window');
const CARD_W = (width - spacing.lg * 2 - spacing.md) / 2;

type Place = {
  place_id: string; name: string; category: string; city: string;
  image: string; description: string; avg_rating?: number; price_level?: string;
  latitude: number; longitude: number;
};

const CATS = [
  { key: 'all', icon: 'sparkles-outline' },
  { key: 'attraction', icon: 'camera-outline', labelKey: 'places' },
  { key: 'hotel', icon: 'bed-outline', labelKey: 'hotels' },
  { key: 'restaurant', icon: 'restaurant-outline', labelKey: 'restaurants' },
];

export default function Discover() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t, lang } = useI18n();
  const [places, setPlaces] = useState<Place[]>([]);
  const [cat, setCat] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [weather, setWeather] = useState<any>(null);
  const [near, setNear] = useState(false);
  const [coords, setCoords] = useState<Coords | null>(null);
  const [weatherCity, setWeatherCity] = useState<any>(WEATHER_CITIES[0]);
  const [weatherPickerOpen, setWeatherPickerOpen] = useState(false);

  const load = useCallback(async (c: string) => {
    try {
      setLoading(true);
      const data = await api.places(c === 'all' ? undefined : c);
      setPlaces(data);
    } catch (e) { console.warn(e); } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(cat); }, [cat, load]);

  useEffect(() => {
    setWeather(null);
    api.weather(weatherCity.latitude, weatherCity.longitude).then(setWeather).catch(() => {});
  }, [weatherCity]);

  const useMyLocationForWeather = async () => {
    const c = await getCurrentLocation();
    if (!c) return;
    setWeatherCity({ key: 'me', latitude: c.latitude, longitude: c.longitude,
      name: { en: 'My location', tr: 'Konumum', bg: 'Моето място', ru: 'Моё место' } });
    setWeatherPickerOpen(false);
  };

  const toggleNear = async () => {
    if (near) { setNear(false); return; }
    const c = await getCurrentLocation();
    if (!c) {
      setNear(false);
      return;
    }
    setCoords(c);
    setNear(true);
  };

  const sorted = useMemo(() => {
    if (!near || !coords) return places;
    return [...places]
      .map((p) => ({ ...p, _d: distanceKm(coords, { latitude: p.latitude, longitude: p.longitude }) }))
      .sort((a, b) => a._d - b._d);
  }, [near, coords, places]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load(cat);
    setRefreshing(false);
  };

  const featured = sorted[0];
  const rest = sorted.slice(1);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable
          style={[styles.fabPlus, { top: insets.top + spacing.sm }]}
          onPress={() => router.push('/suggest')}
          testID="discover-suggest-button"
        >
          <Ionicons name="add" size={22} color={colors.onBrandPrimary} />
        </Pressable>
        <View style={styles.titleBlock}>
          <Text style={styles.eyebrow}>{t('app_name').toUpperCase()}</Text>
          <Text style={styles.title} testID="discover-title">{t('explore_turkey')}</Text>
        </View>
        {weather?.current && (
          <Pressable
            style={styles.weatherChip}
            onPress={() => setWeatherPickerOpen(true)}
            testID="weather-chip"
          >
            <Ionicons name="partly-sunny" size={16} color={colors.warning} />
            <Text style={styles.weatherText}>
              {Math.round(weather.current.temperature_2m)}°C · {weatherCity.name[lang] || weatherCity.name.en}
            </Text>
            <Ionicons name="chevron-down" size={12} color={colors.muted} />
          </Pressable>
        )}
      </View>

      <View style={styles.chipsWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          <Pressable
            testID="near-me-chip"
            onPress={toggleNear}
            style={[styles.chip, near && styles.chipActive]}
          >
            <Ionicons
              name={near ? 'navigate' : 'navigate-outline'}
              size={14}
              color={near ? colors.onBrandPrimary : colors.onSurface}
            />
            <Text style={[styles.chipText, near && styles.chipTextActive]}>{t('near_me')}</Text>
          </Pressable>
          {CATS.map((c) => {
            const active = cat === c.key;
            return (
              <Pressable
                key={c.key}
                testID={`category-chip-${c.key}`}
                onPress={() => setCat(c.key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Ionicons name={c.icon as any} size={15} color={active ? colors.onBrandPrimary : colors.onSurface} />
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {t(c.labelKey || c.key)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}
      >
        {loading && places.length === 0 ? (
          <ActivityIndicator color={colors.brand} style={{ marginTop: spacing.xxl }} />
        ) : (
          <>
            {featured && (
              <Pressable
                onPress={() => router.push(`/place/${featured.place_id}`)}
                style={styles.featured}
                testID={`place-card-featured-${featured.place_id}`}
              >
                <Image source={featured.image} style={StyleSheet.absoluteFillObject} contentFit="cover" />
                <LinearGradient
                  colors={['transparent', 'rgba(38,36,35,0.4)', 'rgba(38,36,35,0.9)']}
                  style={StyleSheet.absoluteFillObject}
                />
                <View style={styles.featuredOverlay}>
                  <View style={styles.featuredBadge}>
                    <Text style={styles.featuredBadgeText}>{t('featured').toUpperCase()}</Text>
                  </View>
                  <Text style={styles.featuredTitle}>{featured.name}</Text>
                  <View style={styles.featuredMetaRow}>
                    <Ionicons name="location-outline" size={14} color="#fff" />
                    <Text style={styles.featuredMeta}>{localized(featured, lang, 'city')}</Text>
                    {near && coords && (
                      <Text style={styles.featuredMeta}>
                        {' · '}
                        {distanceKm(coords, { latitude: featured.latitude, longitude: featured.longitude }).toFixed(1)} {t('km_away')}
                      </Text>
                    )}
                    {!!featured.avg_rating && (
                      <>
                        <Text style={styles.dot}> · </Text>
                        <Ionicons name="star" size={14} color={colors.warning} />
                        <Text style={styles.featuredMeta}>{featured.avg_rating.toFixed(1)}</Text>
                      </>
                    )}
                  </View>
                </View>
              </Pressable>
            )}

            <Text style={styles.sectionTitle}>{near ? t('near_me') : t('popular_nearby')}</Text>
            <View style={styles.grid}>
              {rest.map((p: any) => (
                <Pressable
                  key={p.place_id}
                  onPress={() => router.push(`/place/${p.place_id}`)}
                  style={styles.card}
                  testID={`place-card-${p.place_id}`}
                >
                  <Image source={p.image} style={styles.cardImage} contentFit="cover" />
                  <View style={styles.cardBody}>
                    <Text numberOfLines={1} style={styles.cardTitle}>{p.name}</Text>
                    <View style={styles.cardMetaRow}>
                      <Ionicons name="location-outline" size={12} color={colors.muted} />
                      <Text style={styles.cardCity}>{localized(p, lang, 'city')}</Text>
                    </View>
                    <View style={styles.cardRatingRow}>
                      {!!p.avg_rating && (
                        <>
                          <Ionicons name="star" size={12} color={colors.warning} />
                          <Text style={styles.cardRating}>{p.avg_rating.toFixed(1)}</Text>
                        </>
                      )}
                      {near && coords && (
                        <Text style={styles.price}>
                          {p.avg_rating ? '  · ' : ''}{p._d.toFixed(1)} km
                        </Text>
                      )}
                      {!!p.price_level && !near && (
                        <Text style={styles.price}>  · {p.price_level}</Text>
                      )}
                    </View>
                  </View>
                </Pressable>
              ))}
            </View>
          </>
        )}
      </ScrollView>

      <Modal visible={weatherPickerOpen} transparent animationType="slide" onRequestClose={() => setWeatherPickerOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setWeatherPickerOpen(false)} />
        <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 100 }]}>
          <View style={styles.modalHandle} />
          <Text style={styles.modalTitle}>{t('choose_city')}</Text>
          <Pressable style={styles.cityRow} onPress={useMyLocationForWeather} testID="weather-use-location">
            <Ionicons name="navigate" size={20} color={colors.brand} />
            <Text style={styles.cityText}>{t('use_my_location')}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
          {WEATHER_CITIES.map((c) => {
            const active = weatherCity.key === c.key;
            return (
              <Pressable
                key={c.key}
                style={[styles.cityRow, active && { backgroundColor: colors.brandTertiary }]}
                onPress={() => { setWeatherCity(c); setWeatherPickerOpen(false); }}
                testID={`weather-city-${c.key}`}
              >
                <Ionicons name="location" size={20} color={active ? colors.brand : colors.muted} />
                <Text style={[styles.cityText, active && { color: colors.brand, fontWeight: '800' }]}>
                  {c.name[lang] || c.name.en}
                </Text>
                {active && <Ionicons name="checkmark" size={20} color={colors.brand} />}
              </Pressable>
            );
          })}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    alignItems: 'center',
  },
  titleBlock: { alignItems: 'center', marginBottom: spacing.md },
  eyebrow: { fontSize: 11, color: colors.muted, fontWeight: '700', letterSpacing: 2, textAlign: 'center' },
  title: { fontSize: 28, fontWeight: '800', color: colors.onSurface, marginTop: 4, textAlign: 'center' },
  fabPlus: {
    position: 'absolute', right: spacing.lg,
    width: 36, height: 36, borderRadius: 18, backgroundColor: colors.brand,
    alignItems: 'center', justifyContent: 'center', zIndex: 5,
  },
  weatherChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.surfaceTertiary, paddingHorizontal: spacing.lg,
    paddingVertical: 8, borderRadius: radius.pill,
    alignSelf: 'center',
  },
  weatherText: { fontSize: 13, color: colors.onSurface, fontWeight: '700' },
  iconHeaderBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: colors.brand,
    alignItems: 'center', justifyContent: 'center',
  },
  chipsWrap: { height: 56, justifyContent: 'center' },
  chipsRow: { paddingHorizontal: spacing.lg, gap: spacing.sm, alignItems: 'center' },
  chip: {
    height: 36, paddingHorizontal: spacing.md, borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border,
    flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0,
  },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { fontSize: 13, color: colors.onSurface, fontWeight: '600' },
  chipTextActive: { color: colors.onBrandPrimary },
  featured: {
    height: 280, borderRadius: radius.lg, overflow: 'hidden',
    marginTop: spacing.md, marginBottom: spacing.xl,
  },
  featuredOverlay: { position: 'absolute', bottom: spacing.lg, left: spacing.lg, right: spacing.lg },
  featuredBadge: {
    alignSelf: 'flex-start', backgroundColor: colors.brand,
    paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.sm,
    marginBottom: spacing.sm,
  },
  featuredBadgeText: { color: colors.onBrandPrimary, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  featuredTitle: { color: '#fff', fontSize: 26, fontWeight: '800' },
  featuredMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 4, flexWrap: 'wrap' },
  featuredMeta: { color: '#fff', fontSize: 13, fontWeight: '600' },
  dot: { color: '#fff', opacity: 0.7 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.onSurface, marginBottom: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  card: {
    width: CARD_W, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, overflow: 'hidden',
    borderWidth: 1, borderColor: colors.border,
  },
  cardImage: { width: '100%', height: CARD_W * 0.85, backgroundColor: colors.surfaceTertiary },
  cardBody: { padding: spacing.md },
  cardTitle: { fontSize: 14, fontWeight: '700', color: colors.onSurface },
  cardMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 4 },
  cardCity: { fontSize: 11, color: colors.muted, fontWeight: '500' },
  cardRatingRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 6 },
  cardRating: { fontSize: 12, color: colors.onSurface, fontWeight: '700' },
  price: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  modalSheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: spacing.lg, paddingTop: spacing.sm,
  },
  modalHandle: { width: 40, height: 4, backgroundColor: colors.borderStrong, borderRadius: 2, alignSelf: 'center', marginBottom: spacing.md },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.onSurface, marginBottom: spacing.md },
  cityRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: spacing.md, paddingHorizontal: spacing.md, borderRadius: radius.md,
  },
  cityText: { flex: 1, fontSize: 15, color: colors.onSurface, fontWeight: '600' },
});

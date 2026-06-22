import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Platform, ScrollView, Dimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { api } from '@/src/api';
import { colors, spacing, radius } from '@/src/theme';
import { useI18n } from '@/src/i18n';
import { MapView, Marker } from '@/src/components/MapKit';
import { customMapStyle } from '@/src/components/mapStyle';
import { getCurrentLocation, Coords } from '@/src/utils/location';
import { localized } from '@/src/utils/localized';

const { width } = Dimensions.get('window');

type Place = {
  place_id: string; name: string; category: string; city: string;
  image: string; latitude: number; longitude: number; avg_rating?: number;
};

const CATS = [
  { key: 'all', icon: 'sparkles-outline' },
  { key: 'attraction', icon: 'camera-outline', labelKey: 'places' },
  { key: 'hotel', icon: 'bed-outline', labelKey: 'hotels' },
  { key: 'restaurant', icon: 'restaurant-outline', labelKey: 'restaurants' },
];

const PIN_COLOR: Record<string, string> = {
  attraction: colors.brand,
  hotel: colors.info,
  restaurant: colors.success,
};

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t, lang } = useI18n();
  const mapRef = useRef<any>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [selected, setSelected] = useState<Place | null>(null);
  const [userCoords, setUserCoords] = useState<Coords | null>(null);
  const [cat, setCat] = useState<string>('all');

  useEffect(() => {
    api.places().then((data) => {
      setPlaces(data);
      if (data.length) setSelected(data[0]);
    }).catch(() => {});
  }, []);

  const filtered = useMemo(
    () => (cat === 'all' ? places : places.filter((p) => p.category === cat)),
    [cat, places]
  );

  const recenter = async () => {
    const c = await getCurrentLocation();
    if (!c) return;
    setUserCoords(c);
    if (mapRef.current?.animateToRegion) {
      mapRef.current.animateToRegion({
        latitude: c.latitude,
        longitude: c.longitude,
        latitudeDelta: 0.05,
        longitudeDelta: 0.05,
      }, 600);
    }
  };

  return (
    <View style={styles.root}>
      {Platform.OS !== 'web' && MapView ? (
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFillObject}
          customMapStyle={customMapStyle}
          initialRegion={{
            latitude: 39.0, longitude: 35.0,
            latitudeDelta: 12, longitudeDelta: 12,
          }}
          showsUserLocation={!!userCoords}
          testID="map-view"
        >
          {filtered.map((p) => (
            <Marker
              key={p.place_id}
              coordinate={{ latitude: p.latitude, longitude: p.longitude }}
              title={p.name}
              description={p.city}
              pinColor={PIN_COLOR[p.category] || colors.brand}
              onPress={() => setSelected(p)}
            />
          ))}
        </MapView>
      ) : (
        <View style={[StyleSheet.absoluteFillObject, styles.webFallback]}>
          <Ionicons name="map-outline" size={48} color={colors.muted} />
          <Text style={styles.webFallbackText}>Map preview available on iOS / Android</Text>
          <Text style={styles.webFallbackSub}>Open in Expo Go to explore the interactive map</Text>
        </View>
      )}

      <View style={[styles.headerCard, { top: insets.top + spacing.md }]} testID="map-header">
        <Ionicons name="search" size={18} color={colors.muted} />
        <Text style={styles.headerText}>{t('nearby_places')}</Text>
      </View>

      {Platform.OS !== 'web' && (
        <Pressable
          style={[styles.fab, { bottom: insets.bottom + 280 }]}
          onPress={recenter}
          testID="my-location-fab"
        >
          <Ionicons name="locate" size={22} color={colors.brand} />
        </Pressable>
      )}

      <View style={[styles.sheet, { paddingBottom: insets.bottom + 90 }]}>
        <View style={styles.handle} />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {CATS.map((c) => {
            const active = cat === c.key;
            return (
              <Pressable
                key={c.key}
                testID={`map-filter-${c.key}`}
                onPress={() => setCat(c.key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Ionicons name={c.icon as any} size={14} color={active ? colors.onBrandPrimary : colors.onSurface} />
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {t(c.labelKey || c.key)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.md, paddingBottom: spacing.md }}
        >
          {filtered.map((p) => (
            <Pressable
              key={p.place_id}
              style={[styles.miniCard, selected?.place_id === p.place_id && styles.miniCardSelected]}
              onPress={() => router.push(`/place/${p.place_id}`)}
              testID={`map-card-${p.place_id}`}
            >
              <Image source={p.image} style={styles.miniImage} contentFit="cover" />
              <View style={styles.miniBody}>
                <Text numberOfLines={1} style={styles.miniTitle}>{p.name}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 }}>
                  <Ionicons name="location-outline" size={11} color={colors.muted} />
                  <Text style={styles.miniCity}>{localized(p, lang, 'city')}</Text>
                  {!!p.avg_rating && (
                    <>
                      <Text style={{ color: colors.muted }}> · </Text>
                      <Ionicons name="star" size={11} color={colors.warning} />
                      <Text style={styles.miniRating}>{p.avg_rating.toFixed(1)}</Text>
                    </>
                  )}
                </View>
              </View>
            </Pressable>
          ))}
          {filtered.length === 0 && (
            <View style={styles.emptyChip}>
              <Text style={{ color: colors.muted, fontSize: 12 }}>—</Text>
            </View>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surfaceTertiary },
  webFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceTertiary, gap: spacing.sm },
  webFallbackText: { color: colors.onSurface, fontWeight: '700', fontSize: 16 },
  webFallbackSub: { color: colors.muted, fontSize: 13 },
  headerCard: {
    position: 'absolute', left: spacing.lg, right: spacing.lg,
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.pill,
    paddingHorizontal: spacing.lg, height: 48, flexDirection: 'row',
    alignItems: 'center', gap: spacing.sm,
    shadowColor: '#000', shadowOpacity: 0.08, shadowOffset: { width: 0, height: 4 }, shadowRadius: 8, elevation: 3,
  },
  headerText: { color: colors.onSurface, fontWeight: '600' },
  fab: {
    position: 'absolute', right: spacing.lg,
    width: 52, height: 52, borderRadius: 26,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.15, shadowOffset: { width: 0, height: 4 }, shadowRadius: 10, elevation: 6,
  },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    backgroundColor: colors.surfaceSecondary,
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingTop: spacing.sm,
    shadowColor: '#000', shadowOpacity: 0.12, shadowOffset: { width: 0, height: -4 }, shadowRadius: 12, elevation: 8,
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing.sm },
  chipsRow: { paddingHorizontal: spacing.lg, gap: spacing.sm, alignItems: 'center', paddingBottom: spacing.sm },
  chip: {
    height: 32, paddingHorizontal: spacing.md, borderRadius: radius.pill,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 0,
  },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { fontSize: 12, color: colors.onSurface, fontWeight: '700' },
  chipTextActive: { color: colors.onBrandPrimary },
  miniCard: {
    width: width * 0.65, backgroundColor: colors.surface, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border, overflow: 'hidden', flexDirection: 'row',
  },
  miniCardSelected: { borderColor: colors.brand, borderWidth: 2 },
  miniImage: { width: 80, height: 80, backgroundColor: colors.surfaceTertiary },
  miniBody: { flex: 1, padding: spacing.md, justifyContent: 'center' },
  miniTitle: { fontSize: 13, fontWeight: '700', color: colors.onSurface },
  miniCity: { fontSize: 11, color: colors.muted, fontWeight: '500' },
  miniRating: { fontSize: 11, color: colors.onSurface, fontWeight: '700' },
  emptyChip: {
    width: width * 0.65, height: 80, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
  },
});

import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Dimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { api } from '@/src/api';
import { useAuth } from '@/src/context/AuthContext';
import { colors, spacing, radius } from '@/src/theme';
import { useI18n } from '@/src/i18n';
import { localized } from '@/src/utils/localized';

const { width } = Dimensions.get('window');
const CARD_W = (width - spacing.lg * 2 - spacing.md) / 2;

export default function FavoritesScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();
  const { t, lang } = useI18n();
  const [favs, setFavs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useFocusEffect(useCallback(() => {
    if (!user) { setFavs([]); return; }
    setLoading(true);
    api.favorites().then(setFavs).catch(() => setFavs([])).finally(() => setLoading(false));
  }, [user]));

  if (!user) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>{t('app_name')}</Text>
          <Text style={styles.title}>{t('your_wishlist')}</Text>
        </View>
        <View style={styles.empty}>
          <Ionicons name="heart-outline" size={56} color={colors.brandSecondary} />
          <Text style={styles.emptyTitle}>{t('not_signed_in')}</Text>
          <Text style={styles.emptySub}>{t('sign_in_to_personalize')}</Text>
          <Pressable
            style={styles.signInBtn}
            onPress={() => router.push('/auth')}
            testID="favorites-sign-in-button"
          >
            <Text style={styles.signInText}>{t('sign_in')}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>{t('app_name')}</Text>
        <Text style={styles.title}>{t('your_wishlist')}</Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 120 }}>
        {favs.length === 0 && !loading ? (
          <View style={styles.empty}>
            <Ionicons name="heart-outline" size={56} color={colors.brandSecondary} />
            <Text style={styles.emptyTitle}>{t('no_favorites')}</Text>
            <Text style={styles.emptySub}>{t('no_favorites_sub')}</Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {favs.map((p) => (
              <Pressable
                key={p.place_id}
                onPress={() => router.push(`/place/${p.place_id}`)}
                style={styles.card}
                testID={`fav-card-${p.place_id}`}
              >
                <Image source={p.image} style={styles.cardImage} contentFit="cover" />
                <View style={styles.cardBody}>
                  <Text numberOfLines={1} style={styles.cardTitle}>{p.name}</Text>
                  <Text style={styles.cardCity}>{localized(p, lang, 'city')}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md },
  eyebrow: { fontSize: 12, color: colors.muted, fontWeight: '600', letterSpacing: 1 },
  title: { fontSize: 28, fontWeight: '800', color: colors.onSurface, marginTop: 2 },
  empty: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl, paddingTop: 80, gap: spacing.md },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: colors.onSurface, marginTop: spacing.md },
  emptySub: { fontSize: 14, color: colors.muted, textAlign: 'center' },
  signInBtn: {
    backgroundColor: colors.brand, paddingHorizontal: spacing.xl, paddingVertical: spacing.md,
    borderRadius: radius.pill, marginTop: spacing.lg,
  },
  signInText: { color: colors.onBrandPrimary, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  card: {
    width: CARD_W, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md,
    overflow: 'hidden', borderWidth: 1, borderColor: colors.border,
  },
  cardImage: { width: '100%', height: CARD_W * 0.85, backgroundColor: colors.surfaceTertiary },
  cardBody: { padding: spacing.md },
  cardTitle: { fontSize: 14, fontWeight: '700', color: colors.onSurface },
  cardCity: { fontSize: 12, color: colors.muted, marginTop: 2 },
});

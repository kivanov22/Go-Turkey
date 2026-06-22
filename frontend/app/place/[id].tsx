import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator,
  Dimensions, Linking, Platform, Share, TextInput, KeyboardAvoidingView, Modal,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { api } from '@/src/api';
import { useAuth } from '@/src/context/AuthContext';
import { colors, spacing, radius } from '@/src/theme';
import { useI18n } from '@/src/i18n';

const { width } = Dimensions.get('window');

export default function PlaceDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useI18n();
  const [place, setPlace] = useState<any>(null);
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [favorited, setFavorited] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const [p, r] = await Promise.all([api.place(id), api.reviews(id)]);
      setPlace(p);
      setReviews(r);
      if (user) {
        const favs = await api.favorites().catch(() => []);
        setFavorited(favs.some((f: any) => f.place_id === id));
      } else {
        setFavorited(false);
      }
    } catch (e) { console.warn(e); } finally { setLoading(false); }
  }, [id, user]);

  useEffect(() => { load(); }, [load]);

  const toggleFav = async () => {
    if (!user) { router.push('/auth'); return; }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (favorited) {
      setFavorited(false);
      api.removeFavorite(id!).catch(() => setFavorited(true));
    } else {
      setFavorited(true);
      api.addFavorite(id!).catch(() => setFavorited(false));
    }
  };

  const openDirections = () => {
    if (!place) return;
    const { latitude, longitude, name } = place;
    const label = encodeURIComponent(name);
    const url = Platform.select({
      ios: `maps://?daddr=${latitude},${longitude}&q=${label}`,
      android: `geo:${latitude},${longitude}?q=${latitude},${longitude}(${label})`,
      default: `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`,
    })!;
    Linking.openURL(url).catch(() =>
      Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`)
    );
  };

  const sharePlace = async () => {
    if (!place) return;
    try {
      await Share.share({
        title: place.name,
        message: `Check out ${place.name} in ${place.city}, Turkey! https://maps.google.com/?q=${place.latitude},${place.longitude}`,
      });
    } catch {}
  };

  const submitReview = async () => {
    if (!user) { router.push('/auth'); return; }
    if (!comment.trim()) return;
    try {
      setSubmitting(true);
      await api.createReview(id!, rating, comment.trim());
      setComment(''); setRating(5);
      setReviewOpen(false);
      await load();
    } catch (e: any) {
      console.warn(e?.message);
    } finally { setSubmitting(false); }
  };

  if (loading || !place) {
    return (
      <View style={[styles.root, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        <View style={styles.heroWrap}>
          <Image source={place.image} style={styles.hero} contentFit="cover" />
          <LinearGradient
            colors={['rgba(38,36,35,0.55)', 'transparent', 'rgba(38,36,35,0.6)']}
            style={StyleSheet.absoluteFillObject}
          />
          <View style={[styles.heroActions, { top: insets.top + spacing.sm }]}>
            <Pressable
              style={styles.iconBtn}
              onPress={() => router.back()}
              testID="place-back-button"
            >
              <Ionicons name="chevron-back" size={22} color="#fff" />
            </Pressable>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Pressable style={styles.iconBtn} onPress={sharePlace} testID="place-share-button">
                <Ionicons name="share-outline" size={20} color="#fff" />
              </Pressable>
              <Pressable
                style={styles.iconBtn}
                onPress={toggleFav}
                testID="place-favorite-button"
              >
                <Ionicons
                  name={favorited ? 'heart' : 'heart-outline'}
                  size={22}
                  color={favorited ? colors.brand : '#fff'}
                />
              </Pressable>
            </View>
          </View>
        </View>

        <View style={styles.content}>
          <Text style={styles.category}>{place.category.toUpperCase()} · {place.city.toUpperCase()}</Text>
          <Text style={styles.title} testID="place-title">{place.name}</Text>

          <View style={styles.metaRow}>
            <View style={styles.ratingPill}>
              <Ionicons name="star" size={14} color={colors.warning} />
              <Text style={styles.ratingText}>
                {(place.avg_rating || 0).toFixed(1)}
              </Text>
              <Text style={styles.reviewCount}>· {place.review_count || reviews.length} {t('reviews')}</Text>
            </View>
            {!!place.price_level && (
              <View style={styles.pricePill}>
                <Text style={styles.priceText}>{place.price_level}</Text>
              </View>
            )}
          </View>

          <Text style={styles.description}>{place.description}</Text>

          {!!place.tips && (
            <View style={styles.tipBox}>
              <View style={styles.tipIconWrap}>
                <Ionicons name="bulb" size={18} color={colors.brand} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tipLabel}>{t('useful_tips').toUpperCase()}</Text>
                <Text style={styles.tipText}>{place.tips}</Text>
              </View>
            </View>
          )}

          <View style={styles.reviewsHeader}>
            <Text style={styles.sectionTitle}>{t('reviews')}</Text>
            <Pressable onPress={() => user ? setReviewOpen(true) : router.push('/auth')} testID="open-review-button">
              <Text style={styles.writeReview}>{t('write_review')}</Text>
            </Pressable>
          </View>

          {reviews.length === 0 ? (
            <View style={styles.emptyReviews}>
              <Ionicons name="chatbubble-outline" size={32} color={colors.muted} />
              <Text style={styles.emptyText}>{t('be_first_review')}</Text>
            </View>
          ) : (
            reviews.map((r) => (
              <View key={r.review_id} style={styles.reviewCard} testID={`review-${r.review_id}`}>
                <View style={styles.reviewHeader}>
                  <View style={styles.reviewAvatar}>
                    <Text style={styles.reviewInitial}>{(r.user_name || 'U')[0].toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.reviewName}>{r.user_name}</Text>
                    <View style={{ flexDirection: 'row', gap: 2, marginTop: 2 }}>
                      {[1, 2, 3, 4, 5].map((i) => (
                        <Ionicons
                          key={i}
                          name={i <= r.rating ? 'star' : 'star-outline'}
                          size={12}
                          color={colors.warning}
                        />
                      ))}
                    </View>
                  </View>
                </View>
                <Text style={styles.reviewBody}>{r.comment}</Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + spacing.sm }]}>
        <Pressable style={styles.directionsBtn} onPress={openDirections} testID="get-directions-button">
          <Ionicons name="navigate" size={18} color={colors.onBrandPrimary} />
          <Text style={styles.directionsText}>{t('get_directions')}</Text>
        </Pressable>
      </View>

      <Modal visible={reviewOpen} animationType="slide" transparent onRequestClose={() => setReviewOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalRoot}>
          <Pressable style={styles.modalBackdrop} onPress={() => setReviewOpen(false)} />
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom + spacing.lg }]}>
            <View style={styles.handle} />
            <Text style={styles.modalTitle}>{t('write_review')}</Text>
            <Text style={styles.modalLabel}>{t('your_rating')}</Text>
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((i) => (
                <Pressable key={i} onPress={() => setRating(i)} testID={`star-${i}`}>
                  <Ionicons
                    name={i <= rating ? 'star' : 'star-outline'}
                    size={32}
                    color={colors.warning}
                  />
                </Pressable>
              ))}
            </View>
            <TextInput
              value={comment}
              onChangeText={setComment}
              placeholder={t('your_comment')}
              placeholderTextColor={colors.muted}
              multiline
              style={styles.input}
              testID="review-input"
            />
            <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg }}>
              <Pressable style={[styles.modalBtn, styles.modalBtnGhost]} onPress={() => setReviewOpen(false)}>
                <Text style={[styles.modalBtnText, { color: colors.onSurface }]}>{t('cancel')}</Text>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, styles.modalBtnPrimary, (!comment.trim() || submitting) && { opacity: 0.5 }]}
                onPress={submitReview}
                disabled={!comment.trim() || submitting}
                testID="submit-review-button"
              >
                <Text style={styles.modalBtnText}>{submitting ? '...' : t('submit')}</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  heroWrap: { width, height: 340 },
  hero: { width: '100%', height: '100%' },
  heroActions: {
    position: 'absolute', left: spacing.lg, right: spacing.lg,
    flexDirection: 'row', justifyContent: 'space-between',
  },
  iconBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center',
  },
  content: {
    backgroundColor: colors.surface,
    marginTop: -24, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingTop: spacing.xl, paddingHorizontal: spacing.lg,
  },
  category: { fontSize: 11, color: colors.brand, fontWeight: '800', letterSpacing: 1.5 },
  title: { fontSize: 26, fontWeight: '800', color: colors.onSurface, marginTop: spacing.xs },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  ratingPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.surfaceTertiary, paddingHorizontal: spacing.md, paddingVertical: 6,
    borderRadius: radius.pill,
  },
  ratingText: { fontSize: 13, fontWeight: '700', color: colors.onSurface },
  reviewCount: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  pricePill: {
    backgroundColor: colors.brandTertiary, paddingHorizontal: spacing.md, paddingVertical: 6,
    borderRadius: radius.pill,
  },
  priceText: { fontSize: 12, fontWeight: '700', color: colors.onBrandTertiary },
  description: { fontSize: 15, lineHeight: 24, color: colors.onSurface, marginTop: spacing.lg },
  tipBox: {
    flexDirection: 'row', gap: spacing.md, backgroundColor: colors.brandTertiary,
    borderRadius: radius.md, padding: spacing.lg, marginTop: spacing.xl,
  },
  tipIconWrap: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
  },
  tipLabel: { fontSize: 10, fontWeight: '800', color: colors.onBrandTertiary, letterSpacing: 1, marginBottom: 4 },
  tipText: { fontSize: 14, color: colors.onSurface, lineHeight: 20 },
  reviewsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.xxl, marginBottom: spacing.md },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.onSurface },
  writeReview: { fontSize: 13, fontWeight: '700', color: colors.brand },
  emptyReviews: { alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.sm },
  emptyText: { color: colors.muted, fontSize: 13 },
  reviewCard: {
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, padding: spacing.lg,
    marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border,
  },
  reviewHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.sm },
  reviewAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  reviewInitial: { color: '#fff', fontWeight: '800' },
  reviewName: { fontSize: 14, fontWeight: '700', color: colors.onSurface },
  reviewBody: { fontSize: 14, color: colors.onSurface, lineHeight: 20 },
  bottomBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(253,251,249,0.95)',
    paddingHorizontal: spacing.lg, paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
  },
  directionsBtn: {
    backgroundColor: colors.brand, borderRadius: radius.pill, height: 52,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
  },
  directionsText: { color: colors.onBrandPrimary, fontWeight: '800', fontSize: 15 },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: spacing.lg, paddingTop: spacing.sm,
  },
  handle: { width: 40, height: 4, backgroundColor: colors.borderStrong, borderRadius: 2, alignSelf: 'center', marginBottom: spacing.md },
  modalTitle: { fontSize: 20, fontWeight: '800', color: colors.onSurface, marginBottom: spacing.lg },
  modalLabel: { fontSize: 12, fontWeight: '700', color: colors.muted, letterSpacing: 1, marginBottom: spacing.sm },
  starsRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg },
  input: {
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border, minHeight: 96,
    padding: spacing.md, fontSize: 15, color: colors.onSurface, textAlignVertical: 'top',
  },
  modalBtn: { flex: 1, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  modalBtnGhost: { backgroundColor: colors.surfaceTertiary },
  modalBtnPrimary: { backgroundColor: colors.brand },
  modalBtnText: { color: colors.onBrandPrimary, fontWeight: '800' },
});

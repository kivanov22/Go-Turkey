import { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator, RefreshControl,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/src/api';
import { useAuth } from '@/src/context/AuthContext';
import { colors, spacing, radius } from '@/src/theme';
import { useI18n } from '@/src/i18n';

export default function Admin() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useI18n();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [approving, setApproving] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api.adminSuggestions();
      setItems(data);
    } catch {
      setItems([]);
    } finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => {
    if (user?.is_admin) load();
  }, [user, load]));

  if (!user?.is_admin) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + spacing.lg }]}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} testID="admin-close-button">
            <Ionicons name="close" size={24} color={colors.onSurface} />
          </Pressable>
          <Text style={styles.headerTitle}>{t('admin_panel')}</Text>
          <View style={{ width: 24 }} />
        </View>
        <View style={styles.empty}>
          <Ionicons name="lock-closed" size={48} color={colors.error} />
          <Text style={styles.emptyTitle}>{t('admin_only')}</Text>
          <Text style={styles.emptySub}>
            Set ADMIN_EMAILS env on the backend to your email.
          </Text>
        </View>
      </View>
    );
  }

  const approve = async (id: string) => {
    try {
      setApproving(id);
      await api.adminApprove(id);
      setItems((curr) => curr.filter((i) => i.place_id !== id));
    } catch (e) {
      console.warn(e);
    } finally { setApproving(null); }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} testID="admin-close-button">
          <Ionicons name="close" size={24} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.headerTitle}>{t('admin_panel')}</Text>
        <View style={{ width: 24 }} />
      </View>
      <Text style={styles.subtitle}>{t('admin_review_suggestions')}</Text>

      {loading ? (
        <ActivityIndicator color={colors.brand} style={{ marginTop: spacing.xxl }} />
      ) : items.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="checkmark-circle" size={48} color={colors.success} />
          <Text style={styles.emptyTitle}>{t('all_caught_up')}</Text>
          <Text style={styles.emptySub}>{t('no_pending_suggestions')}</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: insets.bottom + 40 }}
          refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.brand} />}
        >
          {items.map((i) => (
            <View key={i.place_id} style={styles.card} testID={`admin-item-${i.place_id}`}>
              <Image source={i.image} style={styles.cardImage} contentFit="cover" />
              <View style={styles.cardBody}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.cardCat}>{i.category.toUpperCase()} · {i.city.toUpperCase()}</Text>
                  <View style={styles.pendingBadge}>
                    <Text style={styles.pendingText}>{t('pending').toUpperCase()}</Text>
                  </View>
                </View>
                <Text style={styles.cardTitle}>{i.name}</Text>
                <Text style={styles.cardDesc} numberOfLines={3}>{i.description}</Text>
                <View style={styles.cardMeta}>
                  <Ionicons name="person-outline" size={12} color={colors.muted} />
                  <Text style={styles.cardSubmitter}>{i.suggested_by_name || 'Anonymous'}</Text>
                  <Text style={styles.cardSubmitter}>
                    · {i.latitude?.toFixed(3)}, {i.longitude?.toFixed(3)}
                  </Text>
                </View>
                <Pressable
                  style={[styles.approveBtn, approving === i.place_id && { opacity: 0.6 }]}
                  onPress={() => approve(i.place_id)}
                  disabled={approving === i.place_id}
                  testID={`admin-approve-${i.place_id}`}
                >
                  {approving === i.place_id ? (
                    <ActivityIndicator color={colors.onBrandPrimary} size="small" />
                  ) : (
                    <>
                      <Ionicons name="checkmark" size={16} color={colors.onBrandPrimary} />
                      <Text style={styles.approveText}>{t('approve')}</Text>
                    </>
                  )}
                </Pressable>
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.lg, paddingBottom: spacing.sm,
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: colors.onSurface },
  subtitle: { fontSize: 13, color: colors.muted, paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  card: {
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.md,
    overflow: 'hidden', borderWidth: 1, borderColor: colors.border,
  },
  cardImage: { width: '100%', height: 140, backgroundColor: colors.surfaceTertiary },
  cardBody: { padding: spacing.lg },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardCat: { fontSize: 10, fontWeight: '800', color: colors.brand, letterSpacing: 1 },
  pendingBadge: { backgroundColor: colors.warning, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.sm },
  pendingText: { color: '#fff', fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  cardTitle: { fontSize: 18, fontWeight: '800', color: colors.onSurface, marginTop: spacing.xs },
  cardDesc: { fontSize: 14, color: colors.onSurface, lineHeight: 20, marginTop: spacing.sm },
  cardMeta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.md, flexWrap: 'wrap' },
  cardSubmitter: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  approveBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    backgroundColor: colors.success, height: 44, borderRadius: radius.pill, marginTop: spacing.md,
  },
  approveText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  empty: { alignItems: 'center', paddingHorizontal: spacing.xl, paddingTop: 80, gap: spacing.md },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.onSurface, marginTop: spacing.md },
  emptySub: { fontSize: 13, color: colors.muted, textAlign: 'center' },
});

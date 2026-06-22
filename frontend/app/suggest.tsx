import { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, Pressable, ScrollView,
  KeyboardAvoidingView, Platform, ActivityIndicator, Linking,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { api } from '@/src/api';
import { useAuth } from '@/src/context/AuthContext';
import { colors, spacing, radius } from '@/src/theme';
import { useI18n } from '@/src/i18n';
import { getCurrentLocation, Coords } from '@/src/utils/location';

const CATS: { key: string; labelKey: string; icon: any }[] = [
  { key: 'attraction', labelKey: 'places', icon: 'camera-outline' },
  { key: 'hotel', labelKey: 'hotels', icon: 'bed-outline' },
  { key: 'restaurant', labelKey: 'restaurants', icon: 'restaurant-outline' },
];

export default function SuggestScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, lang } = useI18n();
  const { user } = useAuth();

  const [name, setName] = useState('');
  const [city, setCity] = useState('Istanbul');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('attraction');
  const [photo, setPhoto] = useState<string | null>(null);
  const [coords, setCoords] = useState<Coords | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!user) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + spacing.lg }]}>
        <View style={styles.empty}>
          <Ionicons name="lock-closed-outline" size={48} color={colors.brand} />
          <Text style={styles.emptyTitle}>{t('sign_in')}</Text>
          <Text style={styles.emptySub}>{t('sign_in_to_personalize')}</Text>
          <Pressable style={styles.primary} onPress={() => router.replace('/auth')} testID="suggest-sign-in-button">
            <Text style={styles.primaryText}>{t('sign_in')}</Text>
          </Pressable>
          <Pressable onPress={() => router.back()}><Text style={styles.cancelLink}>{t('cancel')}</Text></Pressable>
        </View>
      </View>
    );
  }

  const useLocation = async () => {
    const c = await getCurrentLocation();
    if (c) setCoords(c);
    else setErr(t('permission_needed'));
  };

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      if (!perm.canAskAgain && Platform.OS !== 'web') Linking.openSettings().catch(() => {});
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.6,
      base64: true,
      allowsEditing: true,
    });
    if (!res.canceled && res.assets?.[0]?.base64) {
      setPhoto(`data:${res.assets[0].mimeType || 'image/jpeg'};base64,${res.assets[0].base64}`);
    }
  };

  const submit = async () => {
    setErr(null);
    if (!name.trim() || !description.trim() || !city.trim()) {
      setErr('Please fill in all fields'); return;
    }
    if (!coords) {
      setErr(t('location_required')); return;
    }
    try {
      setBusy(true);
      await api.suggestPlace({
        name: name.trim(),
        category,
        city: city.trim(),
        description: description.trim(),
        latitude: coords.latitude,
        longitude: coords.longitude,
        image: photo || undefined,
        source_lang: lang,
      });
      setDone(true);
    } catch (e: any) {
      setErr(e?.message || 'Failed to submit');
    } finally { setBusy(false); }
  };

  if (done) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + spacing.lg }]}>
        <View style={styles.empty}>
          <Ionicons name="checkmark-circle" size={64} color={colors.success} />
          <Text style={styles.emptyTitle}>{t('suggestion_sent')}</Text>
          <Pressable style={styles.primary} onPress={() => router.back()}>
            <Text style={styles.primaryText}>{t('cancel')}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.root, { paddingTop: insets.top + spacing.sm }]}
    >
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} testID="suggest-close-button">
          <Ionicons name="close" size={24} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.headerTitle}>{t('suggest_place')}</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + 80 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.subtitle}>{t('suggest_subtitle')}</Text>

        <Text style={styles.label}>{t('category')}</Text>
        <View style={styles.catRow}>
          {CATS.map((c) => {
            const active = category === c.key;
            return (
              <Pressable
                key={c.key}
                style={[styles.catChip, active && styles.catChipActive]}
                onPress={() => setCategory(c.key)}
                testID={`suggest-cat-${c.key}`}
              >
                <Ionicons name={c.icon} size={16} color={active ? colors.onBrandPrimary : colors.onSurface} />
                <Text style={[styles.catText, active && styles.catTextActive]}>{t(c.labelKey)}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>{t('place_name')}</Text>
        <TextInput
          value={name} onChangeText={setName} style={styles.input}
          placeholder="Süleymaniye Mosque" placeholderTextColor={colors.muted}
          testID="suggest-name-input"
        />

        <Text style={styles.label}>{t('city')}</Text>
        <TextInput
          value={city} onChangeText={setCity} style={styles.input}
          placeholder="Istanbul" placeholderTextColor={colors.muted}
          testID="suggest-city-input"
        />

        <Text style={styles.label}>{t('description')}</Text>
        <TextInput
          value={description} onChangeText={setDescription} style={[styles.input, { minHeight: 96, textAlignVertical: 'top' }]}
          placeholder="What makes this place special?" placeholderTextColor={colors.muted}
          multiline testID="suggest-description-input"
        />

        <Pressable style={styles.locationRow} onPress={useLocation} testID="suggest-use-location-button">
          <Ionicons name={coords ? 'checkmark-circle' : 'navigate-outline'} size={20} color={coords ? colors.success : colors.brand} />
          <View style={{ flex: 1 }}>
            <Text style={styles.locationText}>
              {coords ? `${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}` : t('use_my_location')}
            </Text>
            {!coords && <Text style={styles.locationSub}>{t('location_required')}</Text>}
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>

        <Text style={styles.label}>{t('photo_optional')}</Text>
        <Pressable style={styles.photoBox} onPress={pickPhoto} testID="suggest-photo-button">
          {photo ? (
            <Image source={photo} style={styles.photoFull} contentFit="cover" />
          ) : (
            <View style={styles.photoEmpty}>
              <Ionicons name="camera-outline" size={28} color={colors.muted} />
              <Text style={styles.photoEmptyText}>{t('tap_to_add')}</Text>
            </View>
          )}
        </Pressable>

        {err && <Text style={styles.err} testID="suggest-error">{err}</Text>}

        <Pressable
          style={[styles.primary, busy && { opacity: 0.6 }]}
          onPress={submit}
          disabled={busy}
          testID="suggest-submit-button"
        >
          {busy ? <ActivityIndicator color={colors.onBrandPrimary} /> :
            <Text style={styles.primaryText}>{t('submit_for_review')}</Text>}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.lg, paddingBottom: spacing.md,
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: colors.onSurface },
  subtitle: { fontSize: 14, color: colors.muted, marginBottom: spacing.xl, lineHeight: 20 },
  label: { fontSize: 11, fontWeight: '800', color: colors.muted, letterSpacing: 1, marginTop: spacing.lg, marginBottom: spacing.sm },
  catRow: { flexDirection: 'row', gap: spacing.sm },
  catChip: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, height: 44, borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border,
  },
  catChipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  catText: { fontSize: 13, fontWeight: '700', color: colors.onSurface },
  catTextActive: { color: colors.onBrandPrimary },
  input: {
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.md,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    fontSize: 15, color: colors.onSurface,
    borderWidth: 1, borderColor: colors.border,
  },
  locationRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.md,
    padding: spacing.lg, marginTop: spacing.lg,
    borderWidth: 1, borderColor: colors.border,
  },
  locationText: { fontSize: 15, fontWeight: '700', color: colors.onSurface },
  locationSub: { fontSize: 12, color: colors.muted, marginTop: 2 },
  photoBox: {
    height: 160, borderRadius: radius.md, overflow: 'hidden',
    backgroundColor: colors.surfaceSecondary, borderWidth: 1,
    borderColor: colors.border, alignItems: 'center', justifyContent: 'center',
  },
  photoFull: { width: '100%', height: '100%' },
  photoEmpty: { alignItems: 'center', gap: 6 },
  photoEmptyText: { fontSize: 13, color: colors.muted, fontWeight: '600' },
  err: { color: colors.error, fontSize: 13, marginTop: spacing.md, fontWeight: '600' },
  primary: {
    backgroundColor: colors.brand, height: 52, borderRadius: radius.pill,
    alignItems: 'center', justifyContent: 'center', marginTop: spacing.xl,
  },
  primaryText: { color: colors.onBrandPrimary, fontWeight: '800', fontSize: 15 },
  empty: { alignItems: 'center', padding: spacing.xl, gap: spacing.md, paddingTop: 80 },
  emptyTitle: { fontSize: 20, fontWeight: '800', color: colors.onSurface, marginTop: spacing.md },
  emptySub: { fontSize: 14, color: colors.muted, textAlign: 'center' },
  cancelLink: { color: colors.brand, fontWeight: '700', marginTop: spacing.md },
});

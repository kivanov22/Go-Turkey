import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { useEffect, useState, useCallback } from 'react';

export type Lang = 'en' | 'tr' | 'bg' | 'ru';

const dict: Record<Lang, Record<string, string>> = {
  en: {
    app_name: 'Turkey Explorer',
    discover: 'Discover',
    map: 'Map',
    tips: 'Tips',
    favorites: 'Favorites',
    profile: 'Profile',
    explore_turkey: 'Explore Turkey',
    all: 'All',
    places: 'Places',
    hotels: 'Hotels',
    restaurants: 'Restaurants',
    featured: 'Featured destination',
    popular_nearby: 'Popular nearby',
    rating: 'Rating',
    reviews: 'Reviews',
    write_review: 'Write a review',
    get_directions: 'Get Directions',
    useful_tips: 'Useful tip',
    sign_in: 'Sign in',
    sign_up: 'Sign up',
    sign_out: 'Sign out',
    email: 'Email',
    password: 'Password',
    name: 'Name',
    continue_with_google: 'Continue with Google',
    or: 'OR',
    travel_tips: 'Travel tips',
    your_wishlist: 'Your wishlist',
    no_favorites: 'No favorites yet',
    no_favorites_sub: 'Tap the heart on any place to save it here',
    share: 'Share',
    settings: 'Settings',
    language: 'Language',
    welcome_back: 'Welcome back',
    create_account: 'Create your account',
    be_first_review: 'Be the first to review',
    sign_in_to_review: 'Sign in to leave a review',
    your_rating: 'Your rating',
    your_comment: 'Share your experience...',
    submit: 'Submit',
    cancel: 'Cancel',
    loading: 'Loading...',
    nearby_places: 'Nearby places',
    you_are_here: 'You are here',
    unable_to_load: 'Unable to load. Pull to retry.',
    guest: 'Guest',
    not_signed_in: 'Not signed in',
    sign_in_to_personalize: 'Sign in to save favorites and write reviews',
  },
  tr: {
    app_name: 'Türkiye Kâşifi',
    discover: 'Keşfet',
    map: 'Harita',
    tips: 'İpuçları',
    favorites: 'Favoriler',
    profile: 'Profil',
    explore_turkey: 'Türkiyeyi Keşfet',
    all: 'Tümü',
    places: 'Yerler',
    hotels: 'Oteller',
    restaurants: 'Restoranlar',
    featured: 'Öne çıkan yer',
    popular_nearby: 'Yakındaki popüler',
    rating: 'Puan',
    reviews: 'Yorumlar',
    write_review: 'Yorum yaz',
    get_directions: 'Yol Tarifi Al',
    useful_tips: 'Faydalı ipucu',
    sign_in: 'Giriş yap',
    sign_up: 'Kayıt ol',
    sign_out: 'Çıkış yap',
    email: 'E-posta',
    password: 'Şifre',
    name: 'İsim',
    continue_with_google: 'Google ile devam et',
    or: 'VEYA',
    travel_tips: 'Seyahat ipuçları',
    your_wishlist: 'İstek listen',
    no_favorites: 'Henüz favori yok',
    no_favorites_sub: 'Kaydetmek için herhangi bir yerde kalbe dokun',
    share: 'Paylaş',
    settings: 'Ayarlar',
    language: 'Dil',
    welcome_back: 'Tekrar hoş geldin',
    create_account: 'Hesabını oluştur',
    be_first_review: 'İlk yorumu sen yap',
    sign_in_to_review: 'Yorum yapmak için giriş yap',
    your_rating: 'Puanın',
    your_comment: 'Deneyimini paylaş...',
    submit: 'Gönder',
    cancel: 'İptal',
    loading: 'Yükleniyor...',
    nearby_places: 'Yakındaki yerler',
    you_are_here: 'Buradasın',
    unable_to_load: 'Yüklenemedi. Yenilemek için aşağı çek.',
    guest: 'Misafir',
    not_signed_in: 'Giriş yapılmadı',
    sign_in_to_personalize: 'Favori kaydetmek ve yorum yazmak için giriş yap',
  },
  bg: {
    app_name: 'Изследовател на Турция',
    discover: 'Открий',
    map: 'Карта',
    tips: 'Съвети',
    favorites: 'Любими',
    profile: 'Профил',
    explore_turkey: 'Разгледай Турция',
    all: 'Всички',
    places: 'Места',
    hotels: 'Хотели',
    restaurants: 'Ресторанти',
    featured: 'Препоръчано място',
    popular_nearby: 'Популярни наблизо',
    rating: 'Оценка',
    reviews: 'Отзиви',
    write_review: 'Напиши отзив',
    get_directions: 'Упътване',
    useful_tips: 'Полезен съвет',
    sign_in: 'Вход',
    sign_up: 'Регистрация',
    sign_out: 'Изход',
    email: 'Имейл',
    password: 'Парола',
    name: 'Име',
    continue_with_google: 'Продължи с Google',
    or: 'ИЛИ',
    travel_tips: 'Съвети за пътуване',
    your_wishlist: 'Твоят списък',
    no_favorites: 'Все още няма любими',
    no_favorites_sub: 'Натисни сърцето на всяко място, за да го запазиш',
    share: 'Сподели',
    settings: 'Настройки',
    language: 'Език',
    welcome_back: 'Добре дошъл отново',
    create_account: 'Създай профил',
    be_first_review: 'Бъди първият с отзив',
    sign_in_to_review: 'Влез, за да оставиш отзив',
    your_rating: 'Твоята оценка',
    your_comment: 'Сподели преживяването си...',
    submit: 'Изпрати',
    cancel: 'Отказ',
    loading: 'Зареждане...',
    nearby_places: 'Близки места',
    you_are_here: 'Тук си',
    unable_to_load: 'Грешка при зареждане. Дръпни надолу, за да опиташ отново.',
    guest: 'Гост',
    not_signed_in: 'Не си влязъл',
    sign_in_to_personalize: 'Влез, за да запазваш любими и пишеш отзиви',
  },
  ru: {
    app_name: 'Исследователь Турции',
    discover: 'Открой',
    map: 'Карта',
    tips: 'Советы',
    favorites: 'Избранное',
    profile: 'Профиль',
    explore_turkey: 'Откройте Турцию',
    all: 'Все',
    places: 'Места',
    hotels: 'Отели',
    restaurants: 'Рестораны',
    featured: 'Рекомендованное',
    popular_nearby: 'Популярное рядом',
    rating: 'Рейтинг',
    reviews: 'Отзывы',
    write_review: 'Написать отзыв',
    get_directions: 'Маршрут',
    useful_tips: 'Полезный совет',
    sign_in: 'Войти',
    sign_up: 'Регистрация',
    sign_out: 'Выйти',
    email: 'Эл. почта',
    password: 'Пароль',
    name: 'Имя',
    continue_with_google: 'Продолжить с Google',
    or: 'ИЛИ',
    travel_tips: 'Советы путешественнику',
    your_wishlist: 'Ваш список',
    no_favorites: 'Пока нет избранного',
    no_favorites_sub: 'Нажмите на сердце на любом месте, чтобы сохранить',
    share: 'Поделиться',
    settings: 'Настройки',
    language: 'Язык',
    welcome_back: 'С возвращением',
    create_account: 'Создайте аккаунт',
    be_first_review: 'Будь первым с отзывом',
    sign_in_to_review: 'Войдите, чтобы оставить отзыв',
    your_rating: 'Ваша оценка',
    your_comment: 'Поделитесь впечатлениями...',
    submit: 'Отправить',
    cancel: 'Отмена',
    loading: 'Загрузка...',
    nearby_places: 'Места рядом',
    you_are_here: 'Вы здесь',
    unable_to_load: 'Не удалось загрузить. Потяните вниз, чтобы повторить.',
    guest: 'Гость',
    not_signed_in: 'Не вошли',
    sign_in_to_personalize: 'Войдите, чтобы сохранять избранное и писать отзывы',
  },
};

const LANG_KEY = 'tk_explorer_lang';
let currentLang: Lang = 'en';
const listeners = new Set<(l: Lang) => void>();

async function readLang(): Promise<Lang> {
  try {
    if (Platform.OS === 'web') {
      const v = (typeof localStorage !== 'undefined' && localStorage.getItem(LANG_KEY)) as Lang | null;
      return (v as Lang) || 'en';
    }
    const v = await SecureStore.getItemAsync(LANG_KEY);
    return (v as Lang) || 'en';
  } catch { return 'en'; }
}

export async function writeLang(lang: Lang) {
  currentLang = lang;
  try {
    if (Platform.OS === 'web') localStorage.setItem(LANG_KEY, lang);
    else await SecureStore.setItemAsync(LANG_KEY, lang);
  } catch {}
  listeners.forEach((fn) => fn(lang));
}

export function useI18n() {
  const [lang, setLang] = useState<Lang>(currentLang);
  useEffect(() => {
    let mounted = true;
    readLang().then((l) => { if (mounted) { currentLang = l; setLang(l); } });
    const fn = (l: Lang) => setLang(l);
    listeners.add(fn);
    return () => { mounted = false; listeners.delete(fn); };
  }, []);
  const t = useCallback((k: string) => dict[lang]?.[k] || dict.en[k] || k, [lang]);
  const change = useCallback((l: Lang) => { writeLang(l); }, []);
  return { t, lang, setLang: change };
}

export const LANGS: { code: Lang; label: string; flag: string }[] = [
  { code: 'en', label: 'English', flag: 'EN' },
  { code: 'tr', label: 'Türkçe', flag: 'TR' },
  { code: 'bg', label: 'Български', flag: 'BG' },
  { code: 'ru', label: 'Русский', flag: 'RU' },
];

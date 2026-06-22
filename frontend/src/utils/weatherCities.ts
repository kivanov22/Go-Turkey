export type WeatherCity = {
  key: string;
  name: { en: string; tr: string; bg: string; ru: string };
  latitude: number;
  longitude: number;
};

export const WEATHER_CITIES: WeatherCity[] = [
  { key: 'istanbul', latitude: 41.0082, longitude: 28.9784,
    name: { en: 'Istanbul', tr: 'İstanbul', bg: 'Истанбул', ru: 'Стамбул' } },
  { key: 'cappadocia', latitude: 38.6431, longitude: 34.8289,
    name: { en: 'Cappadocia', tr: 'Kapadokya', bg: 'Кападокия', ru: 'Каппадокия' } },
  { key: 'antalya', latitude: 36.8969, longitude: 30.7133,
    name: { en: 'Antalya', tr: 'Antalya', bg: 'Анталия', ru: 'Анталия' } },
  { key: 'bodrum', latitude: 37.0344, longitude: 27.4305,
    name: { en: 'Bodrum', tr: 'Bodrum', bg: 'Бодрум', ru: 'Бодрум' } },
  { key: 'izmir', latitude: 38.4192, longitude: 27.1287,
    name: { en: 'Izmir', tr: 'İzmir', bg: 'Измир', ru: 'Измир' } },
  { key: 'ankara', latitude: 39.9334, longitude: 32.8597,
    name: { en: 'Ankara', tr: 'Ankara', bg: 'Анкара', ru: 'Анкара' } },
];

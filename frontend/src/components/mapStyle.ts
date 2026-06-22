// Warm, low-clutter Google Maps style — terracotta-ish brand alignment
// Compatible with react-native-maps `customMapStyle` prop
export const customMapStyle = [
  { elementType: 'geometry', stylers: [{ color: '#FDFBF9' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#4A4A4A' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#FDFBF9' }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.neighborhood', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#E8E3D7' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#F2EFEB' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#E8A395' }] },
  { featureType: 'road.local', elementType: 'geometry', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#BFD7E4' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#4A6E8C' }] },
];

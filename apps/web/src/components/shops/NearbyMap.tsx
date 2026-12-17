'use client';

import { useEffect, useRef, useState } from 'react';

interface ShopMarker {
  id: string;
  name: string;
  latitude?: number;
  longitude?: number;
  lat?: number;
  lng?: number;
}

interface NearbyMapProps {
  shops: ShopMarker[];
}

interface Coordinates {
  lat: number;
  lng: number;
}

const DEFAULT_CENTER: Coordinates = { lat: 12.9716, lng: 77.5946 };
const MAP_SCRIPT_ID = 'roboverse-google-maps-script';

const DARK_GREEN_MAP_STYLES = [
  { elementType: 'geometry', stylers: [{ color: '#07110D' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#040B08' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8FA99B' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#132B20' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#1C3F2F' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#041510' }] },
];

type GoogleMaps = any;

function loadGoogleMaps(apiKey: string): Promise<GoogleMaps> {
  return new Promise((resolve, reject) => {
    const existingGoogle = (window as any).google;
    if (existingGoogle?.maps) {
      resolve(existingGoogle.maps);
      return;
    }

    const existingScript = document.getElementById(MAP_SCRIPT_ID) as HTMLScriptElement | null;
    if (existingScript) {
      existingScript.addEventListener('load', () => {
        if ((window as any).google?.maps) resolve((window as any).google.maps);
        else reject(new Error('Google Maps failed to initialize'));
      }, { once: true });
      existingScript.addEventListener('error', () => reject(new Error('Google Maps failed to load')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.id = MAP_SCRIPT_ID;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if ((window as any).google?.maps) resolve((window as any).google.maps);
      else reject(new Error('Google Maps failed to initialize'));
    };
    script.onerror = () => reject(new Error('Google Maps failed to load'));
    document.head.appendChild(script);
  });
}

export default function NearbyMap({ shops }: NearbyMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<GoogleMaps>(null);
  const userMarkerRef = useRef<GoogleMaps>(null);
  const accuracyCircleRef = useRef<GoogleMaps>(null);
  const shopMarkersRef = useRef<GoogleMaps[]>([]);
  const userLocationRef = useRef<Coordinates | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [locationMessage, setLocationMessage] = useState('Detecting your location...');
  const [canRecenter, setCanRecenter] = useState(false);
  const [retry, setRetry] = useState(0);

  const centerOnUser = () => {
    const location = userLocationRef.current;
    if (location && mapRef.current) {
      mapRef.current.panTo(location);
      mapRef.current.setZoom(15);
    }
  };

  useEffect(() => {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    if (!apiKey) {
      setStatus('error');
      setLocationMessage('Google Maps is not configured. Add NEXT_PUBLIC_GOOGLE_MAPS_API_KEY to enable the map.');
      return;
    }

    let watchId: number | null = null;
    let cancelled = false;

    const updateUserLocation = (position: GeolocationPosition) => {
      const location = { lat: position.coords.latitude, lng: position.coords.longitude };
      userLocationRef.current = location;
      setCanRecenter(true);
      setLocationMessage('Location detected');

      if (!mapRef.current) return;
      mapRef.current.panTo(location);
      mapRef.current.setZoom(15);

      if (!userMarkerRef.current) {
        userMarkerRef.current = new (window as any).google.maps.Marker({
          map: mapRef.current,
          position: location,
          title: 'You are here',
          label: { text: 'You are here', color: '#39FF6A', fontSize: '11px', fontWeight: '700' },
          icon: {
            path: (window as any).google.maps.SymbolPath.CIRCLE,
            fillColor: '#39FF6A',
            fillOpacity: 1,
            strokeColor: '#07110D',
            strokeWeight: 3,
            scale: 9,
          },
        });
      } else {
        userMarkerRef.current.setPosition(location);
      }

      if (position.coords.accuracy && accuracyCircleRef.current) {
        accuracyCircleRef.current.setCenter(location);
        accuracyCircleRef.current.setRadius(position.coords.accuracy);
      }
    };

    const requestLocation = () => {
      setLocationMessage('Detecting your location...');
      if (!navigator.geolocation) {
        setLocationMessage('Allow location access to see shops near you');
        return;
      }

      navigator.geolocation.getCurrentPosition(updateUserLocation, () => {
        setLocationMessage('Allow location access to see shops near you');
        if (mapRef.current) mapRef.current.setCenter(DEFAULT_CENTER);
      }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });

      watchId = navigator.geolocation.watchPosition(updateUserLocation, () => {
        setLocationMessage('Allow location access to see shops near you');
      }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
    };

    loadGoogleMaps(apiKey).then((maps) => {
      if (cancelled || !mapContainerRef.current) return;
      const map = new maps.Map(mapContainerRef.current, {
        center: DEFAULT_CENTER,
        zoom: 12,
        disableDefaultUI: true,
        zoomControl: true,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
        styles: DARK_GREEN_MAP_STYLES,
      });
      mapRef.current = map;
      accuracyCircleRef.current = new maps.Circle({
        map,
        center: DEFAULT_CENTER,
        radius: 0,
        fillColor: '#39FF6A',
        fillOpacity: 0.08,
        strokeColor: '#39FF6A',
        strokeOpacity: 0.35,
        strokeWeight: 1,
      });
      setStatus('ready');
      requestLocation();
    }).catch(() => {
      if (!cancelled) {
        document.getElementById(MAP_SCRIPT_ID)?.remove();
        setStatus('error');
        setLocationMessage('Unable to load Google Maps right now. Please try again later.');
      }
    });

    return () => {
      cancelled = true;
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      shopMarkersRef.current.forEach((marker) => marker.setMap(null));
      userMarkerRef.current?.setMap(null);
      accuracyCircleRef.current?.setMap(null);
    };
  }, [retry]);

  useEffect(() => {
    if (!mapRef.current || !(window as any).google?.maps) return;
    shopMarkersRef.current.forEach((marker) => marker.setMap(null));
    shopMarkersRef.current = shops.flatMap((shop) => {
      const lat = shop.latitude ?? shop.lat;
      const lng = shop.longitude ?? shop.lng;
      if (lat === undefined || lng === undefined) return [];
      return [new (window as any).google.maps.Marker({
        map: mapRef.current,
        position: { lat, lng },
        title: shop.name,
        icon: {
          path: (window as any).google.maps.SymbolPath.CIRCLE,
          fillColor: '#7FE7D6',
          fillOpacity: 1,
          strokeColor: '#07110D',
          strokeWeight: 2,
          scale: 6,
        },
      })];
    });
  }, [shops, status]);

  return (
    <div className="relative w-full h-full min-h-0 overflow-hidden rounded-2xl bg-[#040B08]">
      <div ref={mapContainerRef} className="absolute inset-0" aria-label="Nearby shops map" />
      {status === 'loading' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#040B08] text-center text-xs font-mono text-[#8FA99B]">
          {locationMessage}
        </div>
      )}
      {status === 'error' && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#040B08] px-5 text-center text-xs font-mono text-[#8FA99B]">
          <span>{locationMessage}</span>
          <button onClick={() => { setStatus('loading'); setRetry((value) => value + 1); }} className="rounded-lg border border-[#39FF6A]/60 px-3 py-1.5 text-[#39FF6A] hover:bg-[#39FF6A] hover:text-black">
            Try again
          </button>
        </div>
      )}
      {status === 'ready' && (
        <div className="absolute left-3 top-3 z-10 flex items-center gap-2 rounded-lg border border-[#39FF6A]/40 bg-[#040B08]/90 px-2.5 py-1.5 text-[10px] font-mono text-[#39FF6A] backdrop-blur-sm">
          <span>{locationMessage}</span>
          {!canRecenter && <button onClick={() => { setStatus('loading'); setRetry((value) => value + 1); }} className="border-l border-[#39FF6A]/30 pl-2">Try again</button>}
          <button onClick={centerOnUser} disabled={!canRecenter} className="border-l border-[#39FF6A]/30 pl-2 disabled:opacity-50">Recenter</button>
        </div>
      )}
    </div>
  );
}

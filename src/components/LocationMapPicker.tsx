import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair } from 'lucide-react';
import { roundCoordinate } from '../utils/prayerEngine';

interface LocationMapPickerProps {
  latitude: number;
  longitude: number;
  cityName: string;
  onSelectCoordinates: (latitude: number, longitude: number) => void;
}

const PIN_ICON = L.divIcon({
  className: 'bg-transparent border-0',
  iconSize: [30, 38],
  iconAnchor: [15, 36],
  html: `
    <svg width="30" height="38" viewBox="0 0 30 38" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M15 2C8.37258 2 3 7.37258 3 14C3 22.75 15 35.5 15 35.5C15 35.5 27 22.75 27 14C27 7.37258 21.6274 2 15 2Z" fill="#8C5A32" stroke="#FDFBF7" stroke-width="2.2"/>
      <circle cx="15" cy="14" r="4.5" fill="#FDFBF7"/>
    </svg>
  `,
});

export function LocationMapPicker({
  latitude,
  longitude,
  cityName,
  onSelectCoordinates,
}: LocationMapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const callbackRef = useRef(onSelectCoordinates);
  const lastCoordsRef = useRef({ latitude, longitude });

  callbackRef.current = onSelectCoordinates;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [latitude, longitude],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([latitude, longitude], {
      draggable: true,
      icon: PIN_ICON,
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      const nextLat = roundCoordinate(pos.lat);
      const nextLng = roundCoordinate(pos.lng);
      lastCoordsRef.current = { latitude: nextLat, longitude: nextLng };
      callbackRef.current(nextLat, nextLng);
    });

    map.on('click', (event: L.LeafletMouseEvent) => {
      const nextLat = roundCoordinate(event.latlng.lat);
      const nextLng = roundCoordinate(event.latlng.lng);
      marker.setLatLng([nextLat, nextLng]);
      lastCoordsRef.current = { latitude: nextLat, longitude: nextLng };
      callbackRef.current(nextLat, nextLng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(el);

    const initTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      window.clearTimeout(initTimer);
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Initialize map once on mount; external prop updates are synced below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;

    const prev = lastCoordsRef.current;
    const changed =
      Math.abs(prev.latitude - latitude) > 0.00005 ||
      Math.abs(prev.longitude - longitude) > 0.00005;

    if (changed) {
      lastCoordsRef.current = { latitude, longitude };
      marker.setLatLng([latitude, longitude]);
      map.setView([latitude, longitude], Math.max(map.getZoom(), 12), {
        animate: true,
      });
    }
  }, [latitude, longitude]);

  function handleRecenter() {
    const map = mapRef.current;
    if (!map) return;
    map.setView([latitude, longitude], 14, { animate: true });
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <p className="text-xs font-medium text-[#4C4136] dark:text-[#C5B9AA]">
            Peta Lokasi Interaktif (OpenStreetMap)
          </p>
          <p className="text-xs text-[#7C6E5F] dark:text-[#96897A]">
            Klik peta atau geser pin untuk menyesuaikan titik koordinat ({cityName}).
          </p>
        </div>

        <button
          type="button"
          onClick={handleRecenter}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#DCD2C3] bg-[#F8F5EE] px-2.5 text-xs font-medium text-[#4C4136] whitespace-nowrap transition-colors hover:bg-[#EFE8DC] dark:border-[#3A3229] dark:bg-[#191613] dark:text-[#C5B9AA] dark:hover:bg-[#2A241E]"
        >
          <Crosshair aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Pusatkan Pin</span>
        </button>
      </div>

      <div className="isolate relative z-0 overflow-hidden rounded-xl border border-[#DCD2C3] bg-[#EAE3D7] dark:border-[#3A3229] dark:bg-[#191613]">
        <div
          ref={containerRef}
          data-testid="location-map"
          aria-label="Peta interaktif pemilihan lokasi jadwal shalat"
          className="h-64 sm:h-72 w-full dark:[&_.leaflet-tile-pane]:brightness-90 dark:[&_.leaflet-tile-pane]:contrast-105"
        />
      </div>
    </div>
  );
}

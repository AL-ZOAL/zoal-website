import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { MapPin, Check, X, ZoomIn, ZoomOut, Compass, CheckCircle2, Navigation, Layers, Route, Clock3, Search, Crosshair, Utensils, ShoppingCart, Fuel, HeartPulse, Landmark, Loader2 } from 'lucide-react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { ZOAL_BRANCH } from '../constants';
import OsmFallbackMap from './OsmFallbackMap';

interface RouteGeoJsonFeature {
  type: 'Feature';
  properties: Record<string, unknown>;
  geometry: {
    type: 'LineString';
    coordinates: [number, number][];
  };
}

const MAPBOX_STYLES = {
  streets: 'mapbox://styles/mapbox/streets-v12',
  satellite: 'mapbox://styles/mapbox/satellite-streets-v12',
  terrain: 'mapbox://styles/mapbox/outdoors-v12',
} as const;

const ROUTE_SOURCE_ID = 'zoal-route';
const ROUTE_CASING_LAYER_ID = 'zoal-route-casing';
const ROUTE_LINE_LAYER_ID = 'zoal-route-line';

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character] as string
  ));

/** Draw the branch route with a dark casing, so the gold line stays visible on every style. */
function addRouteLayers(map: mapboxgl.Map, feature: RouteGeoJsonFeature) {
  if (!map.getSource(ROUTE_SOURCE_ID)) {
    map.addSource(ROUTE_SOURCE_ID, { type: 'geojson', data: feature });
  }
  if (!map.getLayer(ROUTE_CASING_LAYER_ID)) {
    map.addLayer({
      id: ROUTE_CASING_LAYER_ID,
      type: 'line',
      source: ROUTE_SOURCE_ID,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#111111', 'line-width': 9, 'line-opacity': 0.4 },
    });
  }
  if (!map.getLayer(ROUTE_LINE_LAYER_ID)) {
    map.addLayer({
      id: ROUTE_LINE_LAYER_ID,
      type: 'line',
      source: ROUTE_SOURCE_ID,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#D4AF37', 'line-width': 4.5, 'line-opacity': 0.95 },
    });
  }
}

type MapboxStyleKey = keyof typeof MAPBOX_STYLES;

export default function MapPickerPage() {
  const searchParams = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const requestId = searchParams.get('requestId') || '';
  const initialLat = parseFloat(searchParams.get('lat') || String(ZOAL_BRANCH.lat));
  const initialLng = parseFloat(searchParams.get('lng') || String(ZOAL_BRANCH.lng));
  // Resolve the UI language from the URL, persisted preference, or browser.
  // Default to English so an English storefront never opens an Arabic picker.
  const resolveIsArabic = () => {
    const urlLang = (searchParams.get('lang') || '').trim().toLowerCase();
    if (urlLang) {
      if (urlLang === 'ar' || urlLang.startsWith('ar-') || urlLang.startsWith('ar_')) return true;
      if (urlLang === 'en' || urlLang.startsWith('en-') || urlLang.startsWith('en_')) return false;
    }
    try {
      const saved =
        localStorage.getItem('zoal_language') ||
        localStorage.getItem('i18nextLng') ||
        sessionStorage.getItem('zoal_language') ||
        sessionStorage.getItem('i18nextLng');
      if (saved) {
        const n = saved.trim().toLowerCase();
        if (n === 'ar' || n.startsWith('ar-') || n.startsWith('ar_')) return true;
        if (n === 'en' || n.startsWith('en-') || n.startsWith('en_')) return false;
      }
    } catch {
      // Ignore storage access errors.
    }
    try {
      const navLang = (navigator.language || '').trim().toLowerCase();
      if (navLang.startsWith('ar')) return true;
    } catch {
      // Ignore navigator access errors.
    }
    try {
      if (window.location.pathname.startsWith('/ar') || window.location.pathname.startsWith('/ar/')) return true;
    } catch {
      // Ignore.
    }
    return false;
  };
  const isAr = resolveIsArabic();
  const mapboxToken = (import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN || '').trim();
  const hasMapboxToken = mapboxToken.startsWith('pk.');

  const [lat, setLat] = useState<number>(() => (Number.isFinite(initialLat) ? initialLat : ZOAL_BRANCH.lat));
  const [lng, setLng] = useState<number>(() => (Number.isFinite(initialLng) ? initialLng : ZOAL_BRANCH.lng));
  const [zoom, setZoom] = useState<number>(15);
  const [addressPreview, setAddressPreview] = useState<string>('');
  const [isGeocoding, setIsGeocoding] = useState<boolean>(false);
  const [isConfirmed, setIsConfirmed] = useState<boolean>(false);
  const [mapboxStyle, setMapboxStyle] = useState<MapboxStyleKey>('streets');
  const [isStyleMenuOpen, setIsStyleMenuOpen] = useState<boolean>(false);
  const [isMapboxReady, setIsMapboxReady] = useState<boolean>(false);
  const [mapboxError, setMapboxError] = useState<string>('');
  const [currentLocation, setCurrentLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [routeInfo, setRouteInfo] = useState<{ distanceKm: number; durationMin: number } | null>(null);
  const [isDirectionsActive, setIsDirectionsActive] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchSuggestions, setSearchSuggestions] = useState<Array<{ mapbox_id: string; name: string; full_address?: string; place_formatted?: string; feature_type?: string; maki?: string }>>([]);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const searchSessionRef = useRef<string>('');
  const searchAbortRef = useRef<AbortController | null>(null);
  const routeGeoJsonRef = useRef<RouteGeoJsonFeature | null>(null);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapboxMapRef = useRef<mapboxgl.Map | null>(null);
  const mapboxMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const currentLocationMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const zoalBranchMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const mapboxReadyRef = useRef(false);
  const poiMarkersRef = useRef<mapboxgl.Marker[]>([]);

  useEffect(() => {
    let isCancelled = false;
    const fetchAddress = async () => {
      setIsGeocoding(true);
      const token = (import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN || '').trim();
      const fallbackText = isAr
        ? `الموقع المحدد (${lat.toFixed(4)}, ${lng.toFixed(4)})`
        : `Selected Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;

      const withTimeout = async (url: string, timeoutMs: number) => {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), timeoutMs);
        try {
          const response = await fetch(url, { signal: controller.signal });
          if (!response.ok) throw new Error('Geocoding request failed');
          return await response.json();
        } finally {
          window.clearTimeout(timer);
        }
      };

      try {
        // Keep the address lookup bounded and never let it block map interaction.
        const mapboxPromise = token.startsWith('pk.')
          ? (() => {
              const url = new URL('https://api.mapbox.com/search/geocode/v6/reverse');
              url.searchParams.set('longitude', String(lng));
              url.searchParams.set('latitude', String(lat));
              url.searchParams.set('language', isAr ? 'ar' : 'en');
              url.searchParams.set('limit', '1');
              url.searchParams.set('access_token', token);
              return withTimeout(url.toString(), 1800);
            })()
          : Promise.reject(new Error('No Mapbox token'));

        const nominatimPromise = withTimeout(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=${isAr ? 'ar' : 'en'}`,
          2200
        );

        const result = await Promise.any([
          mapboxPromise.then((data: any) => {
            const feature = data?.features?.[0];
            const address = feature?.properties?.full_address || feature?.properties?.place_formatted || feature?.properties?.name;
            if (!address) throw new Error('No Mapbox address');
            return address;
          }),
          nominatimPromise.then((data: any) => {
            if (!data?.display_name) throw new Error('No fallback address');
            return data.display_name;
          })
        ]);

        if (!isCancelled) setAddressPreview(result);
      } catch {
        if (!isCancelled) setAddressPreview(fallbackText);
      } finally {
        if (!isCancelled) setIsGeocoding(false);
      }
    };

    const timer = window.setTimeout(fetchAddress, 100);
    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [lat, lng, isAr]);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    const token = (import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN || '').trim();
    let cancelled = false;
    let resizeTimer: number | null = null;
    let mapLoadTimer: number | null = null;
    let mapLoaded = false;

    if (!token.startsWith('pk.')) {
      // No Mapbox token: use the OpenStreetMap fallback map instead of blocking the page.
      setMapboxError('');
      setIsMapboxReady(false);
      mapboxReadyRef.current = false;
      return () => {
        cancelled = true;
        if (resizeTimer !== null) window.clearTimeout(resizeTimer);
        if (mapLoadTimer !== null) window.clearTimeout(mapLoadTimer);
      };
    }

    try {
      setMapboxError('');
      mapboxgl.accessToken = token;
      const map = new mapboxgl.Map({
        container: mapContainerRef.current,
        style: MAPBOX_STYLES.streets,
        center: [lng, lat],
        zoom,
        attributionControl: true,
        dragRotate: false,
        pitchWithRotate: false,
        failIfMajorPerformanceCaveat: false,
        antialias: true,
        maxPitch: 0
      });
      map.addControl(new mapboxgl.ScaleControl({ maxWidth: 90, unit: 'metric' }), 'bottom-left');

      const markerElement = document.createElement('div');
      markerElement.className = 'custom-map-picker-pin';
      markerElement.innerHTML = `<div class="relative flex items-center justify-center"><div class="absolute w-10 h-10 rounded-full bg-[#D4AF37]/30 animate-ping"></div><div class="w-8 h-8 rounded-full bg-black border-2 border-[#D4AF37] shadow-[0_0_20px_rgba(212,175,55,0.6)] flex items-center justify-center"><div class="w-3 h-3 rounded-full bg-[#D4AF37]"></div></div></div>`;

      const marker = new mapboxgl.Marker({ element: markerElement, draggable: true })
        .setLngLat([lng, lat])
        .addTo(map);

      // Fixed ZOAL branch marker: visible to customers and intentionally non-draggable.
      const branchElement = document.createElement('div');
      branchElement.className = 'zoal-branch-marker';
      branchElement.setAttribute('aria-label', ZOAL_BRANCH.name);
      branchElement.innerHTML = '<div style="display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none"><div style="width:38px;height:38px;border-radius:9999px;background:#111;border:2px solid #D4AF37;box-shadow:0 0 20px rgba(212,175,55,.7);display:flex;align-items:center;justify-content:center;font-size:19px">🏪</div><div style="padding:3px 7px;border-radius:9999px;background:rgba(0,0,0,.9);border:1px solid rgba(212,175,55,.55);color:#fff;font:700 10px/1.2 Inter,Arial,sans-serif;white-space:nowrap">ZOAL Branch</div></div>';
      const branchPopup = new mapboxgl.Popup({ offset: 28, closeButton: false })
        .setText(`${ZOAL_BRANCH.name} - ${ZOAL_BRANCH.address}`);

      zoalBranchMarkerRef.current = new mapboxgl.Marker({ element: branchElement, anchor: 'bottom' })
        .setLngLat([ZOAL_BRANCH.lng, ZOAL_BRANCH.lat])
        .setPopup(branchPopup)
        .addTo(map);

      mapboxMapRef.current = map;
      mapboxMarkerRef.current = marker;

      const tuneGoogleLikeLabels = () => {
        const style = map.getStyle();
        if (!style?.layers) return;
        for (const layer of style.layers) {
          const id = layer.id.toLowerCase();
          if (layer.type === 'symbol' && (id.includes('poi') || id.includes('road-label') || id.includes('place-label') || id.includes('transit'))) {
            try {
              map.setLayoutProperty(layer.id, 'text-optional', true);
            } catch {}
          }
        }
      };
      map.once('load', () => {
        mapLoaded = true;
        if (mapLoadTimer !== null) window.clearTimeout(mapLoadTimer);
        setIsMapboxReady(true);
        setMapboxError('');
        mapboxReadyRef.current = true;
        tuneGoogleLikeLabels();
        requestAnimationFrame(() => map.resize());
        window.setTimeout(() => map.resize(), 250);
      });
      map.on('error', (event) => {
        const message = event?.error?.message || 'Mapbox failed to load the map style or tiles.';
        console.error('Mapbox map error.', event?.error || event);
        if (!mapLoaded && !cancelled) {
          setIsMapboxReady(false);
          setMapboxError(isAr ? `تعذر تحميل الخريطة: ${message}` : `Mapbox map failed to load: ${message}`);
        }
      });
      map.on('style.load', () => {
        tuneGoogleLikeLabels();
        const feature = routeGeoJsonRef.current;
        if (!feature) return;
        const source = map.getSource(ROUTE_SOURCE_ID) as mapboxgl.GeoJSONSource | undefined;
        if (source) source.setData(feature);
        addRouteLayers(map, feature);
      });
      map.on('zoomend', () => setZoom(map.getZoom()));
      map.on('click', (e) => {
        const newLng = e.lngLat.lng;
        const newLat = e.lngLat.lat;
        poiMarkersRef.current.forEach((poiMarker) => poiMarker.remove());
        poiMarkersRef.current = [];
        setActiveCategory(null);
        setLat(newLat);
        setLng(newLng);
        marker.setLngLat([newLng, newLat]);
      });
      marker.on('dragend', () => {
        const position = marker.getLngLat();
        setLat(position.lat);
        setLng(position.lng);
      });

      mapLoadTimer = window.setTimeout(() => {
        if (!mapLoaded && !cancelled) {
          console.warn('Mapbox did not finish loading within the expected startup window.');
        }
      }, 1200);
    } catch (error) {
      console.error('Mapbox initialization failed.', error);
      setIsMapboxReady(false);
      mapboxReadyRef.current = false;
      setMapboxError(isAr ? 'تعذر تهيئة الخريطة.' : 'Mapbox could not initialize the map.');
    }

    return () => {
      cancelled = true;
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      if (mapboxMarkerRef.current) {
        mapboxMarkerRef.current.remove();
        mapboxMarkerRef.current = null;
      }
      if (currentLocationMarkerRef.current) {
        currentLocationMarkerRef.current.remove();
        currentLocationMarkerRef.current = null;
      }
      if (zoalBranchMarkerRef.current) {
        zoalBranchMarkerRef.current.remove();
        zoalBranchMarkerRef.current = null;
      }
      if (mapboxMapRef.current) {
        mapboxMapRef.current.remove();
        mapboxMapRef.current = null;
      }
    };
  }, [isAr]);

  useEffect(() => {
    if (mapboxMapRef.current && mapboxMarkerRef.current) {
      mapboxMapRef.current.panTo([lng, lat]);
      mapboxMarkerRef.current.setLngLat([lng, lat]);
    }
  }, [lat, lng]);

  const handleMapboxStyleChange = (styleKey: MapboxStyleKey) => {
    setMapboxStyle(styleKey);
    setIsStyleMenuOpen(false);

    const map = mapboxMapRef.current;
    if (!map || mapboxStyle === styleKey) return;

    map.setStyle(MAPBOX_STYLES[styleKey]);
  };

  const clearRoute = () => {
    const map = mapboxMapRef.current;
    if (!map) return;
    if (map.getLayer(ROUTE_LINE_LAYER_ID)) map.removeLayer(ROUTE_LINE_LAYER_ID);
    if (map.getLayer(ROUTE_CASING_LAYER_ID)) map.removeLayer(ROUTE_CASING_LAYER_ID);
    if (map.getSource(ROUTE_SOURCE_ID)) map.removeSource(ROUTE_SOURCE_ID);
    routeGeoJsonRef.current = null;
    setRouteInfo(null);
  };

  const drawRouteToSelectedLocation = async (fromLat: number, fromLng: number) => {
    const token = (import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN || '').trim();
    const map = mapboxMapRef.current;
    if (!token.startsWith('pk.') || !map) return;
    try {
      const url = new URL(`https://api.mapbox.com/directions/v5/mapbox/driving/${fromLng},${fromLat};${lng},${lat}`);
      url.searchParams.set('geometries', 'geojson');
      url.searchParams.set('overview', 'full');
      url.searchParams.set('access_token', token);
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error('Directions request failed');
      const data = await response.json();
      const route = data?.routes?.[0];
      if (!route?.geometry) throw new Error('No route found');

      const feature = { type: 'Feature', properties: {}, geometry: route.geometry } as RouteGeoJsonFeature;
      const source = map.getSource(ROUTE_SOURCE_ID) as mapboxgl.GeoJSONSource | undefined;
      if (source) source.setData(feature);
      addRouteLayers(map, feature);
      routeGeoJsonRef.current = feature;
      setRouteInfo({ distanceKm: Number((route.distance / 1000).toFixed(1)), durationMin: Math.max(1, Math.round(route.duration / 60)) });

      // Show the whole route, but only move the camera when part of it is off screen.
      const coordinates = (route.geometry.coordinates || []) as [number, number][];
      if (coordinates.length > 1) {
        const bounds = new mapboxgl.LngLatBounds(coordinates[0], coordinates[0]);
        coordinates.forEach((coordinate) => bounds.extend(coordinate));
        const view = map.getBounds();
        if (!view.contains(bounds.getSouthWest()) || !view.contains(bounds.getNorthEast())) {
          map.fitBounds(bounds, {
            padding: { top: 150, bottom: 210, left: 60, right: 60 },
            maxZoom: 16,
            duration: 900,
          });
        }
      }
    } catch (error) {
      console.warn('Unable to load driving route:', error);
      setRouteInfo(null);
    }
  };

  // Automatically preview the driving route from the fixed ZOAL branch to the selected delivery location.
  // This is intentionally independent of the customer's GPS marker: Current only supplies a selectable location.
  useEffect(() => {
    const map = mapboxMapRef.current;
    if (!mapboxReadyRef.current || !map) return;

    const distanceFromBranch = Math.hypot(
      (lng - ZOAL_BRANCH.lng) * Math.cos(((lat + ZOAL_BRANCH.lat) / 2) * Math.PI / 180),
      lat - ZOAL_BRANCH.lat
    );
    if (distanceFromBranch < 0.00015) {
      clearRoute();
      setIsDirectionsActive(false);
      return;
    }

    const timer = window.setTimeout(() => {
      void drawRouteToSelectedLocation(ZOAL_BRANCH.lat, ZOAL_BRANCH.lng);
      setIsDirectionsActive(true);
    }, 250);

    return () => window.clearTimeout(timer);
  }, [lat, lng, isMapboxReady]);

  const createSearchSession = () => {
    if (!searchSessionRef.current) {
      searchSessionRef.current = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
    return searchSessionRef.current;
  };

  const handleSearchInput = async (value: string) => {
    setSearchQuery(value);
    setIsSearchOpen(true);
    if (searchAbortRef.current) searchAbortRef.current.abort();
    if (value.trim().length < 2) {
      setSearchSuggestions([]);
      return;
    }
    const token = (import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN || '').trim();
    if (!token.startsWith('pk.')) return;
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setIsSearching(true);
    try {
      const url = new URL('https://api.mapbox.com/search/searchbox/v1/suggest');
      url.searchParams.set('q', value.trim());
      url.searchParams.set('language', isAr ? 'ar' : 'en');
      url.searchParams.set('limit', '8');
      url.searchParams.set('types', 'poi,address,street,neighborhood,locality,place');
      url.searchParams.set('country', 'SA');
      url.searchParams.set('proximity', `${lng},${lat}`);
      url.searchParams.set('session_token', createSearchSession());
      url.searchParams.set('access_token', token);
      const response = await fetch(url.toString(), { signal: controller.signal });
      if (!response.ok) throw new Error('Search failed');
      const data = await response.json();
      if (!controller.signal.aborted) setSearchSuggestions(data?.suggestions || []);
    } catch (error) {
      if ((error as Error).name !== 'AbortError') console.warn('Map search failed:', error);
    } finally {
      if (!controller.signal.aborted) setIsSearching(false);
    }
  };

  const clearPoiMarkers = () => {
    poiMarkersRef.current.forEach((marker) => marker.remove());
    poiMarkersRef.current = [];
  };

  // Show every nearby place on the map so a category search has a visible result.
  const renderPoiMarkers = (features: any[]) => {
    clearPoiMarkers();
    const bounds = new mapboxgl.LngLatBounds();
    const map = mapboxMapRef.current;
    if (!map) return bounds;

    features.forEach((feature) => {
      const coordinates = feature?.geometry?.coordinates;
      if (!Array.isArray(coordinates) || coordinates.length < 2) return;
      const [poiLng, poiLat] = coordinates as [number, number];
      const name = String(feature?.properties?.name || '');
      const address = String(feature?.properties?.full_address || feature?.properties?.place_formatted || '');

      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'zoal-poi-marker';
      element.setAttribute('aria-label', name || 'Place');
      element.style.cssText = 'background:transparent;border:0;padding:0;cursor:pointer;line-height:0';
      element.innerHTML = '<span style="display:block;width:18px;height:18px;border-radius:9999px;background:#D4AF37;border:2px solid #111;box-shadow:0 2px 10px rgba(0,0,0,.45)"></span>';

      const popup = new mapboxgl.Popup({ offset: 12, closeButton: false }).setHTML(
        `<div style="font:600 12px/1.35 Inter,Arial,sans-serif;color:#111;max-width:190px">${escapeHtml(name || 'Place')}${
          address ? `<div style="font-weight:400;font-size:11px;color:#666;margin-top:2px">${escapeHtml(address)}</div>` : ''
        }</div>`
      );

      const marker = new mapboxgl.Marker({ element, anchor: 'bottom' })
        .setLngLat([poiLng, poiLat])
        .setPopup(popup)
        .addTo(map);

      element.addEventListener('click', () => {
        setLat(poiLat);
        setLng(poiLng);
        setAddressPreview(address || name);
      });

      bounds.extend([poiLng, poiLat]);
      poiMarkersRef.current.push(marker);
    });

    return bounds;
  };

  const handleSelectSearchResult = async (suggestion: { mapbox_id: string; name?: string }) => {
    const token = (import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN || '').trim();
    if (!token.startsWith('pk.')) return;
    setIsSearching(true);
    try {
      const url = new URL(`https://api.mapbox.com/search/searchbox/v1/retrieve/${encodeURIComponent(suggestion.mapbox_id)}`);
      url.searchParams.set('language', isAr ? 'ar' : 'en');
      url.searchParams.set('session_token', createSearchSession());
      url.searchParams.set('access_token', token);
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error('Retrieve failed');
      const data = await response.json();
      const feature = data?.features?.[0];
      const coordinates = feature?.geometry?.coordinates;
      if (!Array.isArray(coordinates) || coordinates.length < 2) return;
      const [newLng, newLat] = coordinates;
      clearPoiMarkers();
      setLng(newLng);
      setLat(newLat);
      setSearchQuery(feature?.properties?.name || suggestion.name || '');
      setAddressPreview(feature?.properties?.full_address || feature?.properties?.place_formatted || '');
      setSearchSuggestions([]);
      setIsSearchOpen(false);
      setActiveCategory(null);
      mapboxMapRef.current?.flyTo({ center: [newLng, newLat], zoom: Math.max(mapboxMapRef.current.getZoom(), 16), duration: 700 });
    } catch (error) {
      console.warn('Map search selection failed:', error);
    } finally {
      setIsSearching(false);
    }
  };

  const handleCategorySearch = async (category: string) => {
    const token = (import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN || '').trim();
    if (!token.startsWith('pk.')) return;
    setActiveCategory(category);
    setIsSearching(true);
    try {
      const url = new URL('https://api.mapbox.com/search/searchbox/v1/category/' + encodeURIComponent(category));
      url.searchParams.set('language', isAr ? 'ar' : 'en');
      url.searchParams.set('limit', '10');
      url.searchParams.set('country', 'SA');
      url.searchParams.set('proximity', `${lng},${lat}`);
      url.searchParams.set('access_token', token);
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error('Category search failed');
      const data = await response.json();
      const features = Array.isArray(data?.features) ? data.features : [];
      const bounds = renderPoiMarkers(features);
      if (!bounds.isEmpty() && mapboxMapRef.current) {
        mapboxMapRef.current.fitBounds(bounds, { padding: 80, maxZoom: 15, duration: 800 });
      }
    } catch (error) {
      console.warn('Category search failed:', error);
    } finally {
      setIsSearching(false);
    }
  };

  const handleUseCurrentGPS = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const newLat = position.coords.latitude;
          const newLng = position.coords.longitude;
          setLat(newLat);
          setLng(newLng);
          setCurrentLocation({ lat: newLat, lng: newLng });
          const map = mapboxMapRef.current;
          if (map) {
            if (currentLocationMarkerRef.current) currentLocationMarkerRef.current.remove();
            const currentElement = document.createElement('div');
            currentElement.className = 'zoal-current-location-marker';
            currentElement.innerHTML = '<div style="width:24px;height:24px;border-radius:9999px;background:rgba(212,175,55,.22);border:2px solid #D4AF37;box-shadow:0 0 0 5px rgba(212,175,55,.12),0 0 18px rgba(212,175,55,.55);display:flex;align-items:center;justify-content:center"><div style="width:8px;height:8px;border-radius:9999px;background:#D4AF37;border:2px solid #111"></div></div>';
            currentLocationMarkerRef.current = new mapboxgl.Marker({ element: currentElement, anchor: 'center' })
              .setLngLat([newLng, newLat])
              .addTo(map);
            map.setCenter([newLng, newLat]);
            map.setZoom(16);
          }
        },
        () => {
          alert(isAr ? 'تعذر جلب الموقع الحالي. يرجى التحديد مباشرة على الخريطة.' : 'Unable to acquire GPS location. Please tap directly on the map.');
        },
        { enableHighAccuracy: true, timeout: 5000 }
      );
    }
  };

  const handleConfirmLocation = () => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      alert(isAr ? 'إحداثيات غير صالحة' : 'Invalid coordinates selected');
      return;
    }

    const payload = {
      type: 'LOCATION_SELECTED',
      requestId: requestId,
      confirmed: true,
      lat: lat,
      lng: lng,
      branch: {
        name: ZOAL_BRANCH.name,
        address: ZOAL_BRANCH.address,
        lat: ZOAL_BRANCH.lat,
        lng: ZOAL_BRANCH.lng,
      },
      route: routeInfo ? {
        distanceKm: routeInfo.distanceKm,
        durationMin: routeInfo.durationMin,
      } : null,
      timestamp: Date.now()
    };

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const channel = new BroadcastChannel('zoal_location_channel');
        channel.postMessage(payload);
        channel.close();
      } catch (e) {
        console.warn('BroadcastChannel emission failed:', e);
      }
    }

    try {
      localStorage.setItem('zoal_confirmed_location', JSON.stringify(payload));
    } catch (e) {
      console.warn('LocalStorage write failed:', e);
    }

    setIsConfirmed(true);

    setTimeout(() => {
      try {
        window.close();
      } catch (e) {
        // Browser prevented window.close()
      }
    }, 300);
  };

  const handleShowRoute = () => {
    if (isDirectionsActive) {
      clearRoute();
      setIsDirectionsActive(false);
      return;
    }
    if (currentLocation) {
      drawRouteToSelectedLocation(currentLocation.lat, currentLocation.lng);
      setIsDirectionsActive(true);
      return;
    }
    handleUseCurrentGPS();
  };

  useEffect(() => {
    if (!currentLocation) clearRoute();
  }, [currentLocation]);

  useEffect(() => () => {
    poiMarkersRef.current.forEach((marker) => marker.remove());
    poiMarkersRef.current = [];
  }, []);

  const handleRecenter = () => {
    if (currentLocation) {
      setLat(currentLocation.lat);
      setLng(currentLocation.lng);
      setZoom(16);
      if (mapboxMapRef.current) mapboxMapRef.current.flyTo({ center: [currentLocation.lng, currentLocation.lat], zoom: 16, duration: 700 });
    } else {
      handleUseCurrentGPS();
    }
  };

  const handleZoomIn = () => {
    const newZoom = Math.min(20, zoom + 1);
    setZoom(newZoom);
    if (mapboxMapRef.current) {
      mapboxMapRef.current.setZoom(newZoom);
    }
  };

  const handleZoomOut = () => {
    const newZoom = Math.max(10, zoom - 1);
    setZoom(newZoom);
    if (mapboxMapRef.current) {
      mapboxMapRef.current.setZoom(newZoom);
    }
  };

  const usingFallbackMap = !hasMapboxToken || !!mapboxError;

  return (
    <div className="relative w-screen h-[100dvh] min-h-[100svh] bg-[#0a0a0a] text-white flex flex-col overflow-hidden font-sans select-none" dir={isAr ? 'rtl' : 'ltr'}>
      <header className="absolute top-0 left-0 right-0 z-20 p-3 sm:p-4 bg-gradient-to-b from-black/95 via-black/80 to-transparent backdrop-blur-md flex items-center justify-between border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center">
            <MapPin className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <div>
            <h1 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-white">
              {isAr ? 'تحديد موقع التوصيل' : 'SELECT YOUR DELIVERY LOCATION'}
            </h1>
            <p className="text-[10px] text-zinc-400 font-mono">
              {isAr ? 'اضغط على الخريطة أو اسحب العلامة الذهبية' : 'Tap anywhere on map or drag the gold marker'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            try {
              window.close();
            } catch (e) {
              window.history.back();
            }
          }}
          className="p-2 text-zinc-400 hover:text-white bg-black/60 hover:bg-zinc-900 border border-white/10 rounded-full transition-colors cursor-pointer"
          title={isAr ? 'إغلاق' : 'Close'}
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      <div className="relative flex-1 min-h-0 w-full h-full z-0 touch-pan-x touch-pan-y">
        {isMapboxReady && (
          <div className="absolute top-[72px] sm:top-24 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1.5rem)] sm:w-[min(560px,calc(100%-3rem))] pointer-events-none">
            <div className="relative pointer-events-auto">
              <div className="h-12 sm:h-14 rounded-2xl bg-white text-zinc-900 shadow-[0_8px_35px_rgba(0,0,0,0.35)] flex items-center px-3 gap-2 border border-black/10">
                {isSearching ? <Loader2 className="w-5 h-5 text-zinc-500 animate-spin shrink-0" /> : <Search className="w-5 h-5 text-zinc-500 shrink-0" />}
                <input
                  value={searchQuery}
                  onChange={(e) => handleSearchInput(e.target.value)}
                  onFocus={() => setIsSearchOpen(true)}
                  onKeyDown={(e) => { if (e.key === 'Escape') setIsSearchOpen(false); }}
                  placeholder={isAr ? 'ابحث عن متجر أو مطعم أو عنوان...' : 'Search for a shop, restaurant, address...'}
                  className="flex-1 min-w-0 bg-transparent outline-none text-sm placeholder:text-zinc-400"
                  aria-label={isAr ? 'البحث في الخريطة' : 'Search map'}
                />
                {searchQuery && <button type="button" onClick={() => { setSearchQuery(''); setSearchSuggestions([]); }} className="p-1 text-zinc-400 hover:text-zinc-800"><X className="w-4 h-4" /></button>}
              </div>
              {isSearchOpen && searchSuggestions.length > 0 && (
                <div className="absolute top-[52px] sm:top-[60px] left-0 right-0 bg-white rounded-2xl shadow-2xl overflow-hidden border border-black/10">
                  {searchSuggestions.map((item) => (
                    <button key={item.mapbox_id} type="button" onClick={() => handleSelectSearchResult(item)} className="w-full px-4 py-3 text-left hover:bg-zinc-100 border-b last:border-0 border-zinc-100 flex items-start gap-3">
                      <MapPin className="w-4 h-4 mt-0.5 text-[#9b7b1f] shrink-0" />
                      <span className="min-w-0"><span className="block text-sm font-semibold truncate">{item.name}</span><span className="block text-xs text-zinc-500 truncate">{item.full_address || item.place_formatted || item.feature_type}</span></span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
              {([
                ['cafe', isAr ? 'مقاهي' : 'Cafes', Utensils],
                ['restaurant', isAr ? 'مطاعم' : 'Restaurants', Utensils],
                ['grocery', isAr ? 'بقالة' : 'Grocery', ShoppingCart],
                ['gas station', isAr ? 'وقود' : 'Fuel', Fuel],
                ['hospital', isAr ? 'مستشفيات' : 'Hospitals', HeartPulse],
                ['mosque', isAr ? 'مساجد' : 'Mosques', Landmark],
              ] as [string, string, React.ElementType][]).map(([category, label, Icon]) => (
                <button key={String(category)} type="button" onClick={() => handleCategorySearch(String(category))} className={`shrink-0 h-9 px-3 rounded-full bg-white/95 border text-[11px] font-semibold shadow-md flex items-center gap-1.5 ${activeCategory === category ? 'border-[#D4AF37] text-black' : 'border-black/10 text-zinc-700'}`}>
                  {React.createElement(Icon as React.ElementType, { className: 'w-3.5 h-3.5' })}{label}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="relative w-full h-full">
          <div
            ref={mapContainerRef}
            className="zoal-map-picker w-full h-full bg-[#0a0a0a]"
            style={{ minHeight: '100%' }}
          />

          {usingFallbackMap && (
            <OsmFallbackMap
              lat={lat}
              lng={lng}
              zoom={zoom}
              showBranch
              currentLocation={currentLocation}
              onSelect={(newLat, newLng) => {
                clearPoiMarkers();
                setActiveCategory(null);
                setLat(newLat);
                setLng(newLng);
              }}
              className="absolute inset-0 z-[1]"
            />
          )}

          {!isMapboxReady && !usingFallbackMap && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#0a0a0a]/90 pointer-events-none">
              <Loader2 className="w-6 h-6 text-[#D4AF37] animate-spin" />
              <p className="text-[10px] font-mono uppercase tracking-widest text-zinc-400">
                {isAr ? 'جاري تحميل الخريطة...' : 'Loading map...'}
              </p>
            </div>
          )}
        </div>

        {isMapboxReady && (
        <div className="absolute top-[176px] sm:top-[208px] start-3 sm:start-6 z-30">
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsStyleMenuOpen((open) => !open)}
              className="h-10 sm:h-11 px-3 sm:px-4 bg-black/90 hover:bg-zinc-900 text-white border border-[#D4AF37]/40 rounded-lg flex items-center gap-2 shadow-2xl backdrop-blur-md transition-all cursor-pointer"
              title={isAr ? 'أنماط الخريطة' : 'Map styles'}
              aria-label={isAr ? 'أنماط الخريطة' : 'Map styles'}
              aria-expanded={isStyleMenuOpen}
            >
              <Layers className="w-4 h-4 text-[#D4AF37]" />
              <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider">
                {isAr ? 'الخريطة' : 'MAP'}
              </span>
            </button>

            {isStyleMenuOpen && (
              <div className="absolute top-12 start-0 min-w-40 p-1.5 bg-black/95 border border-white/10 rounded-xl shadow-2xl backdrop-blur-xl">
                {([
                  ['streets', isAr ? 'الشوارع' : 'Streets'],
                  ['satellite', isAr ? 'القمر الصناعي' : 'Satellite'],
                  ['terrain', isAr ? 'التضاريس' : 'Terrain'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleMapboxStyleChange(key)}
                    className={`w-full px-3 py-2.5 rounded-lg text-left text-xs font-semibold transition-colors cursor-pointer ${
                      mapboxStyle === key
                        ? 'bg-[#D4AF37] text-black'
                        : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        )}

        {isMapboxReady && routeInfo && (
          <div className="absolute top-[236px] sm:top-[268px] start-3 sm:start-6 z-30 bg-black/90 border border-white/10 rounded-xl shadow-2xl backdrop-blur-xl px-3 py-2.5 min-w-[8rem]">
            <div className="text-[9px] font-mono uppercase tracking-widest text-zinc-500">
              {isAr ? 'من فرع زوال' : 'FROM ZOAL BRANCH'}
            </div>
            <div className="flex items-center gap-2 mt-1 text-xs font-bold text-white"><Route className="w-4 h-4 text-[#D4AF37]" />{routeInfo.distanceKm} km</div>
            <div className="flex items-center gap-2 mt-1 text-[10px] text-zinc-400"><Clock3 className="w-3.5 h-3.5" />{routeInfo.durationMin} min</div>
          </div>
        )}

        <div className="absolute bottom-[calc(10.75rem+env(safe-area-inset-bottom))] sm:bottom-[calc(11rem+env(safe-area-inset-bottom))] end-3 sm:end-6 z-30 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleRecenter}
            className="w-11 h-11 sm:w-11 sm:h-11 bg-black/90 hover:bg-zinc-900 text-[#D4AF37] border border-[#D4AF37]/40 rounded-full flex items-center justify-center shadow-2xl active:scale-95 transition-all cursor-pointer"
            title={isAr ? 'الموقع الحالي GPS' : 'Use GPS Location'} aria-label={isAr ? 'الموقع الحالي GPS' : 'Current location / Recenter'}
          >
            <Crosshair className="w-5 h-5" />
          </button>

          {isMapboxReady && (
            <button type="button" onClick={handleShowRoute} className={`w-10 h-10 sm:w-11 sm:h-11 bg-black/90 hover:bg-zinc-900 text-[#D4AF37] border rounded-full flex items-center justify-center shadow-2xl active:scale-95 transition-all cursor-pointer ${isDirectionsActive ? 'border-[#D4AF37] bg-[#D4AF37]/15' : 'border-[#D4AF37]/40'}`} title={isAr ? (isDirectionsActive ? 'إيقاف الاتجاهات' : 'الاتجاهات') : (isDirectionsActive ? 'Stop directions' : 'Directions')} aria-label={isAr ? (isDirectionsActive ? 'إيقاف الاتجاهات' : 'الاتجاهات') : (isDirectionsActive ? 'Stop directions' : 'Directions')}>
              {isDirectionsActive ? <X className="w-5 h-5" /> : <Route className="w-5 h-5" />}
            </button>
          )}

          <div className="flex flex-col bg-black/90 border border-white/10 rounded-lg overflow-hidden shadow-2xl min-w-[44px]">
            <button
              type="button"
              onClick={handleZoomIn}
              aria-label={isAr ? 'تكبير الخريطة' : 'Zoom in'}
              title={isAr ? 'تكبير الخريطة' : 'Zoom in'}
              className="p-2.5 sm:p-3 hover:bg-zinc-800 text-white border-b border-white/10 transition-colors cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              aria-label={isAr ? 'تصغير الخريطة' : 'Zoom out'}
              title={isAr ? 'تصغير الخريطة' : 'Zoom out'}
              className="p-2.5 sm:p-3 hover:bg-zinc-800 text-white transition-colors cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {isConfirmed && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute top-[68px] sm:top-16 left-3 right-3 sm:left-4 sm:right-4 z-40 bg-[#D4AF37] text-black p-3.5 rounded-sm shadow-2xl border border-white/20 flex items-center justify-between"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-black shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider">
              {isAr ? 'تم تأكيد الموقع! يمكنك العودة إلى صفحة الدفع الآن.' : 'Location confirmed! Return to the Checkout tab.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => window.close()}
            className="px-2.5 py-1 bg-black text-[#D4AF37] text-[10px] font-bold uppercase tracking-widest rounded-xs hover:bg-zinc-900 cursor-pointer"
          >
            {isAr ? 'إغلاق' : 'Close'}
          </button>
        </motion.div>
      )}

      <footer className="absolute bottom-0 left-0 right-0 z-20 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-6 bg-gradient-to-t from-black via-black/95 to-transparent backdrop-blur-md border-t border-white/10 flex flex-col gap-3">
        <div className="bg-zinc-950/90 border border-white/10 p-3 rounded-xs flex items-center justify-between gap-3 text-xs text-zinc-300">
          <div className="flex items-center gap-2.5 min-w-0">
            <Navigation className="w-4 h-4 text-[#D4AF37] shrink-0 animate-pulse" />
            <div className="min-w-0">
              <p className="text-[10px] text-zinc-400 uppercase tracking-widest font-mono">
                {isAr ? 'العنوان المحدد' : 'SELECTED LOCATION'}
              </p>
              <p className="text-xs font-semibold text-white truncate">
                {isGeocoding ? (isAr ? 'جاري تحديد العنوان...' : 'Resolving location...') : (addressPreview || `${lat.toFixed(4)}, ${lng.toFixed(4)}`)}
              </p>
            </div>
          </div>
          <div className="text-[10px] font-mono text-zinc-400 shrink-0 border-s border-white/10 ps-3">
            {lat.toFixed(4)}, {lng.toFixed(4)}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              try {
                window.close();
              } catch (e) {
                window.history.back();
              }
            }}
            className="w-1/3 py-3 px-4 bg-black hover:bg-zinc-900 border border-white/10 text-zinc-300 hover:text-white text-xs font-bold uppercase tracking-wider rounded-xs transition-colors cursor-pointer text-center"
          >
            {isAr ? 'إغلاق' : 'Cancel'}
          </button>

          <button
            type="button"
            onClick={handleConfirmLocation}
            className="w-2/3 py-3 px-4 bg-[#D4AF37] hover:bg-[#e2bd44] text-black text-xs font-bold uppercase tracking-wider rounded-xs transition-all cursor-pointer flex items-center justify-center gap-2 shadow-[0_10px_30px_rgba(212,175,55,0.25)] active:scale-95"
          >
            <Check className="w-4 h-4 stroke-[3]" />
            <span>{isAr ? 'تأكيد هذا الموقع' : 'USE THIS LOCATION'}</span>
          </button>
        </div>
      </footer>
    </div>
  );
}

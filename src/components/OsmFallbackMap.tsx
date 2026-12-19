import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import { ZOAL_BRANCH } from '../constants';

interface OsmFallbackMapProps {
  lat: number;
  lng: number;
  zoom: number;
  onSelect?: (lat: number, lng: number) => void;
  className?: string;
  showBranch?: boolean;
  currentLocation?: { lat: number; lng: number } | null;
}

const TILE_SIZE = 256;

function project(lat: number, lng: number, zoom: number) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const sin = Math.sin((lat * Math.PI) / 180);
  const x = ((lng + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function unproject(x: number, y: number, zoom: number) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng };
}

/**
 * Lightweight OpenStreetMap fallback map. It is used only when the Mapbox token
 * is not configured or Mapbox fails to load, so location selection still works.
 */
export default function OsmFallbackMap({
  lat,
  lng,
  zoom,
  onSelect,
  className = '',
  showBranch = false,
  currentLocation = null
}: OsmFallbackMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setSize({ width: Math.max(1, rect.width), height: Math.max(1, rect.height) });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const tileZoom = Math.min(19, Math.max(3, Math.round(zoom)));
  const tileCount = Math.pow(2, tileZoom);

  const tiles = useMemo(() => {
    if (size.width < 2 || size.height < 2) return [];
    const center = project(lat, lng, tileZoom);
    const left = center.x - size.width / 2;
    const top = center.y - size.height / 2;
    const minX = Math.floor(left / TILE_SIZE);
    const maxX = Math.floor((left + size.width) / TILE_SIZE);
    const minY = Math.floor(top / TILE_SIZE);
    const maxY = Math.floor((top + size.height) / TILE_SIZE);
    const result: Array<{ key: string; url: string; left: number; top: number }> = [];
    for (let y = minY; y <= maxY; y += 1) {
      if (y < 0 || y >= tileCount) continue;
      for (let x = minX; x <= maxX; x += 1) {
        const wrappedX = ((x % tileCount) + tileCount) % tileCount;
        result.push({
          key: `${tileZoom}/${wrappedX}/${y}`,
          url: `https://tile.openstreetmap.org/${tileZoom}/${wrappedX}/${y}.png`,
          left: x * TILE_SIZE - left,
          top: y * TILE_SIZE - top
        });
      }
    }
    return result;
  }, [lat, lng, tileZoom, tileCount, size.width, size.height]);

  const center = project(lat, lng, tileZoom);
  const leftEdge = center.x - size.width / 2;
  const topEdge = center.y - size.height / 2;

  const markerPosition = (markerLat: number, markerLng: number) => {
    const marker = project(markerLat, markerLng, tileZoom);
    const x = marker.x - leftEdge;
    const y = marker.y - topEdge;
    if (x < -24 || y < -24 || x > size.width + 24 || y > size.height + 24) return null;
    return { x, y };
  };

  const handleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!onSelect || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const offsetX = event.clientX - rect.left - rect.width / 2;
    const offsetY = event.clientY - rect.top - rect.height / 2;
    const next = unproject(center.x + offsetX, center.y + offsetY, tileZoom);
    if (!Number.isFinite(next.lat) || !Number.isFinite(next.lng)) return;
    onSelect(
      Math.max(-85, Math.min(85, next.lat)),
      Math.max(-180, Math.min(180, next.lng))
    );
  };

  const branchPosition = showBranch ? markerPosition(ZOAL_BRANCH.lat, ZOAL_BRANCH.lng) : null;
  const currentPosition = currentLocation
    ? markerPosition(currentLocation.lat, currentLocation.lng)
    : null;

  return (
    <div
      ref={containerRef}
      onClick={handleClick}
      role={onSelect ? 'button' : undefined}
      tabIndex={onSelect ? 0 : undefined}
      aria-label={onSelect ? 'OpenStreetMap location picker' : undefined}
      className={`overflow-hidden bg-[#0a0a0a] select-none ${onSelect ? 'cursor-crosshair' : ''} ${className}`}
    >
      {tiles.map((tile) => (
        <img
          key={tile.key}
          src={tile.url}
          alt=""
          draggable={false}
          loading="lazy"
          className="pointer-events-none absolute select-none"
          style={{
            left: tile.left,
            top: tile.top,
            width: TILE_SIZE,
            height: TILE_SIZE,
            filter: 'brightness(0.86) contrast(1.05) saturate(0.9)'
          }}
        />
      ))}

      {branchPosition && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
          style={{ left: branchPosition.x, top: branchPosition.y }}
          title={ZOAL_BRANCH.name}
        >
          <div className="flex flex-col items-center gap-1">
            <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#D4AF37] bg-black text-sm shadow-[0_0_14px_rgba(212,175,55,0.6)]">🏪</div>
            <span className="rounded-full border border-[#D4AF37]/50 bg-black/90 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-white whitespace-nowrap">ZOAL</span>
          </div>
        </div>
      )}

      {currentPosition && (
        <div
          className="pointer-events-none absolute z-10 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#D4AF37] bg-[#D4AF37]/25 shadow-[0_0_14px_rgba(212,175,55,0.65)]"
          style={{ left: currentPosition.x, top: currentPosition.y }}
        >
          <div className="m-auto mt-[4px] h-2 w-2 rounded-full border border-zinc-900 bg-[#D4AF37]" />
        </div>
      )}

      <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center">
        <div className="absolute h-10 w-10 rounded-full bg-[#D4AF37]/25 animate-ping" />
        <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#D4AF37] bg-black shadow-[0_0_20px_rgba(212,175,55,0.6)]">
          <MapPin className="h-4 w-4 text-[#D4AF37]" />
        </div>
      </div>

      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => event.stopPropagation()}
        className="absolute bottom-1 right-1 z-30 rounded bg-black/70 px-1.5 py-0.5 text-[8px] font-mono text-zinc-300 hover:text-white"
      >
        © OpenStreetMap
      </a>
    </div>
  );
}

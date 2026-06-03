import L from 'leaflet'
import { useEffect, useMemo } from 'react'
import { MapContainer, Marker, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet'
import { formatCommute, formatRent, scoreColor } from '../lib/format'
import { weightedMatch } from '../lib/score'
import type { GeoPoint, Meta, Property, Weights } from '../lib/types'

function coincident(a: GeoPoint, b: GeoPoint): boolean {
  return Math.abs(a.lat - b.lat) < 0.0008 && Math.abs(a.lng - b.lng) < 0.0008
}

function pinIcon(color: string, label: string, emphasized: boolean): L.DivIcon {
  const size = emphasized ? 38 : 28
  return L.divIcon({
    className: '',
    html: `<div class="marker-pin" style="width:${size}px;height:${size}px;background:${color};${
      emphasized ? 'border-color:#fff;z-index:1000;box-shadow:0 0 0 4px rgba(13,148,136,.35),0 4px 10px rgba(0,0,0,.4);' : ''
    }"><span>${label}</span></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size],
  })
}

function placeIcon(glyph: string, bg: string): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div style="display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:${bg};color:#fff;font-size:16px;border:2px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,.4)">${glyph}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  })
}

function MapController({ fitKey, points, active }: { fitKey: string; points: Property[]; active: Property | null }) {
  const map = useMap()

  useEffect(() => {
    if (points.length === 0) return
    // Skip when the map container is hidden / unsized (e.g. split view on mobile):
    // operating on a zero-size Leaflet map throws and would crash the app.
    const size = map.getSize()
    if (!size.x || !size.y) return
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]))
    map.fitBounds(bounds.pad(0.18), { animate: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey])

  useEffect(() => {
    if (!active) return
    const size = map.getSize()
    if (!size.x || !size.y) return
    map.flyTo([active.lat, active.lng], Math.max(map.getZoom(), 14), { duration: 0.6 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id])

  return null
}

export function MapView({
  properties,
  meta,
  weights,
  activeId,
  hoveredId,
  onSelect,
  onHover,
}: {
  properties: Property[]
  meta?: Meta
  weights: Weights
  activeId: string | null
  hoveredId: string | null
  onSelect: (id: string) => void
  onHover: (id: string | null) => void
}) {
  const center: [number, number] = meta ? [meta.office.lat, meta.office.lng] : [32.8822, -96.9543]
  const fitKey = useMemo(() => properties.map((p) => p.id).join(','), [properties])
  const active = properties.find((p) => p.id === activeId) ?? null

  return (
    <div className="relative h-full w-full overflow-hidden" style={{ borderRadius: 18 }}>
      <MapContainer center={center} zoom={12} className="h-full w-full" zoomControl={false} attributionControl>
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        />
        <MapController fitKey={fitKey} points={properties} active={active} />

        {/* Office + station (combined when co-located on the Verizon campus) */}
        {meta &&
          (coincident(meta.office, meta.station) ? (
            <Marker position={[meta.office.lat, meta.office.lng]} icon={placeIcon('★', 'linear-gradient(145deg,#2563eb,#1d4ed8)')} zIndexOffset={2000}>
              <Tooltip direction="top" offset={[0, -16]}>
                {meta.office.label} · {meta.station.label}
              </Tooltip>
            </Marker>
          ) : (
            <>
              <Marker position={[meta.office.lat, meta.office.lng]} icon={placeIcon('★', 'linear-gradient(145deg,#2563eb,#1d4ed8)')} zIndexOffset={2000}>
                <Tooltip direction="top" offset={[0, -14]}>{meta.office.label}</Tooltip>
              </Marker>
              <Marker position={[meta.station.lat, meta.station.lng]} icon={placeIcon('🚆', 'linear-gradient(145deg,#0ea5e9,#0284c7)')} zIndexOffset={1900}>
                <Tooltip direction="top" offset={[0, -14]}>{meta.station.label}</Tooltip>
              </Marker>
            </>
          ))}

        {properties.map((p) => {
          const match = weightedMatch(p, weights)
          const emphasized = p.id === activeId || p.id === hoveredId
          return (
            <Marker
              key={p.id}
              position={[p.lat, p.lng]}
              icon={pinIcon(scoreColor(match), String(Math.round(match)), emphasized)}
              eventHandlers={{
                click: () => onSelect(p.id),
                mouseover: () => onHover(p.id),
                mouseout: () => onHover(null),
              }}
            >
              <Popup>
                <div style={{ minWidth: 170 }}>
                  <div className="font-bold text-[13px]">{p.name}</div>
                  <div className="text-[12px]" style={{ color: 'var(--muted)' }}>{p.neighborhood}</div>
                  <div className="text-[13px] font-semibold mt-1">{formatRent(p.rent_min, p.rent_max)}</div>
                  <div className="text-[12px]">{formatCommute(p.commute_transit_min)} transit · match {Math.round(match)}</div>
                  <button className="btn btn-primary mt-2 w-full justify-center" style={{ padding: '5px 10px' }} onClick={() => onSelect(p.id)}>
                    View details
                  </button>
                </div>
              </Popup>
            </Marker>
          )
        })}
      </MapContainer>

      {/* Legend */}
      <div
        className="absolute bottom-3 left-3 z-[500] px-3 py-2.5 rounded-xl text-[11px]"
        style={{ background: 'color-mix(in srgb, var(--surface) 92%, transparent)', border: '1px solid var(--border)', backdropFilter: 'blur(8px)' }}
      >
        <div className="font-bold mb-1.5" style={{ color: 'var(--text)' }}>Match score</div>
        <div className="flex items-center gap-1.5">
          <span style={{ color: 'var(--muted)' }}>low</span>
          <div style={{ width: 90, height: 8, borderRadius: 9, background: 'linear-gradient(90deg, hsl(0 68% 45%), hsl(72 68% 45%), hsl(145 68% 45%))' }} />
          <span style={{ color: 'var(--muted)' }}>high</span>
        </div>
        <div className="flex items-center gap-3 mt-2" style={{ color: 'var(--muted)' }}>
          <span className="flex items-center gap-1"><span style={{ display: 'inline-block', width: 11, height: 11, borderRadius: 3, background: '#2563eb' }} /> Office</span>
          <span className="flex items-center gap-1"><span style={{ display: 'inline-block', width: 11, height: 11, borderRadius: 3, background: '#0284c7' }} /> Station</span>
        </div>
      </div>
    </div>
  )
}

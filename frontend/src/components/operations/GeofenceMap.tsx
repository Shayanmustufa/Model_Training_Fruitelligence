"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { includeSimulationPoint, pointBetween, type BlockStatus } from "@/lib/operations/geofencing-map";
import type { Zone, ZoneKind } from "@/lib/operations/geofencing";
import type { Boundary, Position } from "@/lib/operations/workflow";
import GeofenceDrawing from "./GeofenceDrawing";
import styles from "./geofencing.module.css";

const colors = { farm: "#28a878", block: "#e3ad48", warehouse: "#5c9cff" };
const statusColors: Record<BlockStatus, string> = {
  harvestReady: "#f2b841", assigned: "#a390fa", growing: "#43bf7d", pending: "#50b2d9", noActiveCrop: "#a3aba7",
};
type Props = {
  zones: Zone[]; focused?: string; focusRevision?: number;
  drawing?: { shape: "Polygon" | "Rectangle"; revision: number; kind: ZoneKind; farmId?: string };
  onDraw?: (boundary: Boundary | null) => void; onSelect?: (id: string) => void;
  label: string; describe?: (zone: Zone) => string; fit?: number;
  blockStatuses?: Record<string, BlockStatus>; readyOnly?: boolean; expanded?: boolean;
  simulationPath?: Position[]; onTrail?: (path: Position[]) => void; playPoint?: Position; playTrack?: Position[];
  markerLabel?: string;
  tileFallbackLabel: string; tileUnavailableLabel: string; retryTilesLabel: string;
};
const ll = ([lng, lat]: Position): L.LatLngTuple => [lat, lng];
const markerIcon = L.divIcon({ className: styles.simulationMarker, iconSize: [26, 26], iconAnchor: [13, 13] });

export default function GeofenceMap({ zones, focused, focusRevision, drawing, onDraw, onSelect, label, describe, fit,
  blockStatuses, readyOnly, expanded, simulationPath, onTrail, playPoint, playTrack, markerLabel,
  tileFallbackLabel, tileUnavailableLabel, retryTilesLabel }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const [tileStatus, setTileStatus] = useState<"loading" | "primary" | "alternate" | "unavailable">("loading");
  const [tileAttempt, setTileAttempt] = useState(0);
  const saved = useRef<L.FeatureGroup | null>(null);
  const layers = useRef(new Map<string, L.GeoJSON>());
  const hasFitted = useRef(false);
  const simulation = Boolean(onTrail);
  const isDrawing = Boolean(drawing);
  const marker = useRef<L.Marker | null>(null);
  const wasSimulating = useRef(false);
  const trailCallback = useRef(onTrail);
  const markerPosition = simulation ? simulationPath?.at(-1) : playPoint;

  useEffect(() => { trailCallback.current = onTrail; }, [onTrail]);
  useEffect(() => {
    const instance = L.map(container.current!, { scrollWheelZoom: false, worldCopyJump: true }).setView([25.108, 67.116], 14);
    saved.current = L.featureGroup().addTo(instance);
    L.control.scale({ imperial: false }).addTo(instance);
    const observer = new ResizeObserver(() => instance.invalidateSize({ pan: false }));
    observer.observe(container.current!);
    setMap(instance);
    return () => { observer.disconnect(); instance.remove(); saved.current = null; hasFitted.current = false; };
  }, []);

  useEffect(() => {
    if (!map) return;
    let failures = 0;
    let usingAlternate = false;
    let alternateLoaded = false;
    const primary = L.tileLayer("https://a.tile.opentopomap.org/{z}/{x}/{y}.png", {
      maxZoom: 17, maxNativeZoom: 17,
      attribution: 'Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, SRTM | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a>',
    });
    const alternate = L.tileLayer("https://tile.openstreetmap.de/{z}/{x}/{y}.png", {
      maxZoom: 18, maxNativeZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> | Tiles: <a href="https://www.openstreetmap.de/">OpenStreetMap.de</a>',
    });
    const activateAlternate = () => {
      if (usingAlternate) return;
      usingAlternate = true;
      failures = 0;
      primary.remove();
      setTileStatus("loading");
      alternate.addTo(map);
    };
    primary.on("tileload", () => {
      if (!usingAlternate) setTileStatus("primary");
    });
    primary.on("tileerror", () => {
      if (!usingAlternate && ++failures >= 3) activateAlternate();
    });
    alternate.on("tileload", () => { alternateLoaded = true; setTileStatus("alternate"); });
    alternate.on("tileerror", () => {
      if (!alternateLoaded && ++failures >= 3) setTileStatus("unavailable");
    });
    primary.addTo(map);
    return () => { primary.remove(); alternate.remove(); };
  }, [map, tileAttempt]);

  useEffect(() => {
    if (expanded) map?.scrollWheelZoom.enable();
    else map?.scrollWheelZoom.disable();
  }, [expanded, map]);

  useEffect(() => {
    const group = saved.current;
    if (!map || !group) return;
    group.clearLayers();
    layers.current.clear();
    for (const zone of [...zones].sort((a, b) => Number(b.kind === "farm") - Number(a.kind === "farm"))) {
      const status = blockStatuses?.[zone.id];
      const muted = readyOnly && zone.kind === "block" && status !== "harvestReady";
      const parent = zone.id === drawing?.farmId;
      const popup = document.createElement("div");
      const title = document.createElement("strong");
      const details = document.createElement("div");
      title.textContent = zone.name;
      details.textContent = describe?.(zone) ?? "";
      popup.append(title, details);
      const layer = L.geoJSON(zone.boundary, {
        interactive: !isDrawing && !simulation && !muted,
        style: {
          color: parent ? "#8bffd0" : status ? statusColors[status] : colors[zone.kind],
          dashArray: parent ? "8 5" : undefined, weight: parent ? 4 : 2,
          opacity: muted ? .25 : 1, fillOpacity: muted ? .035 : zone.kind === "farm" ? .10 : .29,
        },
      }).bindPopup(popup).addTo(group);
      layer.on("click", () => onSelect?.(zone.id));
      layers.current.set(zone.id, layer);
    }
    if (!hasFitted.current && group.getBounds().isValid()) {
      map.fitBounds(group.getBounds(), { padding: [24, 24], maxZoom: 16, animate: false });
      hasFitted.current = true;
    }
  }, [map, zones, describe, onSelect, blockStatuses, readyOnly, isDrawing, drawing?.farmId, simulation]);

  useEffect(() => {
    const group = saved.current;
    if (fit && group?.getBounds().isValid()) map?.fitBounds(group.getBounds(), { padding: [24, 24], maxZoom: 16 });
  }, [fit, map]);

  useEffect(() => {
    if (!map || isDrawing || simulation) return;
    layers.current.forEach((layer, id) => layer.setStyle({ weight: id === focused ? 4 : 2 }));
    const layer = focused && layers.current.get(focused);
    if (layer) {
      map.stop();
      map.fitBounds(layer.getBounds(), { padding: [48, 48], maxZoom: 17, duration: .6 });
      layer.openPopup();
    }
  }, [map, focused, focusRevision, isDrawing, simulation]);

  useEffect(() => {
    if (!map) return;
    const points = simulationPath?.map(ll) ?? [];
    if (points.length < 2) return;
    const line = L.polyline(points, { color: "#efaa52", weight: 4, dashArray: "7 8", interactive: false }).addTo(map);
    return () => { line.remove(); };
  }, [map, simulationPath]);

  const hasMarker = Boolean(markerPosition);
  useEffect(() => {
    if (!map || !hasMarker) return;
    const dot = L.marker(map.getCenter(), { icon: markerIcon, title: markerLabel, alt: markerLabel, draggable: simulation, keyboard: simulation, zIndexOffset: 900 }).addTo(map);
    marker.current = dot;
    const sample = (event: L.LeafletEvent) => {
      const position = (event.target as L.Marker).getLatLng().wrap();
      return [position.lng, position.lat] as Position;
    };
    let trail: Position[] = [];
    let last = 0;
    dot.on("dragstart", event => { trail = [sample(event)]; last = 0; });
    dot.on("drag", event => {
      if (performance.now() - last < 50) return;
      last = performance.now();
      trail = includeSimulationPoint(trail, sample(event));
    });
    dot.on("dragend", event => trailCallback.current?.(includeSimulationPoint(trail, sample(event))));
    return () => { dot.remove(); marker.current = null; };
  }, [map, hasMarker, simulation, markerLabel]);

  useEffect(() => {
    const dot = marker.current;
    if (!map || !dot || !markerPosition) return;
    if (simulation || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      dot.setLatLng(ll(markerPosition));
      if (simulation && !wasSimulating.current) {
        map.closePopup();
      }
      if (simulation) map.panInside(ll(markerPosition), { padding: [45, 45] });
      wasSimulating.current = simulation;
      return;
    }
    const initial = dot.getLatLng();
    const points: Position[] = [[initial.lng, initial.lat], ...(playTrack ?? [markerPosition])];
    const distances = points.slice(1).map((point, i) => map.distance(ll(points[i]), ll(point)));
    const length = distances.reduce((sum, distance) => sum + distance, 0);
    const start = performance.now();
    let frame: number;
    const animate = (now: number) => {
      const progress = Math.min((now - start) / 480, 1);
      let remaining = progress * length;
      let segment = 0;
      while (segment < distances.length - 1 && remaining > distances[segment]) remaining -= distances[segment++];
      const fraction = distances[segment] > 0 ? remaining / distances[segment] : 1;
      dot.setLatLng(ll(pointBetween(points[segment], points[segment + 1], fraction)));
      if (progress < 1) frame = requestAnimationFrame(animate);
      else map.panInside(ll(markerPosition), { padding: [42, 42] });
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [map, markerPosition, playTrack, simulation]);

  useEffect(() => { if (!simulation) wasSimulating.current = false; }, [simulation]);

  return <div className={styles.mapSurface}>
    <div ref={container} className={styles.leaflet} aria-label={label} />
    {(tileStatus === "alternate" || tileStatus === "unavailable") && <div className={styles.tileStatus} role="status">
      <span>{tileStatus === "alternate" ? tileFallbackLabel : tileUnavailableLabel}</span>
      {tileStatus === "unavailable" && <button type="button" className={styles.tileRetry} onClick={() => {
        setTileStatus("loading"); setTileAttempt(attempt => attempt + 1);
      }}>{retryTilesLabel}</button>}
    </div>}
    {map && drawing && onDraw && <GeofenceDrawing key={drawing.revision} map={map} shape={drawing.shape}
      kind={drawing.kind} zones={zones} farmId={drawing.farmId} onDraw={onDraw} />}
  </div>;
}

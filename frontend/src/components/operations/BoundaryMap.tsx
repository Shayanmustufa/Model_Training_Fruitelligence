"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "@geoman-io/leaflet-geoman-free";
import "leaflet/dist/leaflet.css";
import "@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css";
import type { Boundary, CultivationPlot, Facility } from "@/lib/operations/workflow";

export default function BoundaryMap({ farm, plot, plots, facilities, onDraw, preview, focusedBlock }: { farm?: Boundary; plot?: Boundary; plots?: CultivationPlot[]; facilities?: Facility[]; onDraw: (boundary: Boundary) => void; preview: boolean; focusedBlock?: string }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const saved = useRef<L.FeatureGroup | null>(null);
  const proposal = useRef<L.Polygon | null>(null);
  useEffect(() => {
    const instance = L.map(container.current!, { scrollWheelZoom: false });
    if (preview) {
      instance.setView([24.857793, 67.265532], 18);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxNativeZoom: 19,
        maxZoom: 22,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(instance);
    } else {
      instance.setView([25.11, 67.11], 14);
    }
    map.current = instance;
    saved.current = L.featureGroup().addTo(instance);
    L.control.scale({ imperial: false }).addTo(instance);
    const onCreate = ({ layer }: { layer: L.Layer }) => {
      if (!(layer instanceof L.Polygon)) return;
      proposal.current?.remove();
      proposal.current = layer;
      const publish = () => onDraw(layer.toGeoJSON().geometry as Boundary);
      layer.on("pm:edit", publish);
      publish();
    };
    instance.on("pm:create", onCreate);
    return () => { instance.remove(); map.current = null; proposal.current = null; };
  }, [onDraw, preview]);

  useEffect(() => {
    const layers = saved.current;
    if (!layers) return;
    layers.clearLayers();
    for (const [boundary, color] of [[farm, "#245e43"], [plot, "#b16a24"]] as const) {
      if (boundary) L.geoJSON(boundary, { style: { color, fillOpacity: 0.16 }, pmIgnore: true }).addTo(layers);
    }
    for (const item of plots ?? []) {
      const boundary = item.boundaries.at(-1);
      if (!boundary) continue;
      const label = document.createElement("span");
      label.textContent = item.name;
      L.geoJSON(boundary, { style: { color: "#805c9d", fillOpacity: 0.18 }, pmIgnore: true }).bindTooltip(label).addTo(layers);
    }
    for (const facility of facilities ?? []) {
      if (!facility.position) continue;
      const [lng, lat] = facility.position;
      const label = document.createElement("span");
      label.textContent = facility.name;
      L.circleMarker([lat, lng], { radius: 7, color: "#256381", pmIgnore: true }).bindTooltip(label).addTo(layers);
    }
  }, [farm, plot, plots, facilities, onDraw]);

  useEffect(() => {
    const boundary = plots?.find(item => item.id === focusedBlock)?.boundaries.at(-1);
    if (boundary) map.current?.fitBounds(L.geoJSON(boundary).getBounds(), { padding: [16, 16], maxZoom: 18 });
  }, [focusedBlock, plots]);

  function draw(shape: "Polygon" | "Rectangle") {
    proposal.current?.remove();
    proposal.current = null;
    map.current?.pm.enableDraw(shape, { allowSelfIntersection: false, snappable: false });
  }

  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => draw("Polygon")}>Draw polygon</button>
      <button type="button" onClick={() => draw("Rectangle")}>Draw rectangle</button>
      <button type="button" onClick={() => proposal.current?.pm.toggleEdit({ allowSelfIntersection: false })}>Edit drawing</button>
      <button type="button" onClick={() => {
        const bounds = saved.current?.getBounds();
        if (bounds?.isValid()) map.current?.fitBounds(bounds, { padding: [16, 16], maxZoom: 17 });
      }}>Fit saved locations</button>
      <button type="button" onClick={() => {
        map.current?.pm.disableDraw();
        proposal.current?.remove();
        proposal.current = null;
      }}>Clear drawing</button>
    </div>
    <div ref={container} className="isolate h-72 rounded-xl border border-emerald-200 bg-emerald-50" aria-label="Farm boundary map" />
    <p className="text-sm text-stone-600">{preview && "Street tiles need an internet connection. "}Green marks the farm and ochre marks the cultivation plot. Save a drawing using the boundary form.</p>
  </div>;
}

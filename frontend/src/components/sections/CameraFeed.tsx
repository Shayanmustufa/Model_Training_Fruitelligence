"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, RefreshCw, AlertCircle } from "lucide-react";

const PREFERRED = /droidcam|iriun|camo/i;

interface CameraFeedProps {
  onCapture: (blob: Blob, url: string) => void;
  disabled?: boolean;
}

export default function CameraFeed({ onCapture, disabled = false }: CameraFeedProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState<string>("");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  const loadDevices = async () => {
    try {
      // Permission must be granted before labels are visible
      const tmp = await navigator.mediaDevices.getUserMedia({ video: true });
      tmp.getTracks().forEach((t) => t.stop());

      const cams = (await navigator.mediaDevices.enumerateDevices()).filter(
        (d) => d.kind === "videoinput"
      );
      setDevices(cams);

      const saved = localStorage.getItem("cameraLabel");
      const pick =
        cams.find((c) => c.label === saved) ||
        cams.find((c) => PREFERRED.test(c.label)) ||
        cams[0];
      if (pick) setDeviceId(pick.deviceId);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to access camera.");
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadDevices();
    navigator.mediaDevices.addEventListener("devicechange", loadDevices);
    return () =>
      navigator.mediaDevices.removeEventListener("devicechange", loadDevices);
  }, []);

  useEffect(() => {
    if (!deviceId) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(false);
    (async () => {
      try {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            deviceId: { exact: deviceId },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setError("");
      } catch (e: unknown) {
        setError(e instanceof Error ? `Could not open camera: ${e.message}` : "Could not open camera.");
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [deviceId]);

  const capture = () => {
    const v = videoRef.current;
    if (!v?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(v, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          onCapture(blob, URL.createObjectURL(blob));
        }
      },
      "image/jpeg",
      0.95
    );
  };

  return (
    <div className="flex flex-col gap-4 w-full h-full relative group">
      {error && (
        <div className="flex items-center gap-2 p-3 text-sm text-red-600 bg-red-50/50 rounded-xl border border-red-100">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {/* Video Container */}
      <div className="relative w-full aspect-[4/3] bg-background-alt/50 rounded-2xl overflow-hidden border border-border/10 flex items-center justify-center">
        {!ready && !error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-foreground-muted">
            <RefreshCw className="w-6 h-6 animate-spin mb-3 text-primary/70" />
            <p className="text-sm font-medium">Initializing camera...</p>
          </div>
        )}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          onLoadedData={() => setReady(true)}
          className={`w-full h-full object-cover transition-opacity duration-300 ${
            ready ? "opacity-100" : "opacity-0"
          }`}
        />

        {/* Floating Capture Button overlay */}
        <div className="absolute bottom-4 left-0 right-0 flex justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
          <button
            onClick={capture}
            disabled={!ready || disabled}
            type="button"
            className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-white/90 backdrop-blur-md shadow-lg text-primary font-semibold text-sm border border-white/20 hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:hover:scale-100 cursor-pointer"
          >
            <Camera className="w-5 h-5" />
            Capture Photo
          </button>
        </div>
      </div>

      {/* Device Selector */}
      {devices.length > 0 && (
        <div className="flex justify-between items-center bg-white border border-border/10 rounded-xl px-4 py-2.5 shadow-sm">
          <span className="text-xs font-semibold text-foreground-muted uppercase tracking-wider">
            Source
          </span>
          <select
            value={deviceId}
            onChange={(e) => {
              setDeviceId(e.target.value);
              const label = devices.find((d) => d.deviceId === e.target.value)?.label;
              if (label) localStorage.setItem("cameraLabel", label);
            }}
            className="text-sm font-medium text-foreground bg-transparent outline-none cursor-pointer hover:text-primary transition-colors focus:ring-0 truncate max-w-[200px] sm:max-w-[300px]"
          >
            {devices.map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || "Camera"}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

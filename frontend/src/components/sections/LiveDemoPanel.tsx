"use client";

import React from "react";
import { X, Camera as CameraIcon } from "lucide-react";
import { useLiveDemo } from "../layout/LiveDemoLayout";
import CameraFeed from "./CameraFeed";

export default function LiveDemoPanel() {
  const { setIsLiveDemo, setCapturedImage } = useLiveDemo();

  return (
    <div className="flex flex-col h-full bg-background-alt/30">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border/10 bg-white">
        <div className="flex items-center gap-2 text-primary font-semibold">
          <CameraIcon className="w-5 h-5" />
          <span>Live Camera</span>
        </div>
        <button
          onClick={() => setIsLiveDemo(false)}
          className="p-2 text-foreground-muted hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Camera Feed Area */}
      <div className="p-6 flex-1">
        <div className="h-[300px] w-full">
          <CameraFeed 
            onCapture={(blob, url) => setCapturedImage({ blob, url })} 
          />
        </div>
        <p className="text-center text-xs text-foreground-muted mt-4">
          Click &quot;Capture Photo&quot; to send the image to the classifier on the left.
        </p>
      </div>
    </div>
  );
}

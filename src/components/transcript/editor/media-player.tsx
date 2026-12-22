"use client";

import {
  useRef,
  useState,
  type MouseEvent,
  type RefObject,
  type SyntheticEvent,
} from "react";
import { ChevronDown, Eraser, Lock, Pause, Play, ShieldCheck } from "lucide-react";
import { formatTimestamp } from "@/lib/transcript/transcript-export";
import { cn } from "@/lib/utils";
import { c, F } from "./theme";

type VideoMode = "source" | "shareable";

const WAVE = Array.from({ length: 72 }, (_, i) => {
  const a =
    Math.sin(i * 0.7) * 0.5 +
    Math.sin(i * 0.23) * 0.35 +
    Math.sin(i * 0.9) * 0.18;
  return 0.22 + Math.abs(a) * 0.72;
});

function Segmented({
  value,
  onChange,
  options,
  fill,
}: {
  value: VideoMode;
  onChange: (value: VideoMode) => void;
  options: [VideoMode, string][];
  fill?: boolean;
}) {
  return (
    <div
      className={cn("pd-segmented", fill && "pd-segmented--fill")}
      role="group"
    >
      {options.map(([val, label]) => (
        <button
          key={val}
          type="button"
          onClick={() => onChange(val)}
          className={cn(
            "pd-btn pd-segmented-btn",
            value === val && "pd-segmented-btn--active",
          )}
          aria-pressed={value === val}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function SourceVideo({
  playing,
  t,
  toggle,
  name,
  compact,
  mediaUrl,
  mediaFileName,
  mediaKind,
  mediaRef,
  onTime,
  onPlayState,
  onDuration,
}: {
  playing: boolean;
  t: number;
  toggle: () => void;
  name?: string;
  compact: boolean;
  mediaUrl?: string | null;
  mediaFileName?: string | null;
  mediaKind: "audio" | "video";
  mediaRef: RefObject<HTMLMediaElement | null>;
  onTime?: (seconds: number) => void;
  onPlayState?: (playing: boolean) => void;
  onDuration?: (seconds: number) => void;
}) {
  const [collapsed, setCollapsed] = useState(true);
  const [trackedCompact, setTrackedCompact] = useState(compact);
  if (trackedCompact !== compact) {
    setTrackedCompact(compact);
    if (compact) setCollapsed(true);
  }
  const [mode, setMode] = useState<VideoMode>("source");
  const share = mode === "shareable";
  const label = mediaFileName || "interview.mp4";
  const isAudio = mediaKind === "audio";

  // A single media element, kept mounted whether the panel is open or collapsed,
  // so the audio bar and this panel always play the exact same clock.
  const mediaEvents = {
    src: mediaUrl ?? undefined,
    preload: "metadata",
    onTimeUpdate: (e: SyntheticEvent<HTMLMediaElement>) => onTime?.(e.currentTarget.currentTime),
    onPlay: () => onPlayState?.(true),
    onPause: () => onPlayState?.(false),
    onEnded: () => onPlayState?.(false),
    onLoadedMetadata: (e: SyntheticEvent<HTMLMediaElement>) => {
      const d = e.currentTarget.duration;
      if (Number.isFinite(d)) onDuration?.(d);
    },
  };
  const mediaEl = mediaUrl ? (
    isAudio ? (
      <audio
        ref={mediaRef as RefObject<HTMLAudioElement | null>}
        {...mediaEvents}
        controls
        style={{ width: "100%", display: "block" }}
      />
    ) : (
      <video
        ref={mediaRef as RefObject<HTMLVideoElement | null>}
        {...mediaEvents}
        controls
        style={{
          width: "100%",
          height: "100%",
          display: "block",
          objectFit: "cover",
        }}
      />
    )
  ) : null;

  return (
    <>
      <button
        onClick={() => setCollapsed(false)}
        className="pd-btn pd-video-collapsed"
        style={{
          position: "fixed",
          right: 24,
          bottom: 94,
          zIndex: 30,
          display: collapsed ? "flex" : "none",
          alignItems: "center",
          gap: 9,
          background: c.ink,
          color: "#fff",
          border: "none",
          borderRadius: 99,
          padding: "8px 15px 8px 9px",
          cursor: "pointer",
          fontFamily: F.ui,
          fontWeight: 600,
          fontSize: 12.5,
          boxShadow: "0 8px 22px rgba(28,33,27,.28)",
        }}
      >
        <span
          onClick={(e) => {
            e.stopPropagation();
            toggle();
          }}
          style={{
            display: "grid",
            placeItems: "center",
            width: 24,
            height: 24,
            borderRadius: 99,
            background: c.peridot,
          }}
        >
          {playing ? (
            <Pause size={11} fill="#fff" color="#fff" />
          ) : (
            <Play
              size={11}
              fill="#fff"
              color="#fff"
              style={{ marginLeft: 1 }}
            />
          )}
        </span>
        <span className="pd-video-collapsed-label">
          {isAudio ? "Source audio" : "Source video"}
        </span>{" "}
        <span
          style={{ fontFamily: F.mono, color: c.peridotGlow, fontWeight: 500 }}
        >
          {formatTimestamp(t)}
        </span>
      </button>

      <div
        className="pd-video-panel"
        style={{
          position: "fixed",
          right: 24,
          bottom: 94,
          zIndex: 30,
          width: 300,
          display: collapsed ? "none" : "block",
          background: c.surface,
          borderRadius: 14,
          border: `1px solid ${c.lineStrong}`,
          boxShadow: "0 14px 38px rgba(28,33,27,.22)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "9px 8px 9px 12px",
            borderBottom: `1px solid ${c.line}`,
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: 99,
              background: "#D5483B",
            }}
          />
          <span style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: 0.2 }}>
            Source recording
          </span>
          <span style={{ fontSize: 10.5, color: c.muted, fontFamily: F.mono }}>
            {label}
          </span>
          <div style={{ flex: 1 }} />
          <button
            onClick={() => setCollapsed(true)}
            className="pd-btn"
            title="Minimize"
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: c.muted,
              padding: 3,
              display: "grid",
              placeItems: "center",
              borderRadius: 6,
            }}
          >
            <ChevronDown size={16} />
          </button>
        </div>
        <div style={{ padding: "10px 11px 0" }}>
          <Segmented
            fill
            value={mode}
            onChange={setMode}
            options={[
              ["source", "What you see"],
              ["shareable", "Shareable export"],
            ]}
          />
        </div>
        <div style={{ padding: 11 }}>
          <div
            style={{
              position: "relative",
              borderRadius: 10,
              overflow: "hidden",
              aspectRatio: isAudio ? "auto" : "16 / 9",
              background: "#1a1a1d",
              minHeight: isAudio ? 72 : undefined,
            }}
          >
            {mediaUrl ? (
              mediaEl
            ) : (
              <>
                <VideoScene share={share} name={name} />
                <div
                  style={{
                    position: "absolute",
                    top: 8,
                    left: 8,
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    background: share
                      ? "rgba(220,38,38,.94)"
                      : "rgba(26,26,28,.72)",
                    color: "#fff",
                    borderRadius: 6,
                    padding: "3px 7px",
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: 0.3,
                  }}
                >
                  {share ? (
                    <>
                      <Eraser size={10} /> Redacted for sharing
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={10} /> Untouched source
                    </>
                  )}
                </div>
                <div
                  style={{
                    position: "absolute",
                    bottom: 8,
                    right: 8,
                    fontFamily: F.mono,
                    fontSize: 11,
                    color: "#fff",
                    background: "rgba(28,33,27,.6)",
                    padding: "2px 6px",
                    borderRadius: 5,
                  }}
                >
                  {formatTimestamp(t)}
                </div>
                <button
                  onClick={toggle}
                  title={playing ? "Pause" : "Play"}
                  style={{
                    position: "absolute",
                    inset: 0,
                    display: "grid",
                    placeItems: "center",
                    background: "transparent",
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  {!playing && (
                    <span
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 99,
                        background: "rgba(255,255,255,.94)",
                        display: "grid",
                        placeItems: "center",
                        boxShadow: "0 4px 14px rgba(0,0,0,.32)",
                      }}
                    >
                      <Play
                        size={18}
                        fill={c.ink}
                        color={c.ink}
                        style={{ marginLeft: 2 }}
                      />
                    </span>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
        <div
          style={{
            padding: "0 13px 13px",
            display: "flex",
            alignItems: "flex-start",
            gap: 7,
          }}
        >
          <span
            style={{
              color: share ? c.amber : c.peridot,
              marginTop: 1,
              flexShrink: 0,
              display: "grid",
              placeItems: "center",
            }}
          >
            {share ? <Eraser size={13} /> : <Lock size={13} />}
          </span>
          <p
            style={{
              fontSize: 11.5,
              color: c.inkSoft,
              lineHeight: 1.5,
              margin: 0,
            }}
          >
            {share
              ? "Faces blurred, names dropped. This is the copy teammates and exports get."
              : "The original, faces and voices intact. Only people you give access can open it."}
          </p>
        </div>
      </div>
    </>
  );
}

function VideoScene({ share, name }: { share: boolean; name?: string }) {
  return (
    <svg
      viewBox="0 0 320 180"
      preserveAspectRatio="xMidYMid slice"
      style={{ width: "100%", height: "100%", display: "block" }}
    >
      <defs>
        <linearGradient id="vbg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a3a40" />
          <stop offset="1" stopColor="#191919" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill="url(#vbg)" />
      <rect
        x="16"
        y="16"
        width="74"
        height="128"
        rx="6"
        fill="#ffffff"
        opacity="0.05"
      />
      <circle cx="262" cy="34" r="58" fill="#ffffff" opacity="0.045" />
      <g style={{ filter: share ? "blur(7px)" : "none" }}>
        <path d="M64 180 q96 -66 192 0 Z" fill="#6b7689" />
        <path d="M78 180 q82 -52 164 0 Z" fill="#7e899d" />
        <rect x="148" y="98" width="24" height="24" rx="9" fill="#c79f88" />
        <circle cx="160" cy="76" r="35" fill="#d9b094" />
        <path
          d="M125 72 q3 -43 35 -43 q32 0 35 43 q-9 -19 -35 -19 q-26 0 -35 19Z"
          fill="#3c2e26"
        />
        <ellipse cx="149" cy="74" rx="2.6" ry="3.3" fill="#3c2e26" />
        <ellipse cx="171" cy="74" rx="2.6" ry="3.3" fill="#3c2e26" />
        <path
          d="M151 88 q9 6 18 0"
          stroke="#b07d62"
          strokeWidth="2.3"
          fill="none"
          strokeLinecap="round"
        />
      </g>
      <g>
        <rect
          x="14"
          y="146"
          width="196"
          height="26"
          rx="6"
          fill="rgba(8,10,14,0.6)"
        />
        {share ? (
          <>
            <rect x="22" y="153" width="74" height="11" rx="3" fill="#aeb6c2" />
            <rect x="102" y="155" width="40" height="7" rx="3" fill="#7f8895" />
          </>
        ) : (
          <>
            <text
              x="22"
              y="160"
              fill="#fff"
              fontSize="13"
              fontWeight="700"
              style={{ fontFamily: F.ui }}
            >
              {name}
            </text>
            <text
              x="22"
              y="170"
              fill="#c2c8d2"
              fontSize="8.5"
              fontWeight="500"
              style={{ fontFamily: F.ui, letterSpacing: 0.3 }}
            >
              VP OF PRODUCT · CLEARWATER
            </text>
          </>
        )}
      </g>
    </svg>
  );
}

export function AudioBar({
  playing,
  toggle,
  t,
  onScrub,
  duration,
}: {
  playing: boolean;
  toggle: () => void;
  t: number;
  onScrub: (seconds: number) => void;
  duration: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const scrub = (e: MouseEvent) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    onScrub(
      Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * duration,
    );
  };
  const prog = t / duration;
  return (
    <footer
      className="pd-audio"
      style={{
        height: 78,
        flexShrink: 0,
        borderTop: `1px solid ${c.line}`,
        background: c.surface,
        display: "flex",
        alignItems: "center",
        gap: 18,
        padding: "0 24px",
      }}
    >
      <button
        onClick={toggle}
        className="pd-btn"
        style={{
          width: 42,
          height: 42,
          flexShrink: 0,
          borderRadius: 999,
          border: "none",
          background: c.ink,
          color: "#fff",
          cursor: "pointer",
          display: "grid",
          placeItems: "center",
        }}
      >
        {playing ? (
          <Pause size={17} fill="#fff" />
        ) : (
          <Play size={17} fill="#fff" style={{ marginLeft: 2 }} />
        )}
      </button>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 5,
          flex: 1,
          minWidth: 0,
        }}
      >
        <div
          ref={ref}
          onClick={scrub}
          style={{
            display: "flex",
            alignItems: "flex-end",
            gap: 2,
            height: 34,
            cursor: "pointer",
          }}
        >
          {WAVE.map((h, i) => {
            const played = i / WAVE.length <= prog;
            return (
              <div
                key={i}
                className="pd-bar"
                style={{
                  flex: 1,
                  height: `${h * 100}%`,
                  minWidth: 2,
                  borderRadius: 2,
                  background: played ? c.peridot : c.lineStrong,
                }}
              />
            );
          })}
        </div>
        <div
          className="pd-audio-times"
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontFamily: F.mono,
            fontSize: 11,
            color: c.muted,
          }}
        >
          <span style={{ color: c.peridotDeep, fontWeight: 500 }}>
            {formatTimestamp(t)}
          </span>
          <span
            className="pd-audio-caption"
            style={{ display: "flex", alignItems: "center", gap: 6 }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: 99,
                background: c.peridot,
                display: "inline-block",
              }}
            />
            source recording — the ground truth behind every citation
          </span>
          <span>{formatTimestamp(duration)}</span>
        </div>
      </div>
    </footer>
  );
}

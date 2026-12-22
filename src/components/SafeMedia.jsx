import React from "react";

export function toEmbedUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return null;
  const url = rawUrl.trim();
  try {
    const parsed = new URL(url, window.location.origin);
    const host = parsed.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = parsed.pathname.replace(/^\//, "");
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      const v = parsed.searchParams.get("v");
      if (v) return `https://www.youtube-nocookie.com/embed/${v}`;
      const embed = /^\/embed\/([^/]+)/.exec(parsed.pathname);
      if (embed) return `https://www.youtube-nocookie.com/embed/${embed[1]}`;
    }
    if (host === "vimeo.com") {
      const id = /^\/(\d+)/.exec(parsed.pathname)?.[1];
      if (id) return `https://player.vimeo.com/video/${id}`;
    }
    return null;
  } catch {
    return null;
  }
}

const protect = (event) => event.preventDefault();

export function SafeVideo({ src, title, className = "" }) {
  if (!src) return <p className="muted-note">Video belum tersedia.</p>;
  const embed = toEmbedUrl(src);
  if (embed)
    return (
      <div className={`safe-video-wrap ${className}`.trim()}>
        <iframe
          className="safe-video-frame"
          src={embed}
          title={title || "Video pembelajaran"}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
        <p className="safe-media-note">
          Diputar di dalam aplikasi · tidak diarahkan ke situs eksternal.
        </p>
      </div>
    );
  return (
    <div className={`safe-video-wrap ${className}`.trim()}>
      <video
        className="safe-video"
        controls
        controlsList="nodownload noplaybackrate noremoteplayback"
        disablePictureInPicture
        playsInline
        preload="metadata"
        onContextMenu={protect}
        title={title || "Video pembelajaran"}
      >
        <source src={src} />
        Browser tidak mendukung pemutar video.
      </video>
      <p className="safe-media-note">
        Streaming aman · unduh dinonaktifkan · hanya diputar di aplikasi.
      </p>
    </div>
  );
}

export function SafeAudio({ src, title, className = "" }) {
  if (!src) return <p className="muted-note">Audio belum tersedia.</p>;
  return (
    <div className={`safe-audio-wrap ${className}`.trim()}>
      <audio
        className="safe-audio"
        controls
        controlsList="nodownload noplaybackrate"
        preload="metadata"
        onContextMenu={protect}
        title={title || "Audio listening"}
      >
        <source src={src} />
        Browser tidak mendukung pemutar audio.
      </audio>
      <p className="safe-media-note">
        Audio hanya dapat diputar di aplikasi · bisa diulang bebas.
      </p>
    </div>
  );
}

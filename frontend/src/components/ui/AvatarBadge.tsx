"use client";

import { useState } from "react";
import { sanitizeAvatarUrl } from "@/lib/avatar-url";

interface AvatarBadgeProps {
  fullName: string;
  profilePicture: string | null | undefined;
  size?: "sm" | "lg";
}

function extractInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "IG";
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AvatarBadge({
  fullName,
  profilePicture,
  size = "sm",
}: AvatarBadgeProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const safeUrl = sanitizeAvatarUrl(profilePicture);
  const showImage = Boolean(safeUrl && failedUrl !== safeUrl);

  const dimensionClass =
    size === "lg" ? "h-16 w-16 text-lg" : "h-9 w-9 text-xs";

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-border-default bg-subtle font-semibold text-brand-primary ${dimensionClass}`}
    >
      {showImage && safeUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- User-supplied external avatar URLs (http/https <= 255) cannot be statically allowlisted in next/image remotePatterns.
        <img
          src={safeUrl}
          alt={fullName}
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(safeUrl)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{extractInitials(fullName)}</span>
      )}
    </div>
  );
}

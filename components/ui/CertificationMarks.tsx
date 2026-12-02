import Image from "next/image";

/**
 * Official Indian statutory registration marks shown on the export page:
 * - FSSAI (Food Safety and Standards Authority of India)
 * - MSME (Ministry of Micro, Small & Medium Enterprises, Government of India)
 *
 * The two logos have very different shapes: FSSAI is a wide 2:1 wordmark, while
 * the MSME (Udyam) badge is a round 1:1 emblem. Each one therefore gets a box
 * that matches its own aspect ratio — dropping the round badge into the wide
 * wordmark plate squashes it into an unreadable ellipse.
 */

export function FssaiMark({ className = "h-auto w-full object-contain" }: { className?: string; width?: number; height?: number }) {
  return (
    <Image
      src="/images/fssai-logo.png"
      alt="FSSAI Logo"
      width={120}
      height={60}
      className={className}
    />
  );
}

export function MsmeMark({ className = "h-full w-full object-contain" }: { className?: string; width?: number; height?: number }) {
  return (
    <Image
      src="/images/msme-logo.svg"
      alt="MSME (Udyam) Logo"
      width={120}
      height={120}
      className={className}
    />
  );
}

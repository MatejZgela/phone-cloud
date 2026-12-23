import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

export function DownloadIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M8 2.5v7.5m0 0-3-3m3 3 3-3M2.5 11.5v1a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function GitHubIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" {...props}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8 1.3a6.7 6.7 0 0 0-2.12 13.06c.34.06.46-.15.46-.32v-1.26c-1.86.4-2.25-.79-2.25-.79-.3-.78-.74-.98-.74-.98-.61-.42.04-.41.04-.41.67.05 1.03.69 1.03.69.6 1.03 1.57.73 1.95.56.06-.43.23-.73.42-.9-1.49-.17-3.05-.74-3.05-3.3 0-.73.26-1.33.69-1.8-.07-.17-.3-.85.07-1.78 0 0 .56-.18 1.84.69a6.4 6.4 0 0 1 3.36 0c1.28-.87 1.84-.69 1.84-.69.37.93.14 1.61.07 1.78.43.47.69 1.07.69 1.8 0 2.57-1.57 3.13-3.06 3.3.24.21.46.62.46 1.24v1.84c0 .18.12.39.46.32A6.7 6.7 0 0 0 8 1.3Z"
      />
    </svg>
  );
}

export function LinkedInIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M3.1 2a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4ZM2 5.6h2.2V14H2V5.6Zm3.6 0h2.1v1.15h.03c.3-.56 1.02-1.15 2.1-1.15 2.25 0 2.67 1.48 2.67 3.4V14h-2.2v-4.4c0-1.05-.02-2.4-1.46-2.4-1.46 0-1.69 1.14-1.69 2.32V14H5.6V5.6Z" />
    </svg>
  );
}

export function MailIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <rect x="2" y="3.5" width="12" height="9" rx="1.2" />
      <path d="m2.5 4.5 5.5 4 5.5-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CameraIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M5.5 4.5 6.3 3h3.4l.8 1.5H13a1.5 1.5 0 0 1 1.5 1.5v5.5A1.5 1.5 0 0 1 13 13H3a1.5 1.5 0 0 1-1.5-1.5V6A1.5 1.5 0 0 1 3 4.5h2.5Z" strokeLinejoin="round" />
      <circle cx="8" cy="8.75" r="2.25" />
    </svg>
  );
}

export function ArrowUpRightIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M4.5 11.5 11.5 4.5M6 4.5h5.5V10" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M12.5 8h-9m0 0 3.5-3.5M3.5 8 7 11.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CheckCircleIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <circle cx="8" cy="8" r="6" />
      <path d="m5.5 8.1 1.7 1.7 3.3-3.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AlertTriangleIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M7.15 2.75a1 1 0 0 1 1.7 0l5.1 8.85a1 1 0 0 1-.85 1.5H2.9a1 1 0 0 1-.85-1.5l5.1-8.85Z" strokeLinejoin="round" />
      <path d="M8 6.2v3.1M8 11.35h.01" strokeLinecap="round" />
    </svg>
  );
}

export function PulseIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M1.5 8.5h2.75l1.6-4.5 2.6 8 1.9-5 1.4 1.5h2.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ArchitectureIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <rect x="2" y="2.5" width="4.5" height="3.5" rx="0.8" />
      <rect x="9.5" y="2.5" width="4.5" height="3.5" rx="0.8" />
      <rect x="5.75" y="10" width="4.5" height="3.5" rx="0.8" />
      <path d="M6.5 4.25h3M4.25 6v2h7.5V6M8 8v2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FolderStackIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M2 4.5a1 1 0 0 1 1-1h3.2l1.2 1.5H13a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-8Z" strokeLinejoin="round" />
    </svg>
  );
}

export function BriefcaseIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <rect x="2" y="5" width="12" height="8" rx="1.2" />
      <path d="M5.75 5V3.5A1 1 0 0 1 6.75 2.5h2.5a1 1 0 0 1 1 1V5M2 8.25h12" strokeLinecap="round" />
    </svg>
  );
}

export function ShieldLockIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M8 2 3 4v3.8c0 3.1 2.15 5.45 5 6.2 2.85-.75 5-3.1 5-6.2V4L8 2Z" strokeLinejoin="round" />
      <circle cx="8" cy="7.5" r="1.25" />
      <path d="M8 8.75v1.5" strokeLinecap="round" />
    </svg>
  );
}

export function WifiIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M2.2 6.2a8.2 8.2 0 0 1 11.6 0M4.5 8.8a4.9 4.9 0 0 1 7 0M6.8 11.4a1.7 1.7 0 0 1 2.4 0" strokeLinecap="round" />
      <circle cx="8" cy="13.2" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function TerminalIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <rect x="2" y="3" width="12" height="10" rx="1.4" />
      <path d="m4.75 6.25 2 1.75-2 1.75M8.25 9.75h3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CalendarIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <rect x="2" y="3" width="12" height="11" rx="1.5" />
      <path d="M5 1.8v2.4M11 1.8v2.4M2 6.5h12" strokeLinecap="round" />
    </svg>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.2" />
      <path d="M10.5 5.5V3.7A1.2 1.2 0 0 0 9.3 2.5H3.7a1.2 1.2 0 0 0-1.2 1.2v5.6a1.2 1.2 0 0 0 1.2 1.2h1.8" strokeLinecap="round" />
    </svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" {...props}>
      <path d="m3 8.5 3.2 3.2L13 4.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <circle cx="7" cy="7" r="4.5" />
      <path d="m10.5 10.5 3 3" strokeLinecap="round" />
    </svg>
  );
}

export function ExpandIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PrinterIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M4.5 5.5V2.5h7v3M4.5 11.5H3a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-1.5" strokeLinejoin="round" />
      <rect x="4.5" y="9.5" width="7" height="4" rx="0.6" />
    </svg>
  );
}

export function XrayIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <rect x="2" y="2.5" width="12" height="11" rx="1.4" />
      <path d="M2 8h2.6l1.3-2.5 2.2 5 1.4-2.5H14" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function TelegramIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path
        d="M14.2 2.4 1.9 7.1l4.3 1.7 1.7 4.3 6.3-10.7Z"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path d="m6.2 8.8 8-6.4" strokeLinecap="round" />
    </svg>
  );
}

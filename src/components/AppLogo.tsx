interface AppLogoProps {
  logoUrl?: string;
  size?: number;
  className?: string;
}

export function AppLogo({ logoUrl, size = 36, className = '' }: AppLogoProps) {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt="Logo EKS-ABSEN"
        referrerPolicy="no-referrer"
        style={{ width: size, height: size }}
        className={`rounded-lg object-cover border border-slate-200 bg-white shrink-0 ${className}`}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-label="Logo EKS-ABSEN"
    >
      <rect width="40" height="40" rx="10" fill="#1D4ED8" />
      <path
        d="M11 13.5C11 12.1193 12.1193 11 13.5 11H26.5C27.8807 11 29 12.1193 29 13.5V22.8C29 26.2 24.8 29.2 20 30.8C15.2 29.2 11 26.2 11 22.8V13.5Z"
        fill="#0B1B36"
      />
      <path
        d="M15.5 20.2L18.5 23.2L25 16.7"
        stroke="#10B981"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

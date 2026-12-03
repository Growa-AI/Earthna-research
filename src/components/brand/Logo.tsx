export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 42.23 42.23"
      aria-hidden
    >
      <rect width="42.23" height="42.23" rx="8.7" fill="#111E13" />
      <path
        d="M12 28 L21 10 L30 28 Z"
        fill="none"
        stroke="#EEF4C9"
        strokeWidth="2.2"
      />
      <circle cx="21" cy="24" r="3.2" fill="#6C8952" />
    </svg>
  );
}

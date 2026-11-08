type Props = {
  size?: number;
  className?: string;
};

export function FeitoMark({ size = 24, className }: Props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="98 119 316 274"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
    >
      <polygon
        points="105.8,275.9 185.2,379.7 235.8,337.3 147.2,241.1"
        fill="currentColor"
      />
      <polygon
        points="235.7,379.8 411.1,130.4 401.9,122.6 185.3,337.2"
        fill="currentColor"
      />
      <circle cx="126.5" cy="258.5" r="27.0" fill="currentColor" />
      <circle cx="210.5" cy="358.5" r="33.0" fill="currentColor" />
      <circle cx="406.5" cy="126.5" r="6.0" fill="currentColor" />
    </svg>
  );
}


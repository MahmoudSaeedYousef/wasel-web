export function Logo({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-label="واصل" role="img">
      <circle cx="60" cy="60" r="52" fill="none" stroke="#C79A45" strokeWidth="7" />
      <circle cx="34" cy="34" r="8" fill="#C79A45" /><circle cx="86" cy="34" r="8" fill="#C79A45" />
      <circle cx="42" cy="88" r="5.5" fill="#C79A45" /><circle cx="78" cy="88" r="5.5" fill="#C79A45" />
      <text x="60" y="72" textAnchor="middle" fontFamily="'Baloo Bhaijaan 2',cursive" fontSize="30" fontWeight="800" fill="#0E6F7E">واصل</text>
    </svg>
  );
}

export function VillageSun({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 480 300" className={className} role="img" aria-label="شمس القرية">
      <rect width="480" height="300" fill="#DCEFF5" />
      <ellipse cx="90" cy="52" rx="55" ry="17" fill="#fff" opacity=".85" />
      <ellipse cx="400" cy="42" rx="62" ry="18" fill="#fff" opacity=".8" />
      <g stroke="#E3B95C" strokeWidth="7" strokeLinecap="round">
        <line x1="240" y1="14" x2="240" y2="38" /><line x1="152" y1="42" x2="170" y2="62" />
        <line x1="328" y1="42" x2="310" y2="62" /><line x1="120" y1="118" x2="146" y2="118" />
        <line x1="360" y1="118" x2="334" y2="118" />
      </g>
      <circle cx="240" cy="118" r="68" fill="#F2C14E" />
      <text x="240" y="141" textAnchor="middle" fontFamily="'Baloo Bhaijaan 2',cursive" fontSize="60" fontWeight="800" fill="#0E6F7E" opacity=".52">W</text>
      <rect y="240" width="480" height="60" fill="#F7FAFA" />
      <rect x="60" y="192" width="74" height="52" rx="6" fill="#2E7FA8" />
      <polygon points="52,194 97,166 142,194" fill="#1D5C7D" />
      <rect x="86" y="212" width="21" height="21" rx="3" fill="#FFE9A8" />
      <rect x="182" y="202" width="62" height="42" rx="6" fill="#3E97BE" />
      <polygon points="176,204 213,180 250,204" fill="#256E8F" />
      <rect x="201" y="216" width="17" height="17" rx="3" fill="#FFE9A8" />
      <rect x="300" y="188" width="80" height="56" rx="6" fill="#2E7FA8" />
      <polygon points="292,190 340,160 388,190" fill="#1D5C7D" />
      <rect x="328" y="210" width="23" height="23" rx="3" fill="#FFE9A8" />
      <g stroke="#2F8F5B" strokeWidth="6" strokeLinecap="round" fill="none">
        <path d="M30 244 Q26 204 34 180" /><path d="M34 180 Q14 167 4 172" /><path d="M34 180 Q36 161 52 156" /><path d="M34 180 Q54 171 64 178" />
        <path d="M448 244 Q452 206 444 182" /><path d="M444 182 Q464 169 474 174" /><path d="M444 182 Q442 163 426 157" /><path d="M444 182 Q424 172 414 179" />
      </g>
    </svg>
  );
}

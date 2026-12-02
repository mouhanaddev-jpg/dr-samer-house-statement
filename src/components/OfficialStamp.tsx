import React from 'react';

interface OfficialStampProps {
  size?: 'sm' | 'md' | 'lg';
  color?: 'blue' | 'emerald' | 'burgundy' | 'brown';
  rotate?: number;
  showSignature?: boolean;
  className?: string;
}

export const OfficialStamp: React.FC<OfficialStampProps> = ({
  size = 'md',
  color = 'blue',
  rotate = -7,
  showSignature = true,
  className = '',
}) => {
  // Dimensions
  const dimensions = {
    sm: { width: 140, height: 140 },
    md: { width: 190, height: 190 },
    lg: { width: 230, height: 230 },
  }[size];

  // Palette schemes for stamp ink
  const colors = {
    blue: {
      primary: '#1d4ed8', // classic official blue ink
      secondary: '#2563eb',
      border: '#1e40af',
      bgAlpha: 'rgba(30, 64, 175, 0.04)',
      sigColor: '#172554',
    },
    emerald: {
      primary: '#1b5e4c',
      secondary: '#237862',
      border: '#144638',
      bgAlpha: 'rgba(27, 94, 76, 0.04)',
      sigColor: '#062920',
    },
    burgundy: {
      primary: '#991b1b',
      secondary: '#b91c1c',
      border: '#7f1d1d',
      bgAlpha: 'rgba(153, 27, 27, 0.04)',
      sigColor: '#450a0a',
    },
    brown: {
      primary: '#8a4b1e',
      secondary: '#a35a25',
      border: '#6f3713',
      bgAlpha: 'rgba(138, 75, 30, 0.04)',
      sigColor: '#451f08',
    },
  }[color];

  // Generate unique IDs for SVG paths to prevent conflicts if multiple stamps exist
  const idPrefix = React.useId().replace(/:/g, '');
  const topPathId = `stamp-top-path-${idPrefix}`;
  const bottomPathId = `stamp-bottom-path-${idPrefix}`;

  return (
    <div
      style={{
        transform: `rotate(${rotate}deg)`,
        width: dimensions.width,
        height: dimensions.height,
      }}
      className={`relative select-none pointer-events-none transition-transform duration-300 drop-shadow-xs ${className}`}
    >
      <svg
        viewBox="0 0 240 240"
        width="100%"
        height="100%"
        xmlns="http://www.w3.org/2000/svg"
        className="overflow-visible"
        style={{ color: colors.primary }}
      >
        <defs>
          {/* Circular text paths */}
          {/* Top Arc (Clockwise for RTL Arabic reading) */}
          <path
            id={topPathId}
            d="M 30,120 A 90,90 0 1,1 210,120"
            fill="none"
          />
          {/* Bottom Arc (Counter-clockwise so Arabic text renders right-side up along bottom) */}
          <path
            id={bottomPathId}
            d="M 210,120 A 90,90 0 0,1 30,120"
            fill="none"
          />

          {/* Authentic Ink Texture Filter */}
          <filter id={`ink-rough-${idPrefix}`} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="3" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.5" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>

        <g filter={`url(#ink-rough-${idPrefix})`}>
          {/* Semi-transparent stamp background */}
          <circle cx="120" cy="120" r="114" fill={colors.bgAlpha} />

          {/* Outermost border: double styled ring */}
          <circle
            cx="120"
            cy="120"
            r="112"
            fill="none"
            stroke={colors.primary}
            strokeWidth="3.5"
            strokeDasharray="none"
          />
          <circle
            cx="120"
            cy="120"
            r="106"
            fill="none"
            stroke={colors.secondary}
            strokeWidth="1.2"
          />

          {/* Decorative beaded/dashed inner track */}
          <circle
            cx="120"
            cy="120"
            r="101"
            fill="none"
            stroke={colors.primary}
            strokeWidth="1"
            strokeDasharray="2 3"
          />

          {/* Inner boundary circle enclosing center */}
          <circle
            cx="120"
            cy="120"
            r="70"
            fill="none"
            stroke={colors.primary}
            strokeWidth="2.5"
          />
          <circle
            cx="120"
            cy="120"
            r="66"
            fill="none"
            stroke={colors.secondary}
            strokeWidth="1"
          />

          {/* Curved Text - Top Arc */}
          <text
            fill={colors.primary}
            fontSize="12.5"
            fontWeight="bold"
            fontFamily="Cairo, Tahoma, sans-serif"
            letterSpacing="0.8"
          >
            <textPath
              href={`#${topPathId}`}
              startOffset="50%"
              textAnchor="middle"
            >
              ★ مشروع بناء المنزل السكني · إشراف معتمد ★
            </textPath>
          </text>

          {/* Curved Text - Bottom Arc */}
          <text
            fill={colors.primary}
            fontSize="11.5"
            fontWeight="bold"
            fontFamily="Cairo, Tahoma, sans-serif"
            letterSpacing="0.6"
          >
            <textPath
              href={`#${bottomPathId}`}
              startOffset="50%"
              textAnchor="middle"
            >
              ★ كشف الحسابات والفواتير · عمان 2026 ★
            </textPath>
          </text>

          {/* Center Content: Doctor's Name & Approval */}
          {/* Small decorative crest icon */}
          <g transform="translate(108, 68) scale(0.8)">
            <path
              d="M15 2 L28 12 L28 28 L2 28 L2 12 Z"
              fill="none"
              stroke={colors.primary}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <circle cx="15" cy="18" r="4" fill={colors.primary} />
          </g>

          <text
            x="120"
            y="102"
            textAnchor="middle"
            fill={colors.secondary}
            fontSize="11"
            fontWeight="700"
            fontFamily="Cairo, Tahoma, sans-serif"
          >
            الدكتور
          </text>

          <text
            x="120"
            y="122"
            textAnchor="middle"
            fill={colors.primary}
            fontSize="14.5"
            fontWeight="900"
            fontFamily="Cairo, Tahoma, sans-serif"
          >
            سامر محمود المناصرة
          </text>

          <text
            x="120"
            y="138"
            textAnchor="middle"
            fill={colors.secondary}
            fontSize="9"
            fontWeight="800"
            fontFamily="Cairo, Tahoma, sans-serif"
            letterSpacing="0.5"
          >
            DR. SAMER AL-MANASRA
          </text>

          {/* Verification Badge */}
          <rect
            x="76"
            y="146"
            width="88"
            height="18"
            rx="4"
            fill={colors.primary}
          />
          <text
            x="120"
            y="159"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="9.5"
            fontWeight="900"
            fontFamily="Cairo, Tahoma, sans-serif"
            letterSpacing="0.5"
          >
            ✓ مُعْتَمَد وَمُدَقَّق
          </text>
        </g>

        {/* Realistic handwritten fluid pen signature overlaid on stamp */}
        {showSignature && (
          <g filter={`url(#ink-rough-${idPrefix})`} opacity="0.92">
            <path
              d="M 45,150 Q 75,100 115,115 T 160,110 Q 185,120 200,95 Q 165,145 130,135 T 80,165 Q 110,155 160,158 Q 185,160 215,150"
              fill="none"
              stroke={colors.sigColor}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Signature flourish loop */}
            <path
              d="M 135,105 C 150,85 170,88 165,110 C 160,130 140,138 125,142"
              fill="none"
              stroke={colors.sigColor}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </g>
        )}
      </svg>
    </div>
  );
};

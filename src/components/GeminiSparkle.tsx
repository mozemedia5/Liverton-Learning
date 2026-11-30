import React from 'react';

interface GeminiSparkleProps {
  size?: number;
  className?: string;
  animating?: boolean;
  alt?: string;
}

/**
 * Hanna assistant mark with a restrained neutral-and-green animated gradient.
 */
export const GeminiSparkle: React.FC<GeminiSparkleProps> = ({
  size = 24,
  className = '',
  animating = true,
  alt = 'Hanna',
}) => {
  const gradientId = React.useId();

  return (
    <div
      aria-label={alt}
      style={{ width: size, height: size }}
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`w-full h-full ${animating ? 'animate-pulse' : ''}`}
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#10a37f">
              {animating && (
                <animate
                  attributeName="stop-color"
                  values="#10a37f;#374151;#a3a3a3;#10a37f"
                  dur="3s"
                  repeatCount="indefinite"
                />
              )}
            </stop>
            <stop offset="50%" stopColor="#374151">
              {animating && (
                <animate
                  attributeName="stop-color"
                  values="#374151;#a3a3a3;#10a37f;#374151"
                  dur="3s"
                  repeatCount="indefinite"
                />
              )}
            </stop>
            <stop offset="100%" stopColor="#a3a3a3">
              {animating && (
                <animate
                  attributeName="stop-color"
                  values="#a3a3a3;#10a37f;#374151;#a3a3a3"
                  dur="3s"
                  repeatCount="indefinite"
                />
              )}
            </stop>
          </linearGradient>
        </defs>
        {/* 4-pointed sparkle curve path */}
        <path
          d="M12 0C12 6.62742 6.62742 12 0 12C6.62742 12 12 17.3726 12 24C12 17.3726 17.3726 12 24 12C17.3726 12 12 6.62742 12 0Z"
          fill={`url(#${gradientId})`}
        />
      </svg>
    </div>
  );
};

export default GeminiSparkle;

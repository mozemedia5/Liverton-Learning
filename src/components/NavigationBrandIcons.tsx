import type { CSSProperties } from 'react';

type NavigationBrandIconProps = {
  size?: number;
  className?: string;
  strokeWidth?: number;
};

function NavigationBrandIcon({ src, size = 24, className = '' }: NavigationBrandIconProps & { src: string }) {
  const style: CSSProperties = {
    width: size,
    height: size,
    backgroundColor: 'currentColor',
    maskImage: `url(${src})`,
    maskPosition: 'center',
    maskRepeat: 'no-repeat',
    maskSize: 'contain',
    WebkitMaskImage: `url(${src})`,
    WebkitMaskPosition: 'center',
    WebkitMaskRepeat: 'no-repeat',
    WebkitMaskSize: 'contain',
  };
  return <span style={style} className={className} aria-hidden="true" />;
}

export function MentoryNavIcon(props: NavigationBrandIconProps) {
  return <NavigationBrandIcon src="/icons/nav-mentory.png" {...props} />;
}

export function TeamsNavIcon(props: NavigationBrandIconProps) {
  return <NavigationBrandIcon src="/icons/nav-teams.png" {...props} />;
}

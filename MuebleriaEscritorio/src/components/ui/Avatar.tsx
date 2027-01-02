import { useState } from 'react';
import { cn } from '@lib/utils/cn';
import { initials } from '@lib/utils/format';

interface AvatarProps {
  name?: string;
  src?: string;
  alt?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  fallback?: React.ReactNode;
}

const sizeClasses = {
  xs: 'h-6 w-6 text-xs',
  sm: 'h-8 w-8 text-sm',
  md: 'h-10 w-10 text-base',
  lg: 'h-12 w-12 text-lg',
  xl: 'h-16 w-16 text-xl',
};

export function Avatar({ name, src, alt, size = 'md', className, fallback }: AvatarProps) {
  const [imageError, setImageError] = useState(false);

  if (src && !imageError) {
    return (
      // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
      <img
        src={src}
        alt={alt ?? name ?? 'Avatar'}
        className={cn('rounded-full object-cover', sizeClasses[size], className)}
        onError={() => setImageError(true)}
      />
    );
  }

  const initialsText = name ? initials(name) : '?';

  return (
    <div
      className={cn(
        'rounded-full flex items-center justify-center font-medium bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300',
        sizeClasses[size],
        className
      )}
      aria-label={name ?? 'Avatar'}
    >
      {fallback ?? initialsText}
    </div>
  );
}

export function AvatarGroup({ avatars, max = 5, size = 'md', className }: {
  avatars: (AvatarProps & { id: string })[];
  max?: number;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const visible = avatars.slice(0, max);
  const remaining = avatars.length - max;

  return (
    <div className={cn('flex -space-x-2', className)} aria-label={`${avatars.length} usuarios`}>
      {visible.map((avatar) => (
        <Avatar key={avatar.id} {...avatar} size={size} className="ring-2 ring-white dark:ring-neutral-900" />
      ))}
      {remaining > 0 && (
        <div
          className={cn(
            'rounded-full flex items-center justify-center font-medium bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400 ring-2 ring-white dark:ring-neutral-900',
            sizeClasses[size]
          )}
          aria-label={`${remaining} más`}
        >
          +{remaining}
        </div>
      )}
    </div>
  );
}
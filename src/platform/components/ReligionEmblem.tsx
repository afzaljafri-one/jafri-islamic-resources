import React from 'react';
import type { ReligionId } from '../types/religion';

interface ReligionEmblemProps {
  religion: ReligionId;
  size?: number;
  className?: string;
}

export const ReligionEmblem: React.FC<ReligionEmblemProps> = ({
  religion,
  size = 20,
  className = '',
}) => {
  switch (religion) {
    case 'islam':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="currentColor"
          className={className}
          aria-hidden="true"
        >
          <path d="M14.5 4.2A8.2 8.2 0 1 0 19.8 16.5 6.6 6.6 0 1 1 14.5 4.2Z" />
          <polygon points="17.8,6.2 18.5,8.2 20.6,8.2 18.9,9.4 19.5,11.4 17.8,10.2 16.1,11.4 16.7,9.4 15,8.2 17.1,8.2" />
        </svg>
      );
    case 'hinduism':
      return (
        <span
          style={{ fontSize: size, lineHeight: 1 }}
          className={`inline-flex items-center justify-center font-serif select-none ${className}`}
          aria-hidden="true"
        >
          ॐ
        </span>
      );
    case 'buddhism':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinecap="round"
          className={className}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="7.2" />
          <circle cx="12" cy="12" r="2" />
          <line x1="12" y1="2.2" x2="12" y2="10" />
          <line x1="12" y1="14" x2="12" y2="21.8" />
          <line x1="2.2" y1="12" x2="10" y2="12" />
          <line x1="14" y1="12" x2="21.8" y2="12" />
          <line x1="5.1" y1="5.1" x2="10.6" y2="10.6" />
          <line x1="13.4" y1="13.4" x2="18.9" y2="18.9" />
          <line x1="18.9" y1="5.1" x2="13.4" y2="10.6" />
          <line x1="10.6" y1="13.4" x2="5.1" y2="18.9" />
        </svg>
      );
    case 'sikhism':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <circle cx="12" cy="11.5" r="4.3" />
          <line x1="12" y1="2.2" x2="12" y2="21.5" strokeWidth="2" />
          <path d="M5.5 18.5C4.5 14 6.5 9.5 9 6.5" />
          <path d="M18.5 18.5C19.5 14 17.5 9.5 15 6.5" />
          <path d="M7.5 19.5L12 16.5L16.5 19.5" />
        </svg>
      );
    case 'jainism':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M8.5 12V5.5a1 1 0 0 1 2 0V11" />
          <path d="M10.5 11V4.5a1 1 0 0 1 2 0V11" />
          <path d="M12.5 11V5.2a1 1 0 0 1 2 0V11.5" />
          <path d="M14.5 11.5V7a1 1 0 0 1 2 0v7.5a5.5 5.5 0 0 1-5.5 5.5h-.5a5.5 5.5 0 0 1-5.2-3.7l-1.3-3.6a1.1 1.1 0 0 1 1.9-1l1.4 2.1V12z" />
          <circle cx="11.5" cy="15.2" r="2.1" />
        </svg>
      );
    case 'christianity':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          className={className}
          aria-hidden="true"
        >
          <line x1="12" y1="3" x2="12" y2="21" />
          <line x1="6.5" y1="8.8" x2="17.5" y2="8.8" />
        </svg>
      );
    case 'judaism':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <polygon points="12,3.2 19.6,16.4 4.4,16.4" />
          <polygon points="12,20.8 19.6,7.6 4.4,7.6" />
        </svg>
      );
  }
};

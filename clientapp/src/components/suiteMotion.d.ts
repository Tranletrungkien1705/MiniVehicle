import type { ReactNode, ReactElement, RefObject } from 'react';
export interface SuitePendingProps {
  label: ReactNode;
  brand?: ReactNode;
  scene?: 'session' | 'data';
  full?: boolean;
  compact?: boolean;
  announce?: boolean;
  className?: string;
}
export function suiteMotionSnapshot(): number;
export function useSuiteMotionPolicy(): number;
export function useSuiteChrome(): RefObject<HTMLDivElement>;
export function SuitePendingStage(props: SuitePendingProps): ReactElement;

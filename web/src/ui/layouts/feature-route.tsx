import { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useFeatureFlags } from '@/core/hooks/use-feature-flags';
import type { FeatureFlags } from '@/core/api/endpoints/feature-flags.api';

type BooleanFlagKey = Exclude<
  {
    [K in keyof FeatureFlags]: FeatureFlags[K] extends boolean ? K : never;
  }[keyof FeatureFlags],
  undefined
>;

interface FeatureRouteProps {
  flag: BooleanFlagKey;
  children: ReactNode;
}

export function FeatureRoute({ flag, children }: FeatureRouteProps) {
  const flags = useFeatureFlags();
  if (!flags[flag]) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

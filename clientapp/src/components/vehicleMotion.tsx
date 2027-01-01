import React from 'react';
import { SuitePendingStage, useSuiteChrome, type SuitePendingProps } from './suiteMotion.jsx';
import './vehicleMotion.css';

export function VehicleChrome({ children }: { children: React.ReactNode }) {
  const chromeRef = useSuiteChrome();
  return <div className="vsky-shell mv-shell" data-suite-motion-root="" data-vehicle-motion-root="" ref={chromeRef}>{children}</div>;
}
export function VehiclePending(props: Omit<SuitePendingProps, 'brand' | 'className'>) {
  return <SuitePendingStage brand="MiniVehicle" {...props} className="vehicle-pending" />;
}

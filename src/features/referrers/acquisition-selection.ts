import { useState } from 'react';
import type { AcquisitionDimension } from '@/api/rybbit/breakdown';
import type { UtmDimension } from './acquisition-tabs';

export function useAcquisitionSelection(initialDimension: AcquisitionDimension = 'referrer') {
  const [selection, setSelection] = useState<{ dimension: AcquisitionDimension; utmDimension: UtmDimension }>(() => ({
    dimension: initialDimension,
    utmDimension: initialDimension === 'referrer' || initialDimension === 'channel' ? 'utm_source' : initialDimension,
  }));

  function onDimensionChange(dimension: AcquisitionDimension) {
    setSelection(current => dimension === current.dimension ? current : {
      dimension,
      utmDimension: dimension === 'referrer' || dimension === 'channel' ? current.utmDimension : dimension,
    });
  }

  return { ...selection, onDimensionChange };
}

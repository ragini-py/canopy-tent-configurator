import { useMemo, useState } from 'react';
import { ConfiguratorApp } from './components/ConfiguratorApp';
import { StorefrontDemo } from './components/StorefrontDemo';
import { isEmbeddedMode } from './core/services/embedBridge';
import { CANOPY_TENT_PRODUCT } from './products/canopyTent/canopyTentSchema';

export function App() {
  const embedded = isEmbeddedMode();
  const [appMode, setAppMode] = useState<'studio' | 'storefront'>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('demo') === 'storefront' ? 'storefront' : 'studio';
  });

  const initialOptions = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const sizeParam = params.get('size');
    const opts: Record<string, string> = {};
    if (sizeParam && CANOPY_TENT_PRODUCT.models[sizeParam]) {
      opts.size = sizeParam;
    }
    return opts;
  }, []);

  if (!embedded && appMode === 'storefront') {
    return (
      <StorefrontDemo
        product={CANOPY_TENT_PRODUCT}
        onSwitchToStudio={() => setAppMode('studio')}
      />
    );
  }

  return (
    <ConfiguratorApp
      product={CANOPY_TENT_PRODUCT}
      appMode={appMode}
      onChangeAppMode={embedded ? undefined : setAppMode}
      initialOptions={initialOptions}
    />
  );
}

export default App;

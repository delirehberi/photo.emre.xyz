import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { getStoredNWC, storeNWC, clearStoredNWC } from '../lightning/nwc';
import type { NWCConnectionConfig } from '../lightning/types';

function useWalletRestore(open: boolean) {
  const [nwcConfig, setNwcConfig] = useState<NWCConnectionConfig | null>(null);
  const [nwcSaveError, setNwcSaveError] = useState<string | null>(null);
  const revision = useRef(0);

  useEffect(() => {
    const current = ++revision.current;
    setNwcConfig(null);
    setNwcSaveError(null);
    if (open) {
      getStoredNWC()
        .then((config) => {
          if (current === revision.current) setNwcConfig(config);
        })
        .catch(() => {
          if (current === revision.current)
            setNwcSaveError('Cannot restore saved wallet. Please reconnect.');
        });
    }
    return () => {
      revision.current++;
    };
  }, [open]);
  return { nwcConfig, setNwcConfig, nwcSaveError, setNwcSaveError, revision };
}

export function useWalletStorage(open: boolean) {
  const { nwcConfig, setNwcConfig, nwcSaveError, setNwcSaveError, revision } =
    useWalletRestore(open);
  const [nwcInputUri, setNwcInputUri] = useState('');
  useEffect(() => {
    setNwcInputUri('');
  }, [open]);
  async function handleSaveNWC(event: SyntheticEvent) {
    event.preventDefault();
    const current = ++revision.current;
    setNwcSaveError(null);
    try {
      const config = await storeNWC(nwcInputUri);
      if (current !== revision.current) return;
      setNwcConfig(config);
      setNwcInputUri('');
    } catch {
      if (current === revision.current)
        setNwcSaveError('Cannot save wallet connection. Please try again.');
    }
  }

  function handleDisconnectNWC() {
    revision.current++;
    setNwcConfig(null);
    setNwcInputUri('');
    try {
      clearStoredNWC();
      setNwcSaveError(null);
    } catch {
      setNwcSaveError(
        'Cannot remove saved wallet. Clear this site’s browser storage.',
      );
    }
  }

  return {
    nwcConfig,
    nwcInputUri,
    setNwcInputUri,
    nwcSaveError,
    handleSaveNWC,
    handleDisconnectNWC,
  };
}

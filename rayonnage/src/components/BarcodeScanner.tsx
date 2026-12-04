import React, { useEffect, useRef } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Capacitor } from '@capacitor/core';
import { BarcodeScanner as MLKitScanner, BarcodeFormat } from '@capacitor-mlkit/barcode-scanning';

interface Props {
  onScanSuccess: (isbn: string) => void;
  onClose: () => void;
}

export const BarcodeScanner: React.FC<Props> = ({ onScanSuccess, onClose }) => {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const isMountedRef = useRef(false);

  // Coupe proprement le scanner et le flux matériel de la webcam
  const stopCameraSafely = async () => {
    try {
      if (scannerRef.current) {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
        scannerRef.current = null;
      }
      // Sécurité supplémentaire : arrête toutes les pistes vidéo actives du navigateur
      const videoElem = document.querySelector('#reader video') as HTMLVideoElement | null;
      if (videoElem && videoElem.srcObject) {
        const stream = videoElem.srcObject as MediaStream;
        stream.getTracks().forEach((track) => track.stop());
      }
    } catch (err) {
      console.warn('Arrêt caméra :', err);
    }
  };

  useEffect(() => {
    // Empêche le double lancement causé par React StrictMode
    if (isMountedRef.current) return;
    isMountedRef.current = true;

    if (Capacitor.isNativePlatform()) {
      const startNativeScan = async () => {
        try {
          await MLKitScanner.requestPermissions();
          const { barcodes } = await MLKitScanner.scan({
            formats: [BarcodeFormat.Ean13],
          });
          const validIsbn = barcodes.find((b) => /^(978|979)\d{10}$/.test(b.rawValue || ''));
          if (validIsbn?.rawValue) {
            onScanSuccess(validIsbn.rawValue);
          } else {
            onClose();
          }
        } catch (err) {
          console.error('Erreur ML Kit:', err);
          onClose();
        }
      };
      startNativeScan();
      return;
    }

    const html5QrCode = new Html5Qrcode('reader', {
      formatsToSupport: [Html5QrcodeSupportedFormats.EAN_13],
      verbose: false,
    });
    scannerRef.current = html5QrCode;

    html5QrCode
      .start(
        { facingMode: 'environment' },
        { fps: 15, qrbox: { width: 280, height: 150 } },
        async (decodedText) => {
          if (/^(978|979)\d{10}$/.test(decodedText)) {
            await stopCameraSafely();
            onScanSuccess(decodedText);
          }
        },
        () => {}
      )
      .catch((err) => {
        console.error('Erreur démarrage caméra :', err);
      });

    return () => {
      stopCameraSafely();
    };
  }, []);

  if (Capacitor.isNativePlatform()) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-md p-4">
        <div className="flex justify-between items-center mb-3">
          <h3 className="font-semibold text-stone-800">Scanner un code-barres ISBN</h3>
          <button
            onClick={async () => {
              await stopCameraSafely();
              onClose();
            }}
            className="text-stone-500 hover:text-stone-800 font-medium"
          >
            Fermer
          </button>
        </div>
        <div id="reader" className="w-full rounded-xl overflow-hidden" />
        <p className="text-xs text-center text-stone-500 mt-3">
          Placez le code-barres (978... ou 979...) dans le cadre.
        </p>
      </div>
    </div>
  );
};

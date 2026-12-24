import { forwardRef, useImperativeHandle, useRef } from 'react';
import { StyleSheet } from 'react-native';
import type { CameraView as CameraViewType } from 'expo-camera';

export interface Camera {
  /** A photo of what is in front of it, as a data: address with where it is kept. */
  snap(): Promise<{ uri: string; data: string } | null>;
}

/** What the camera sees, all over the screen. Only where this build has it (lib/phone hasCamera). */
export const LiveCamera = forwardRef<Camera, { torch: boolean; /** Called with a QR code's text, while it is asked for. */ onCode?: (text: string) => void; onProblem: () => void }>(function LiveCamera({ torch, onCode, onProblem }, ref) {
  const { CameraView } = require('expo-camera') as typeof import('expo-camera');
  const camera = useRef<CameraViewType>(null);
  useImperativeHandle(ref, () => ({
    async snap() {
      const shot = await camera.current?.takePictureAsync({ base64: true, quality: 0.5 });
      return shot?.base64 ? { uri: shot.uri, data: `data:image/jpeg;base64,${shot.base64.replace(/^data:[^,]+,/, '')}` } : null;
    },
  }));
  return <CameraView ref={camera} facing="back" enableTorch={torch} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onCode ? ({ data }) => onCode(data) : undefined} onMountError={onProblem} style={StyleSheet.absoluteFill} />;
});

/** Whether the person lets the app use the camera; asks when it has not been asked. */
export async function cameraAllowed(): Promise<boolean> {
  const { Camera } = require('expo-camera') as typeof import('expo-camera');
  return (await Camera.requestCameraPermissionsAsync()).granted;
}

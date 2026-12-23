import type { ComponentType, ReactNode } from 'react';
import { View, type ViewProps } from 'react-native';
import { currentLang } from '@/lib/i18n';

// The browser build takes the direction from a view around everything ("start" is the right side in Arabic).
const Turned = View as unknown as ComponentType<ViewProps & { dir: 'rtl' | 'ltr' }>;
export function Reading({ children }: { children: ReactNode }) {
  return (
    <Turned dir={currentLang() === 'ar' ? 'rtl' : 'ltr'} style={{ flex: 1 }}>
      {children}
    </Turned>
  );
}

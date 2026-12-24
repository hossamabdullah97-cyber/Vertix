import type { ComponentType, ReactNode } from 'react';
import { View, type ViewProps } from 'react-native';
import { useTranslation } from 'react-i18next';

// The browser build takes the direction from a view around everything ("start" is the right side in Arabic).
const Turned = View as unknown as ComponentType<ViewProps & { dir: 'rtl' | 'ltr' }>;
export function Reading({ children }: { children: ReactNode }) {
  // Asked for here, so it turns when the language does.
  const { i18n } = useTranslation();
  return (
    <Turned dir={i18n.language === 'ar' ? 'rtl' : 'ltr'} style={{ flex: 1 }}>
      {children}
    </Turned>
  );
}

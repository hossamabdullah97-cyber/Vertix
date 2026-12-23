import { useState } from 'react';
import { WebView } from 'react-native-webview';
import * as WebBrowser from 'expo-web-browser';
import { signaturePage } from './signature-page';

/** As tall as what it holds. */
export function SignaturePreview({ html, lang }: { html: string; lang: 'ar' | 'en' }) {
  const [height, setHeight] = useState(300);
  return (
    <WebView
      source={{ html: signaturePage(html, lang) }}
      originWhitelist={['*']}
      injectedJavaScript="const tell=()=>window.ReactNativeWebView.postMessage(String(document.getElementById('all').offsetHeight));tell();new ResizeObserver(tell).observe(document.getElementById('all'));true;"
      onMessage={(e) => setHeight(Number(e.nativeEvent.data) || 300)}
      onShouldStartLoadWithRequest={(req) => {
        if (!/^https?:/.test(req.url)) return req.url === 'about:blank' || req.url.startsWith('data:');
        void WebBrowser.openBrowserAsync(req.url);
        return false;
      }}
      scrollEnabled={false}
      textZoom={100}
      style={{ height, backgroundColor: '#FFFFFF' }}
    />
  );
}

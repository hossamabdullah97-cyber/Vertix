import { useState } from 'react';
import { signaturePage } from './signature-page';

export function SignaturePreview({ html, lang }: { html: string; lang: 'ar' | 'en' }) {
  const [height, setHeight] = useState(300);
  return <iframe title="signature" srcDoc={signaturePage(html, lang)} onLoad={(e) => setHeight(e.currentTarget.contentDocument?.getElementById('all')?.offsetHeight ?? 300)} style={{ border: 0, width: '100%', height }} />;
}

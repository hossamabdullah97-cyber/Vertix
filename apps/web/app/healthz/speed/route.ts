import { API_URL } from '@/lib/api';

/**
 * How far this server is from whoever opens it: a page of its own that asks
 * the website and the API a few small questions from their phone and says how
 * long each took, and which point of the host's network answered them (it
 * writes its name in every answer). Sent to someone who finds the site slow,
 * who sends back a picture. Keeps nothing.
 */
export const dynamic = 'force-dynamic';

const page = (api: string) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>فحص السرعة</title>
<style>:root{color-scheme:light dark}body{font:17px/1.7 system-ui,sans-serif;max-width:32rem;margin:0 auto;padding:28px 20px}h1{font-size:24px;margin:0 0 4px}p{margin:0 0 20px;opacity:.75}table{width:100%;border-collapse:collapse}td,th{padding:11px 0;border-bottom:1px solid #8883;text-align:start}td:last-child{font-weight:600;text-align:end;direction:ltr}b{font-size:18px}</style></head>
<body><h1>فحص السرعة</h1><p id="s">جارٍ القياس، ثوانٍ قليلة…</p><table id="t"></table><script>
var API=${JSON.stringify(api).replace(/</g, '\\u003c')},T=document.getElementById('t'),S=document.getElementById('s');
function row(k,v){var r=T.insertRow();r.insertCell().textContent=k;r.insertCell().textContent=v}
function mid(a){return a.slice().sort(function(x,y){return x-y})[Math.floor(a.length/2)]}
async function ask(u){var t=performance.now(),r=await fetch(u,{cache:'no-store'});await r.text();return{ms:Math.round(performance.now()-t),id:r.headers.get('x-hcdn-request-id')||'',up:Number(r.headers.get('x-hcdn-upstream-rt'))*1000}}
(async function(){try{var n=await ask('/healthz'),w=[],up=[],points={},a=[];
for(var i=0;i<8;i++){var x=await ask('/healthz');w.push(x.ms);if(x.up)up.push(x.up);var p=(x.id.split('-').slice(1).join('-')||'?');points[p]=1}
await ask(API+'/health/live');for(i=0;i<5;i++)a.push((await ask(API+'/health/live')).ms);
row('الموقع',mid(w)+' ms');row('أبطأ مرة',Math.max.apply(0,w)+' ms');row('أول طلب',n.ms+' ms');row('الخادم',mid(a)+' ms');row('نقطة الشبكة',Object.keys(points).join(', '));row('من النقطة إلى الخادم',up.length?Math.round(mid(up))+' ms':'?');
var c=navigator.connection;if(c)row('الاتصال',[c.type,c.effectiveType].filter(Boolean).join(' '));S.innerHTML='<b>انتهى الفحص.</b> أرسل صورة من هذه الشاشة.'}catch(e){S.textContent='تعذّر الفحص: '+e.message}})();
</script></body></html>`;

export function GET() {
  return new Response(page(API_URL), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}

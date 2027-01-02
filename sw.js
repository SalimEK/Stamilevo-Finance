// Keep the established cache family so previous releases are cleaned up safely.
const CACHE='personal-finance-shell-v1.0.101';
const ASSETS=['./','./index.html','./app.js','./styles.css','./core.js','./currency-data.js','./views.js','./health-insights.js','./report-summary.js','./report-trends.js','./report-lookback.js','./forecast.js','./income.js','./views.css','./entry.js','./recurrence.js','./payees.js','./favourites.js','./tags.js','./tags-data.js','./bulk.js','./bulk-data.js','./external-import.js','./entry.css','./settings.js','./settings.css','./champagne.css','./manifest.webmanifest','./version.json','./icon.svg','./icon-180.png','./icon-192.png','./icon-512.png','./fonts/DMSans_400Regular.ttf','./fonts/DMSans_700Bold.ttf','./fonts/PlayfairDisplay_700Bold.ttf','./legal.js','./legal-content.js','./drafts.js','./assets/stamilevo-finance-wordmark.svg','./assets/stamilevo-finance-wordmark-v91.svg','./assets/Stamilevo-Finance-Legal-Package.pdf','./assets/finance-legal-page-1.png','./assets/finance-legal-page-2.png','./assets/finance-legal-page-3.png','./assets/finance-legal-page-4.png','./assets/finance-legal-page-5.png','./LICENSE','./fonts/DMSans-OFL.txt','./fonts/PlayfairDisplay-OFL.txt'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 try{
  await Promise.all(ASSETS.map(async asset=>{
   const canonical=new URL(asset,self.registration.scope),fresh=new URL(canonical);
   fresh.searchParams.set('_release','1.0.101');
   const response=await fetch(fresh,{cache:'reload'});
   if(!response.ok)throw Error('Update file unavailable: '+asset);
   if(asset==='./version.json'&&(await response.clone().json()).version!=='1.0.101')throw Error('Release not yet available');
   if(asset==='./app.js'&&!(await response.clone().text()).includes("const VERSION='1.0.101'"))throw Error('Release files not yet available');
   await cache.put(canonical,response);
  }));
 }catch(error){await caches.delete(CACHE);throw error}
})()));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('personal-finance-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING'||event.data==='SKIP_WAITING')self.skipWaiting()});
self.addEventListener('fetch',event=>{let req=event.request,url=new URL(req.url);if(req.method!=='GET'||url.origin!==self.location.origin)return;
 if(url.pathname.endsWith('/version.json')){event.respondWith(fetch(req,{cache:'no-store'}).catch(()=>caches.match(req)));return;}
 event.respondWith(caches.open(CACHE).then(cache=>cache.match(req,{ignoreSearch:true}).then(hit=>hit||fetch(req).catch(()=>req.mode==='navigate'?cache.match('./index.html'):Response.error()))));
});

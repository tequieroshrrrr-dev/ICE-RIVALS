// Set deterministic defaults before app.js dynamically imports roster/model data.
const url=new URL(location.href);
for(const [key,value]of Object.entries({assets:'free',era:'2026',mode:'shootout'}))url.searchParams.set(key,value);
for(const key of ['play','qa','resurface','watch','tv'])url.searchParams.delete(key);
if(!url.searchParams.has('perf'))url.searchParams.set('perf','60');
history.replaceState(null,'',url);
await import('./app.js');

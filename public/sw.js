self.addEventListener('push',event=>{
 let data={};try{data=event.data.json()}catch{}
 event.waitUntil(self.registration.showNotification('CW-Gram',{body:'Новое сообщение',tag:'cw-'+(data.chatId||'message'),data:{chatId:data.chatId||''},icon:'/art/star.png'}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const target=new URL('/',self.location.origin);target.searchParams.set('chat',event.notification.data?.chatId||'');
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async clients=>{
  const c=clients.find(c=>new URL(c.url).origin===target.origin);
  if(c){await c.focus();c.postMessage({chatId:event.notification.data?.chatId});}else await self.clients.openWindow(target.href);
 }));
});

'use strict';
const { parseCwNumber } = require('./phone');
const numbers=[['88888',20,'premium','Пять восьмёрок'],['77777',20,'premium','Пять семёрок'],['11111',20,'premium','Пять единиц'],['00001',18,'premium','Первый номер'],['12345',15,'pattern','Прямая последовательность'],['54321',15,'pattern','Обратная последовательность'],['10101',12,'pattern','Чередование цифр'],['12121',12,'pattern','Симметричная комбинация'],['90909',12,'pattern','Чередование цифр'],['77700',10,'pattern','Три семёрки'],['10000',10,'pattern','Круглый номер'],['12300',8,'pattern','Лёгко запомнить'],['22233',8,'pattern','Повторяющиеся цифры'],['20206',5,'simple','Лаконичный номер'],['18942',3,'simple','Базовый номер'],['40673',3,'simple','Базовый номер']];
const names=[['nyx',20,'short','Три символа'],['void',18,'short','Мрачный минимализм'],['zero',18,'short','Четыре символа'],['luxe',18,'short','Лаконичное имя'],['orbit',15,'rare','Космическое имя'],['ghost',15,'rare','Мистический стиль'],['frost',12,'rare','Ледяное имя'],['gram',18,'short','Четыре символа'],['snow',12,'short','Зимний стиль'],['velvet',10,'style','Мягкое звучание'],['cwstar',8,'style','Для фанатов CW'],['neonwave',5,'style','Неоновый стиль']];
const products=[...numbers.map(x=>make('number',x)),...names.map(x=>make('username',x))];
function make(type,[value,price,tier,desc]){return {id:type+':'+value,type,value,price,tier,desc};}

const byId = new Map(products.map(p=>[p.id,p]));
function usernameKey(value){return typeof value==='string'?value.trim().replace(/^@/,'').toLowerCase():'';}
function ownedIds(user){return Array.isArray(user.marketPurchases)?user.marketPurchases:[];}
function publicPurchases(user,showPhone=true){return ownedIds(user).filter(p=>showPhone||p.type!=='number').map(({id,type,value,price,acquiredAt})=>({id,type,value,price,acquiredAt}));}
function state(users, product){
  for(const u of Object.values(users)){
    if(ownedIds(u).some(p=>p.id===product.id))return 'sold';
    if(product.type==='number' && u.normPhone==='+888'+product.value)return 'occupied';
    if(product.type==='username' && usernameKey(u.username)===product.value)return 'occupied';
  }
  return 'available';
}
function inventory(users){return products.map(p=>({...p,status:state(users,p)}));}
function usernameError(users,value,current){
  if(typeof value!=='string')return 'Некорректное имя пользователя';
  const key=usernameKey(value);
  if(!key)return value.trim()?'Некорректное имя пользователя':null;
  if(current && key===usernameKey(current.username))return null;
  if(!/^[a-z0-9_]{5,32}$/.test(key))return 'Обычный юзернейм должен содержать 5–32 латинских символа, цифры или _';
  if(byId.has('username:'+key))return 'Этот юзернейм зарезервирован в CW Market';
  if(Object.values(users).some(u=>u.id!==current?.id&&(usernameKey(u.username)===key||ownedIds(u).some(p=>p.id==='username:'+key))))return 'Юзернейм уже занят';
  return null;
}
function phoneError(users,cw,current){
  if(current?.normPhone===cw.norm)return null;
  if(byId.has('number:'+cw.norm.slice(4))||Object.values(users).some(u=>ownedIds(u).some(p=>p.id==='number:'+cw.norm.slice(4))))return 'Этот номер зарезервирован в CW Market';
  if(Object.values(users).some(u=>u.id!==current?.id && u.normPhone===cw.norm))return 'Этот номер уже занят';
  return null;
}
function grant(users,target,id,customPrice){
  let p=byId.get(id);
  if(!p && typeof id==='string' && Number.isInteger(customPrice) && customPrice>=1 && customPrice<=20){
    const match=/^(username):([a-z0-9_]{3,32})$|^(number):(\d{5})$/.exec(id);
    if(match){const type=match[1]||match[3],value=match[2]||match[4];p={id,type,value,price:customPrice};}
  }
  if(!p)return {error:'Товар не найден'};
  if(ownedIds(target).some(x=>x.id===p.id))return {error:'Этот ID уже выдан этому пользователю'};
  if(state(users,p)!=='available')return {error:'Этот ID уже занят или продан'};
  const purchase={id:p.id,type:p.type,value:p.value,price:p.price,acquiredAt:Date.now()};
  (target.marketPurchases ||= []).push(purchase);
  if(p.type==='number'){const cw=parseCwNumber('+888'+p.value);target.phone=cw.display;target.normPhone=cw.norm;}
  return {purchase};
}
module.exports={inventory,usernameKey,usernameError,phoneError,grant,publicPurchases,ownedIds};

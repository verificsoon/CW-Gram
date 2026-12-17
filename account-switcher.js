'use strict';
// A device's account list is not an identity or registration credential.
function resolveAccounts(db, currentToken, candidates, isSessionValid) {
 if(!Array.isArray(candidates)||candidates.length>4||candidates.some(t=>typeof t!=='string'||!/^[a-f0-9]{64}$/.test(t)))return null;
 const result=[], seen=new Set();
 for(const token of [currentToken,...candidates]){
  const session=db.sessions[token],user=session&&db.users[session.userId];
  if(!isSessionValid(session)||!user||user.banned||user.deleted||seen.has(user.id))continue;
  seen.add(user.id);
  result.push({token,id:user.id,name:[user.firstName,user.lastName].filter(Boolean).join(' '),phone:user.phone,premium:!!user.premium&&!user.frozen,current:token===currentToken});
 }
 const limit=result.some(a=>a.premium)?4:3;
 return {limit,accounts:result.slice(0,limit),overflow:result.length>limit};
}
module.exports={resolveAccounts};

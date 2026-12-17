const {test}=require('node:test');
const assert=require('node:assert/strict');
const {expandCatalog,series,limited}=require('../gift-catalog');
test('complete dated series catalog, no duplicate keys or retired experiments',()=>{
 const old=[{slug:'durovscap',name:"Durov's Cap",stars:1000,limit:4774,sampleId:986,bg:['#252525','#101010']},{slug:'astrofox',name:'Astro Fox'}];
 const cat=expandCatalog(old,[]);
 assert.equal(series.length,125);assert.equal(limited.length,15);
 assert.equal(new Set(cat.nft.map(g=>g.slug)).size,125);
 assert.equal(cat.nft.find(g=>g.slug==='durovscap').sampleId,986);
 assert.ok(!cat.nft.some(g=>g.slug==='astrofox'));
 assert.ok(cat.nft.every(g=>g.art&&g.preview));
});

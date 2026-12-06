const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {join}=require('node:path');
const source=readFileSync(join(__dirname,'../arcade/assets/ad-banner.js'),'utf8');
function setup(choice='accepted',embedded=false,crossOrigin=false) {
  const nodes=new Map();const get=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,dataset:{},listeners:{},children:[],addEventListener(e,fn){this.listeners[e]=fn;},append(x){this.children.push(x);},replaceChildren(){this.children=[];},getBoundingClientRect(){return {height:128};},focus(){},click(){this.listeners.click({currentTarget:this});}});return nodes.get(id);};
  let now=0,id=0,mutation;const timers=new Map();
  const storage=new Map([['arcade-adsterra-consent-v1',choice]]);
  const document={getElementById:get,documentElement:{clientWidth:1440},body:{style:{setProperty(){}}},fullscreenElement:null,querySelector:()=>({focus(){}}),addEventListener(){},createElement:()=>({setAttribute(){}})};
  const window={location:{origin:'https://www.calcolatrice.website'},addEventListener(){}};window.self=window;window.top=embedded?{location:{href:'about:blank'}}:window;if(crossOrigin)Object.defineProperty(window.top,'location',{get(){throw Error('Cross-origin');}});
  runInNewContext(source,{window,document,URL,location:{reload(){}},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},MutationObserver:class {constructor(fn){mutation=fn;}observe(){}},ResizeObserver:class{observe(){}},setTimeout:(fn,delay)=>{timers.set(++id,{at:now+delay,fn});return id;},clearTimeout:id=>timers.delete(id)});
  return {get,storage,update:()=>mutation(),advance(ms){now+=ms;for(const [id,t]of [...timers])if(t.at<=now){timers.delete(id);t.fn();}},timers};
}
test('closing an accepted ad hides it for 210 seconds, then restores the same unit',()=>{
 const a=setup();const slot=a.get('ad-banner-slot');assert.equal(slot.children.length,1);
 a.get('ad-banner-close').click();assert.equal(a.get('ad-banner').hidden,true);
 a.advance(209999);assert.equal(a.get('ad-banner').hidden,true);
 a.advance(1);assert.equal(a.get('ad-banner').hidden,false);assert.equal(slot.children.length,1);
 a.get('ad-banner-close').click();a.advance(209999);assert.equal(a.get('ad-banner').hidden,true);a.advance(1);assert.equal(a.get('ad-banner').hidden,false);assert.equal(slot.children.length,1);
});
test('timer expiry respects player and fullscreen visibility, and returns with the catalog',()=>{
 const a=setup();a.get('ad-banner-close').click();a.get('home').hidden=true;a.advance(210000);assert.equal(a.get('ad-banner').hidden,true);
 a.get('home').hidden=false;a.update();assert.equal(a.get('ad-banner').hidden,false);
});
test('closing the consent prompt refuses tracking and never schedules another prompt',()=>{
 const a=setup('');a.get('ad-banner-close').click();a.advance(210000);
 assert.equal(a.storage.get('arcade-adsterra-consent-v1'),'rejected');assert.equal(a.get('ad-banner').hidden,true);assert.equal(a.get('ad-banner-slot').children.length,0);assert.equal(a.timers.size,0);
 const b=setup('rejected');b.advance(210000);assert.equal(b.get('ad-banner').hidden,true);assert.equal(b.get('ad-banner-slot').children.length,0);
});

test('approved about:blank launcher loads an ad only after consent',()=>{
 const accepted=setup('accepted',true);assert.equal(accepted.get('ad-preferences').hidden,false);assert.equal(accepted.get('ad-banner-slot').children.length,1);
 const pending=setup('',true);assert.equal(pending.get('ad-banner-slot').children.length,0);pending.get('ad-banner-accept').click();assert.equal(pending.get('ad-banner-slot').children.length,1);
 const rejected=setup('rejected',true);assert.equal(rejected.get('ad-banner-slot').children.length,0);assert.equal(rejected.get('ad-banner').hidden,true);
});
test('unrelated cross-origin embedding does not load ad scripts',()=>{
 const a=setup('accepted',true,true);assert.equal(a.get('ad-banner-slot').children.length,0);
});

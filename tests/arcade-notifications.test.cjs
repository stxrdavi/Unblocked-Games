const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const {resolve} = require('node:path');
const source=readFileSync(resolve(__dirname,'../arcade/assets/notifications.js'),'utf8');
function setup({native=true,failPopover=false}={}) {
  const nodes=new Map();
  const get=id=>{if(!nodes.has(id)) nodes.set(id,{hidden:true,attributes:{},setAttribute(k,v){this.attributes[k]=v;},removeAttribute(k){delete this.attributes[k];},matches(){return this.open===true;}});return nodes.get(id);};
  const handlers={};const windowHandlers={};const timers=new Map();let nextTimer=0;let shows=0;
  const box=get('arcade-notice');
  const body={append(node){node.parentElement=this;}};
  const stage=get('player-stage');stage.append=function(node){node.parentElement=this;};
  body.append(box);
  if(native) {
    box.showPopover=()=>{shows++;if(failPopover) throw new Error('Popover unavailable');assert.equal(box.attributes.popover,'manual');box.open=true;};
    box.hidePopover=()=>{box.open=false;};
  }
  const document={body,fullscreenElement:null,addEventListener:(e,fn)=>handlers[e]=fn,exitFullscreen:async()=>{document.fullscreenElement=null;handlers.fullscreenchange();}};
  const notices=runInNewContext(source+'\narcadeNotices',{get,document,window:{addEventListener:(e,fn)=>windowHandlers[e]=fn},profileSession:{username:'member'},setTimeout:fn=>{timers.set(++nextTimer,fn);return nextTimer;},clearTimeout:id=>timers.delete(id),CustomEvent:class{}});
  return {notices,get,box,document,stage,body,shows:()=>shows,fullscreen(on){document.fullscreenElement=on?stage:null;handlers.fullscreenchange();},expire(){const fn=timers.values().next().value;fn?.();}};
}
test('DM and mention notices show in normal play without needing fullscreen or popovers',()=>{
  const app=setup();
  app.notices.push({title:'Messaggio privato',detail:'Amico'});
  app.notices.push({title:'Menzione nella chat globale',detail:'Altro amico'});
  assert.equal(app.box.hidden,false);
  assert.equal(app.box.parentElement,app.body);
  assert.equal(app.box.attributes.popover,undefined);
  assert.equal(app.shows(),0);
  assert.equal(app.get('notice-title').textContent,'Messaggio privato');
  app.expire();
  assert.equal(app.get('notice-title').textContent,'Menzione nella chat globale');
  assert.equal(app.box.hidden,false);
});
test('an active notice survives entering and leaving fullscreen, and reply opens the chat',async()=>{
  const app=setup();let replies=0;
  app.notices.push({title:'Messaggio',detail:'Amico',reply:()=>replies++});
  app.fullscreen(true);
  assert.equal(app.box.parentElement,app.stage);
  assert.equal(app.box.open,true);
  app.fullscreen(false);
  assert.equal(app.box.parentElement,app.body);
  assert.equal(app.box.attributes.popover,undefined);
  assert.equal(app.box.hidden,false);
  await app.get('notice-reply').onclick();
  assert.equal(replies,1);
  assert.equal(app.box.hidden,true);
  app.fullscreen(true);
  app.notices.push({title:'Menzione',detail:'Amico',reply:()=>replies++});
  await app.get('notice-reply').onclick();
  assert.equal(app.document.fullscreenElement,null);
  assert.equal(replies,2);
});
test('fallback stays visible when popovers are unsupported or fail; open-chat suppression still applies',()=>{
  for(const options of [{native:false},{failPopover:true}]) {
    const app=setup(options);app.fullscreen(true);
    app.notices.push({title:'Menzione',detail:'Amico',suppressed:()=>false});
    assert.equal(app.box.hidden,false);
    assert.equal(app.box.attributes.popover,undefined);
    app.get('notice-ignore').onclick();
    app.notices.push({title:'Already reading',suppressed:()=>true});
    assert.equal(app.box.hidden,true);
  }
});

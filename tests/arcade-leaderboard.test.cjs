const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const {resolve} = require('node:path');
const source = readFileSync(resolve(__dirname, '../arcade/assets/leaderboard.js'), 'utf8');
class Element {
  constructor() { this.children=[]; this.events={}; this.attributes={}; this.dataset={}; this.open=false; }
  addEventListener(event, handler) { this.events[event]=handler; }
  fire(event) { return this.events[event]?.(); }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children=children; }
  setAttribute(name,value) { this.attributes[name]=value; }
  showModal() { this.open=true; }
  close() { this.open=false; this.fire('close'); }
}
function setup(fetcher) {
  const nodes=new Map();
  const get=id => { if(!nodes.has(id)) nodes.set(id,new Element()); return nodes.get(id); };
  const tabs=['players','games','chat'].map(key=>{const e=new Element();e.dataset.ranking=key;return e;});
  get('leaderboard-dialog').querySelectorAll=()=>tabs;
  let calls=0;
  runInNewContext(source, {get,document:{createElement:()=>new Element()},byId:new Map([['2048',{title:'2048',cover:'assets/2048.jpg'}]]),Intl,Date,AbortController,AbortSignal,authBase:'https://example.test',authKey:'public',fetch:(...args)=>{calls++;return fetcher(...args);}});
  return {get,tabs,calls:()=>calls};
}
const data={players:[{username:'<img onerror=alert(1)>',seconds:3690}],games:[{game:'2048',seconds:7200,players:2}],chat:[{username:'Ospite ABCDE',messages:19,is_guest:true}]};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('rankings load on demand, tabs reuse the result, and user content is plain text',async()=>{
  const app=setup(async()=>({ok:true,json:async()=>data}));
  assert.equal(app.calls(),0);
  app.get('leaderboard-open').fire('click');await flush();
  assert.equal(app.calls(),1);
  let row=app.get('leaderboard-list').children[0];
  assert.equal(row.children[1].children[0].children[0].textContent,data.players[0].username);
  assert.equal(row.children[2].textContent,'1 h 1 min');
  app.tabs[1].fire('click');
  row=app.get('leaderboard-list').children[0];
  assert.equal(row.children[1].children[1].children[0].textContent,'2048');
  assert.equal(row.children[2].textContent,'2 h 0 min');
  app.tabs[2].fire('click');
  assert.equal(app.get('leaderboard-list').children[0].children[2].textContent,'19');
  assert.equal(app.tabs[2].attributes['aria-pressed'],'true');
  app.get('leaderboard-close').fire('click');
  app.get('leaderboard-open').fire('click');await flush();
  assert.equal(app.calls(),1);
  app.get('leaderboard-refresh').fire('click');await flush();
  assert.equal(app.calls(),2);
});
test('a failed request can be retried and empty results have an explicit message',async()=>{
  let fail=true;
  const app=setup(async()=>({ok:!fail,json:async()=>({players:[],games:[],chat:[]})}));
  app.get('leaderboard-open').fire('click');await flush();
  assert.match(app.get('leaderboard-status').textContent,/non disponibili/);
  assert.equal(app.get('leaderboard-refresh').disabled,false);
  fail=false;app.get('leaderboard-refresh').fire('click');await flush();
  assert.match(app.get('leaderboard-status').textContent,/nessuna attività/);
});
test('closing during loading aborts and an old response cannot replace a newer result',async()=>{
  const waiting=[];
  const app=setup((url,options)=>new Promise(resolve=>waiting.push({resolve,signal:options.signal})));
  app.get('leaderboard-open').fire('click');
  app.get('leaderboard-close').fire('click');
  assert.equal(waiting[0].signal.aborted,true);
  app.get('leaderboard-open').fire('click');
  waiting[1].resolve({ok:true,json:async()=>data});await flush();
  waiting[0].resolve({ok:true,json:async()=>({players:[],games:[],chat:[]})});await flush();
  assert.equal(app.get('leaderboard-list').children.length,1);
  assert.equal(app.get('leaderboard-refresh').disabled,false);
});

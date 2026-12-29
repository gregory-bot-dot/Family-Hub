const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const worker = fs.readFileSync("worker.js","utf8");
const app = fs.readFileSync("app.js","utf8");
test("JavaScript syntax", () => {
  new vm.SourceTextModule(worker);
  new vm.Script(app);
});
const context = vm.createContext({URL, Response, console});
const start = worker.indexOf("function isAllowedPushEndpoint(");
const end = worker.indexOf("async function sendWebPush(",start);
vm.runInContext(worker.slice(start,end),context);
test("push destination allowlist", () => {
  for (const url of ["https://web.push.apple.com/a","https://fcm.googleapis.com/a","https://updates.push.services.mozilla.com/a"]) assert.equal(context.isAllowedPushEndpoint(url),true);
  for (const url of ["http://web.push.apple.com/a","https://evil.example/a","https://web.push.apple.com.evil.example/a","https://127.0.0.1/a","https://user@web.push.apple.com/a"]) assert.equal(context.isAllowedPushEndpoint(url),false);
});
test("push snapshot excludes private collections", () => {
  const section = worker.slice(worker.indexOf("const snapshot = {"),worker.indexOf('await env.PUSH_STORE.put("family-data", JSON.stringify(snapshot))'));
  assert.ok(section.includes("events:") && section.includes("tasks:") && section.includes("shopping:"));
  assert.doesNotMatch(section,/expenses|familyNotes|dogProfile|vehicles/);
});
test("backup encryption roundtrip and incorrect password", async () => {
  const start = app.indexOf("const backupEncode");
  const end = app.indexOf("if (exportBackupButton)",start);
  const ctx = vm.createContext({crypto:require("node:crypto").webcrypto,TextEncoder,TextDecoder,btoa,atob,Uint8Array});
  vm.runInContext(app.slice(start,end),ctx);
  const data = {format:"family-hub-backup",version:1,data:{tasks:[]}};
  const encrypted = await ctx.encryptBackup(data,"test-password-123");
  assert.equal(JSON.stringify(await ctx.decryptBackup(encrypted,"test-password-123")),JSON.stringify(data));
  await assert.rejects(ctx.decryptBackup(encrypted,"incorrect-password"));
});

test("push revocation rejects unauthorized users and deletes only the requested subscription", async () => {
  const start = worker.indexOf("async function handlePushUnsubscribe(");
  const end = worker.indexOf("async function handlePushSnapshot(",start);
  const deleted = [];
  const ctx = vm.createContext({Response,TextEncoder,crypto:require("node:crypto").webcrypto,isAuthorizedUser:async token=>token==="valid"});
  vm.runInContext(worker.slice(start,end),ctx);
  const env = {PUSH_STORE:{delete:async key=>deleted.push(key)}};
  const request = token=>new Request("https://example.test/push/unsubscribe",{method:"POST",headers:{Authorization:"Bearer "+token},body:JSON.stringify({endpoint:"https://web.push.apple.com/test"})});
  assert.equal((await ctx.handlePushUnsubscribe(request("invalid"),env,{})).status,401);
  assert.equal(deleted.length,0);
  assert.equal((await ctx.handlePushUnsubscribe(request("valid"),env,{})).status,204);
  assert.equal(deleted.length,1);
  assert.match(deleted[0],/^subscription:[a-f0-9]{64}$/);
});

const mergeContext = vm.createContext({});
vm.runInContext(app.slice(app.indexOf("function mergeFamilyChanges("),app.indexOf("function save() {",app.indexOf("function mergeFamilyChanges("))),mergeContext);
const merge = (base,local,remote)=>JSON.parse(JSON.stringify(mergeContext.mergeFamilyChanges(base,local,remote)));
test("concurrent additions preserve both devices",()=>{
  assert.deepEqual(merge({tasks:[]},{tasks:[{id:"a"}]},{tasks:[{id:"b"}]}),{tasks:[{id:"b"},{id:"a"}]});
});
test("independent fields of same task survive",()=>{
  const base={tasks:[{id:"a",title:"old",done:false}]};
  assert.deepEqual(merge(base,{tasks:[{id:"a",title:"old",done:true}]},{tasks:[{id:"a",title:"new",done:false}]}),{tasks:[{id:"a",title:"new",done:true}]});
});
test("deletion preserves unrelated remote additions",()=>{
  assert.deepEqual(merge({tasks:[{id:"a"}]},{tasks:[]},{tasks:[{id:"a"},{id:"b"}]}),{tasks:[{id:"b"}]});
});
test("remote deletion is not resurrected by local edit",()=>{
  assert.deepEqual(merge({tasks:[{id:"a",done:false}]},{tasks:[{id:"a",done:true}]},{tasks:[]}),{tasks:[]});
});
test("unrelated collections preserve remote changes",()=>{
  assert.deepEqual(merge({tasks:[],shopping:[]},{tasks:[{id:"a"}],shopping:[]},{tasks:[],shopping:[{id:"b"}]}),{tasks:[{id:"a"}],shopping:[{id:"b"}]});
});

test("pending changes survive reopening and merge with remote changes",()=>{
  const base={tasks:[{id:"a",done:false}],shopping:[]};
  const pending=JSON.parse(JSON.stringify({base,local:{tasks:[{id:"a",done:true}],shopping:[]}}));
  assert.deepEqual(merge(pending.base,pending.local,{tasks:[{id:"a",done:false},{id:"b"}],shopping:[{id:"c"}]}),{tasks:[{id:"a",done:true},{id:"b"}],shopping:[{id:"c"}]});
});
test("dog profile independent fields survive",()=>{
  assert.deepEqual(merge({dogProfile:{name:"Vaiko",weight:"10",food:"A"}},{dogProfile:{name:"Vaiko",weight:"11",food:"A"}},{dogProfile:{name:"Vaiko",weight:"10",food:"B"}}),{dogProfile:{name:"Vaiko",weight:"11",food:"B"}});
});
test("replaying a committed addition does not duplicate it",()=>{
  const local={tasks:[{id:"a"}]};
  assert.deepEqual(merge({tasks:[]},local,local),local);
});

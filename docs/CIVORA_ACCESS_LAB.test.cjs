const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const html = fs.readFileSync(path.join(__dirname, "CIVORA_ACCESS_LAB.html"), "utf8");
const match = html.match(/<script id="solver">([\s\S]*?)<\/script>/);
assert.ok(match, "solver script exists");
const context = vm.createContext({});
vm.runInContext(match[1], context);
const solve = (...args) => context.solveAccess(...args);
const sample = solve([20,100],[80,50],[[4,9],[7,12]],10);
assert.equal(sample.served,100);
assert.equal(sample.unserved,20);
assert.equal(solve([20,100],[80,50],[[4,9],[7,9]],10).served,120);
assert.equal(solve([5,5],[0,0],[[4,9],[7,12]],10).served,0);
const base = {north:20,south:100,capA:80,capB:50,limit:10,budget:10,crossCost:9,slotCost:5};
assert.equal(context.evaluateAccess(base).recommended.name,"Accessible crossing");
assert.equal(context.evaluateAccess({...base,budget:5}).recommended.name,"Extra clinic A slots");
// Compare the optimizer against exhaustive enumeration on small fixtures.
let count=0;
for(let n=0;n<=3;n++)for(let s=0;s<=3;s++)
for(let a=0;a<=3;a++)for(let b=0;b<=3;b++)
for(const limit of [3,4,7,9,10,12]){
  const times=[[4,9],[7,12]];
  let bestServed=-1,bestMinutes=Infinity;
  for(let na=0;na<=n;na++)for(let nb=0;nb<=n-na;nb++)
  for(let sa=0;sa<=s;sa++)for(let sb=0;sb<=s-sa;sb++){
    if(na+sa>a||nb+sb>b)continue;
    if((na&&4>limit)||(nb&&9>limit)||(sa&&7>limit)||(sb&&12>limit))continue;
    const served=na+nb+sa+sb,minutes=4*na+9*nb+7*sa+12*sb;
    if(served>bestServed||(served===bestServed&&minutes<bestMinutes)){
      bestServed=served;bestMinutes=minutes;
    }
  }
  const result=solve([n,s],[a,b],times,limit);
  assert.equal(result.served,bestServed);
  assert.equal(result.minutes,bestMinutes);
  count++;
}
console.log("Passed "+count+" exhaustive comparisons and scenario checks.");

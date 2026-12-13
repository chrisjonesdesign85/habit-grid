const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
function source(file){return fs.readFileSync(path.join(root,'src/js',file),'utf8').replace(/\r\n/g,'\n');}
function before(s,marker){const i=s.indexOf(marker); assert.ok(i>=0,`Source boundary missing: ${marker}`);return s.slice(0,i);}
function load(){
  // Execute original source fragments without startup or DOM event handlers.
  const fixed=new Date(2026,11,15,12).getTime();
  class FixedDate extends Date {constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}}
  const context=vm.createContext({Date:FixedDate,crypto:require('node:crypto').webcrypto,liveMode:true,liveInitial:null});
  const state=before(source('core/state-and-habit-metrics.js'),'function renderTabs()');
  const tasks=before(source('modules/tasks.js'),'function taskList()');
  const expansion=source('modules/productivity.js').split('\n').find(l=>l.startsWith('function validExpansion('));
  assert.ok(expansion,'Missing validation function');
  vm.runInContext(tasks+'\n'+expansion+'\n'+state,context);
  return expression=>vm.runInContext(expression,context);
}
const cases=[
 ['February 2027 has 28 days','days(2)',28],
 ['February 2028 has 29 days',"{let x=fresh();for(let i=13;i<=14;i++){let d=new Date(2026,11+i,1);x.months[iso(d).slice(0,7)]={habits:[],notes:{}}}adoptCalendar(x);days(14)}",29],
 ['December has 31 days','days(0)',31],
 ['Five out of ten complete',"rate({done:5,partial:0,opps:10})",50],
 ['Partial credit',"rate({done:1,partial:1,opps:2})",75],
 ['No eligible opportunities',"rate({done:0,partial:0,opps:0})",null],
 ['Rest days excluded',"stats({start:'2026-12-14',log:{14:4,15:1}},0).score",100],
 ['Future day excluded',"eligible({start:'2026-12-11',log:{16:1}},0,16)",false],
 ['Before start excluded',"eligible({start:'2026-12-14',log:{}},0,13)",false],
 ['Unscheduled day excluded',"eligible({start:'2026-12-11',schedule:[1],log:{}},0,15)",false],
 ['Unlogged eligible day counts',"stats({start:'2026-12-14',log:{14:1}},0).score",50],
 ['Current streak through today',"{let h=data.months[keys[0]].habits[0];h.start='2026-12-13';h.log={13:1,14:1,15:1};streak(h)[0]}",3],
 ['Missed day breaks streak',"{let h=data.months[keys[0]].habits[0];h.start='2026-12-11';h.log={11:1,12:1,13:3,14:1,15:1};streak(h)[1]}",2],
 ['One time only',"occurs({start:'2026-12-11',repeat:'once'},'2026-12-12')",false],
 ['Daily recurrence',"occurs({start:'2026-12-11',repeat:'daily'},'2026-12-15')",true],
 ['Weekday excludes Saturday',"occurs({start:'2026-12-11',repeat:'weekdays'},'2026-12-12')",false],
 ['Weekly recurrence',"occurs({start:'2026-12-11',repeat:'weekly'},'2026-12-18')",true],
 ['Monthly short month',"occurs({start:'2027-01-31',repeat:'monthly'},'2027-02-28')",true],
 ['Monthly leap year',"occurs({start:'2028-01-31',repeat:'monthly'},'2028-02-29')",true],
 ['End date respected',"occurs({start:'2026-12-11',end:'2026-12-14',repeat:'daily'},'2026-12-15')",false],
 ['Invalid calendar date',"taskDate('2027-02-29')",false],
 ['Fresh workspace valid','valid(fresh())',true],
 ['Invalid habit status rejected',"{let x=fresh();x.months[keys[0]].habits[0].log[1]=9;valid(x)}",false],
 ['Duplicate habit ID rejected',"{let x=fresh();x.months[keys[0]].habits.push(x.months[keys[0]].habits[0]);valid(x)}",false],
 ['Invalid task date rejected',"validTasks([{id:'1',title:'Test',start:'2027-02-29',repeat:'daily',mission:'',archived:false,done:{}}])",false],
 ['Valid task accepted',"validTasks([{id:'1',title:'Test',start:'2027-02-28',repeat:'daily',mission:'',archived:false,done:{}}])",true],
];
for(const [name,expression,expected] of cases)test(name,()=>assert.equal(load()(expression),expected));

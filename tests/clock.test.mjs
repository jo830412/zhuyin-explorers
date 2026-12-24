import test from "node:test";
import assert from "node:assert/strict";
import { clockAngles, clockKey, clockText, dialSvg, makeClockQuestion, startClock, answerClock } from "../dist/clock.js";
import { createProgress } from "../dist/learning.js";
import { makeHoliday, readHoliday, holidayScore, retryHoliday, currentHolidayIndex, finishHolidayQuestion, holidayQuestionPlan, holidayQuestionTarget, holidayResumeSubject, updateHolidayMathTopics } from "../dist/holiday.js";

test("analog clock hands are correct at both hours and half hours, including 12 o'clock", () => {
  assert.deepEqual(clockAngles({hour:12, minute:0}), {hour:0,minute:0});
  assert.deepEqual(clockAngles({hour:12, minute:30}), {hour:15,minute:180});
  assert.deepEqual(clockAngles({hour:3, minute:30}), {hour:105,minute:180});
  assert.equal(clockText({hour:1, minute:0}), "1:00");
  const svg = dialSvg({hour:12,minute:0});
  assert.ok(svg.indexOf("clock-minute") < svg.indexOf("clock-hour"), "overlapping hands remain distinguishable");
});

test("five questions progress whole to half hours; correct choices unique and retry keys stable", () => {
  let seen = [];
  for (let pos=0; pos<5; pos++) {
    const question = makeClockQuestion(pos,{seen,random:()=>0});
    assert.equal(question.time.minute, pos<3?0:30);
    assert.equal(question.time.mode, pos%2===0?"dial":"digital");
    assert.equal(new Set(question.options.map(clockKey)).size,3);
    assert.equal(question.options.filter(option=>clockKey(option)===question.answer).length,1);
    seen.push(question.key);
    assert.equal(makeClockQuestion(pos,{target:question.key,random:()=>0.99}).key,question.key);
  }
  assert.equal(new Set(seen).size,5);
});

test("wrong answers and help score fairly; repeated taps don't count", () => {
  const q=makeClockQuestion(0,{random:()=>0});
  const [a,b]=q.options.map(clockKey).filter(key=>key!==q.answer);
  const fresh=startClock(q);
  assert.equal(answerClock(fresh,"invalid"),fresh);
  assert.equal(answerClock(fresh,q.answer).outcome,"first");
  const missed=answerClock(fresh,a);
  assert.equal(answerClock(missed,a),missed);
  assert.equal(answerClock(missed,q.answer).outcome,"hint");
  assert.equal(answerClock({...fresh,helped:true},q.answer).outcome,"hint");
  const shown=answerClock(missed,b);
  assert.equal(shown.outcome,"shown");
  assert.equal(answerClock(shown,q.answer),shown);
});

const restore = (data) => readHoliday({getItem:()=>JSON.stringify(data)});
function stage(run, outcome) {
  const index=currentHolidayIndex(run);
  for(let i=0, total=holidayQuestionPlan(run,index).length;i<total;i++){
    const key=run.stages[index]==="clock"?makeClockQuestion(i,{random:()=>0}).key:"key"+i;
    run=finishHolidayQuestion(run,index,i,outcome,key);
  }
  return run;
}
test("existing five-stage math records are preserved, new six-stage math requires 80 in clocks separately", () => {
  const old=makeHoliday(createProgress(),"math");
  assert.deepEqual(restore({runs:{math:old}}).runs.math,old);
  let run=makeHoliday(createProgress(),"math",{includeClock:true,mathLevel:1,mathTopics:{add:0,sub:1,shop:2}});
  assert.deepEqual(run.counts,[3,3,3,3,3,5]);
  for(let i=0;i<5;i++)run=stage(run,"first");
  run=stage(run,"shown");
  assert.equal(holidayScore(run).display,83.3);
  assert.equal(holidayScore(run).passed,false);
  assert.ok(updateHolidayMathTopics(undefined,run));
  let retry=retryHoliday(run);
  assert.deepEqual(retry.pending,[5]);
  assert.equal(holidayQuestionTarget(retry,5,0),run.keys[5][0]);
  assert.deepEqual(restore({runs:{math:retry}}).runs.math,retry);
  retry=stage(retry,"first");
  assert.equal(holidayScore(retry).passed,true);
});
test("standalone time practice resumes without changing prior math progress", () => {
  const math=makeHoliday(createProgress(),"math");
  const clock=makeHoliday(createProgress(),"clock");
  const q=makeClockQuestion(0,{random:()=>.5});
  const partial=finishHolidayQuestion(clock,0,0,"first",q.key);
  const data=restore({runs:{math,clock:partial},lastSubject:"clock"});
  assert.deepEqual(data.runs.math,math);
  assert.deepEqual(data.runs.clock,partial);
  assert.equal(holidayResumeSubject(data,"2026-12-25"),"clock");
});

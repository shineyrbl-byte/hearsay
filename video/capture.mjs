// Records a complete live run of Hearsay (real free-model calls) with per-scene marks + a state dump for the voiceover.
import { chromium } from "/Users/avishasrivastava/moss-and-moon/node_modules/playwright/index.mjs";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
const U = process.env.URL || "https://hearsay-blue.vercel.app/";
const b = await chromium.launch({ channel: "chrome", headless: false });
const ctx = await b.newContext({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1.5, colorScheme: "light" });
const p = await ctx.newPage();
await p.goto(U); await p.waitForTimeout(800);
rmSync("video/raw", { recursive: true, force: true }); mkdirSync("video/raw", { recursive: true });
const cdp = await ctx.newCDPSession(p);
const frames = [];
cdp.on("Page.screencastFrame", async (f) => {
  const name = `video/raw/f${String(frames.length).padStart(5, "0")}.jpg`;
  writeFileSync(name, Buffer.from(f.data, "base64")); frames.push({ name, t: f.metadata.timestamp });
  await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: 1920, maxHeight: 1140, everyNthFrame: 1 });
const t0 = Date.now(), marks = {};
const mark = (k) => { marks[k] = (Date.now() - t0) / 1000; console.log(k, marks[k]); };
const W = (ms) => p.waitForTimeout(ms);
const scroll = async (sel, block = "start") => { await p.evaluate(([s, bl]) => document.querySelector(s)?.scrollIntoView({ behavior: "smooth", block: bl }), [sel, block]); await W(1000); };
const scrollBy = async (y) => { await p.evaluate((dy) => window.scrollBy({ top: dy, behavior: "smooth" }), y); await W(900); };

// Scene: inputs
await W(1200); mark("inputs");
await p.click('[data-act="sample"]'); await W(2200);
await scrollBy(260); await W(2500);
await scrollBy(-400); await W(800);
// Scene: blind call
mark("blind");
await p.click('[data-act="start"]'); await W(1500);
for (const a of ["a1", "a2", "a3", "a4"]) { await p.click(`[data-act="gut"][data-a="${a}"][data-v="supported"]`); await W(900); }
await W(1500);
await p.click('[data-act="lock"]');
await p.waitForSelector(".board", { timeout: 90000 }); await W(1200);
const state = await p.evaluate(() => ({
  verdicts: [...document.querySelectorAll(".ass")].filter((a) => a.id).map((a) => ({ id: a.id.replace("card-", ""), text: a.querySelector(".t").textContent, calls: a.querySelector(".calls").innerText, math: a.querySelector(".math")?.textContent })),
  trace: [...document.querySelectorAll(".trace .s")].map((s) => s.innerText),
}));
// Scene: board overview a1
mark("board");
await W(2500);
await scroll("#card-a1 .ev-group:nth-of-type(2)", "start"); await W(2500);
// open first "against" quote in transcript if any
const against = await p.$("#card-a1 details[open] .ev.contradicts .linkish");
if (against) { await against.scrollIntoViewIfNeeded(); await W(600); await against.click(); await W(4000); await p.click('.drawer [data-act="closeDrawer"]'); await W(800); }
// Scene: pricing assumption + discounted
mark("pricing");
await scroll("#card-a3", "start"); await W(1500);
await p.evaluate(() => document.querySelectorAll("#card-a3 details").forEach((d) => d.setAttribute("open", ""))); await W(3000);
await scrollBy(300); await W(3000);
// Scene: challenge + mirror + trace
mark("challenge");
state.challenged = await p.evaluate(() => document.querySelector("#card-a3 details[open] .ev q")?.textContent);
state.a3 = await p.evaluate(() => [...document.querySelectorAll("#card-a3 .ev")].map((e) => e.querySelector("q").textContent + " | " + e.querySelector(".meta").innerText.replace(/\n/g, " ")));
const firstEv = await p.$("#card-a3 details[open] .ev [data-act='edit']");
if (firstEv) {
  await firstEv.scrollIntoViewIfNeeded(); await W(500); await firstEv.click(); await W(1500);
  const sel = await p.$("#card-a3 .ev.editing select[data-act='setStance']");
  if (sel) { await sel.selectOption("neutral"); await W(800); }
  // The re-tagged quote moves to "Discounted": open it and follow the card, so the viewer sees the score recompute.
  await p.evaluate(() => { document.querySelectorAll(".ev-group").forEach((d) => d.setAttribute("open", "")); document.querySelector(".ev.editing")?.scrollIntoView({ behavior: "smooth", block: "center" }); });
  await W(2500);
  await scroll("#card-a3", "start"); await W(2000);
  await p.evaluate(() => document.querySelector(".ev.editing [data-act='edit']")?.click()); await W(600);
}
mark("mirror");
await scroll(".side", "start"); await W(4500);
await scroll(".side .card:nth-child(2)", "start"); await W(4000);
// Scene: decide
mark("decide");
await scroll(".board", "start");
await p.click('[data-act="go"][data-step="4"]'); await W(2000);
const ev = Object.fromEntries(state.verdicts.map((v) => [v.id, v.calls]));
const plan = { a1: "more", a2: "override", a3: "accept", a4: "accept" };
for (const a of ["a3", "a1", "a4", "a2"]) {
  await p.click(`input[data-a="${a}"][value="${plan[a]}"]`); await W(1200);
  if (plan[a] === "override") {
    await p.selectOption(`select[data-act="overrideTo"][data-a="${a}"]`, "mixed").catch(() => {}); await W(800);
    await p.click(`[data-reason="${a}"]`);
    await p.keyboard.type("Priya ranked finding clients first and cash flow second, so for studios late payment is not clearly top-3.", { delay: 28 });
    await W(1200);
  }
}
await W(1200);
// Scene: log
mark("log");
await p.click('[data-act="finish"]');
await p.waitForSelector(".qs", { timeout: 90000 }); await W(2500);
await scroll(".qs", "center"); await W(4500);
await scroll("#log", "start"); await W(2500);
await p.evaluate(() => { const l = document.getElementById("log"); l.scrollTo({ top: 400, behavior: "smooth" }); }); await W(3000);
mark("end");
await cdp.send("Page.stopScreencast");
state.after = await p.evaluate(() => 0);
state.questions = await p.evaluate(() => [...document.querySelectorAll(".qs .q")].map((q) => q.textContent));
state.stats = await p.evaluate(() => [...document.querySelectorAll(".stat")].map((s) => s.innerText.replace(/\n/g, " ")));
state.log = await p.evaluate(() => document.getElementById("log").textContent);
marks.t0 = t0 / 1000;
writeFileSync("video/raw/frames.json", JSON.stringify(frames));
writeFileSync("video/marks.json", JSON.stringify(marks, null, 1));
writeFileSync("video/state.json", JSON.stringify(state, null, 1));
await b.close();

import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { once } from "node:events";
import { test } from "node:test";
import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { AIMessage } from "@langchain/core/messages";
import { z } from "zod";
import { createApp } from "../src/app.js";
import { universityTool } from "../src/04-university-helpdesk.js";
import { calculate } from "../src/05-expense-assistant.js";
import { shoppingTools } from "../src/06-shopping-advisor.js";
import { loggedTool } from "../src/shared.js";
import { suites } from "./fixtures.js";

let scenario;
let nativeCalls = 0;
let modelCalls = 0;

class ScriptedModel extends BaseChatModel {
  _llmType() { return "scripted-test-model"; }
  bindTools(tools) {
    this.registeredTools = tools.map(({ name }) => name);
    return this;
  }

  async _generate(messages) {
    modelCalls += 1;
    const requested = scenario.calls;
    const results = messages.filter((message) => message.type === "tool");
    let output;
    if (results.length < requested.length) {
      const { name, args } = requested[results.length];
      assert.ok(this.registeredTools.includes(name));
      output = new AIMessage({ content: "", tool_calls: [{ id: `fixture-${results.length}`, name, args }] });
    } else {
      for (const [index, result] of results.entries()) {
        assert.equal(result.name, requested[index].name);
        for (const expected of requested[index].contains) assert.ok(result.content.includes(expected), result.content);
      }
      output = new AIMessage(scenario.answer);
    }
    return { generations: [{ text: output.text, message: output }] };
  }
}

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

test("Week 1 HTTP requests", async (t) => {
  const server = createApp({
    gemini: () => ({ models: { generateContent: async () => {
      nativeCalls += 1;
      return { text: scenario.answer };
    } } }),
    modelName: "scripted-gemini",
    llm: () => new ScriptedModel({}),
    search: () => loggedTool("tavily_search", "Simulated search", z.object({ query: z.string() }), ({ query }) => {
      if (query === "fail") throw new Error("Simulated outage");
      return { results: [{ url: "https://example.org/simulated-market-result", content: "Simulated listing." }] };
    }),
  }).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  let index = 0;
  for (const [path, scenarios] of Object.entries(suites)) {
    index += 1;
    const cards = [];
    await t.test(path, async (group) => {
      for (const fixture of scenarios) {
        await group.test(fixture.label, async () => {
          scenario = fixture;
          const initialCalls = nativeCalls + modelCalls;
          const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(fixture.input),
          });
          const body = await res.json();
          assert.equal(res.status, fixture.status, JSON.stringify(body));
          if (fixture.status === 200) {
            const sources = fixture.calls.some(({ name }) => name === "tavily_search")
              ? "\n\nRetrieved sources:\nhttps://example.org/simulated-market-result" : "";
            assert.deepEqual(body, { response: fixture.answer + sources });
          }
          if (fixture.status === 400) assert.equal(nativeCalls + modelCalls, initialCalls);
          cards.push(`<article><h2>${escapeHtml(fixture.label)} <span>HTTP ${res.status}</span></h2>
            <p>Request</p><pre>${escapeHtml(JSON.stringify(fixture.input, null, 2))}</pre>
            <p>Response</p><pre>${escapeHtml(JSON.stringify(body, null, 2))}</pre>
            ${fixture.calls.length ? `<p>Tools exercised</p><pre>${fixture.calls.map(({ name }) => name).join(", ")}</pre>` : ""}</article>`);
        });
      }
    });
    if (process.env.WEEK1_EVIDENCE_DIR) {
      const dir = process.env.WEEK1_EVIDENCE_DIR;
      await mkdir(dir, { recursive: true });
      await writeFile(`${dir}/0${index}.html`, `<!doctype html><meta charset="utf-8">
        <title>Week 1 API evidence</title><style>
        body{font:18px system-ui;margin:32px;background:#eef2f6;color:#18283a}
        h1{margin:0}section{display:grid;grid-template-columns:1fr 1fr;gap:14px}
        article{background:white;padding:12px 16px;border-radius:10px;break-inside:avoid}
        h2{font-size:18px;margin:0}span{float:right;color:#075c53}
        pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:2px 0 8px;font:13px Consolas}
        p{font-size:14px;margin:5px 0;font-weight:600}
        </style><h1>POST ${path}</h1>
        <p>Local HTTP integration tests · Scripted Gemini and Tavily fixtures · Actual custom-tool execution</p>
        <section>${cards.join("")}</section>`);
    }
  }
});

test("Custom tool validation and deterministic edge cases", async () => {
  await assert.rejects(universityTool.invoke({ topic: 1 }));
  assert.match(JSON.stringify(await universityTool.invoke({ topic: "  LIBRARY  " })), /10 PM/);
  assert.deepEqual(calculate([], 20000), { currency: "INR", categories: {}, total: 0, budget: 20000, remaining: 20000 });
  assert.equal(calculate([{ category: "food", amount: 11 }], 10).remaining, -1);
  await assert.rejects(shoppingTools[1].invoke({ category: "laptop", maxPrice: -1 }));
  assert.match(JSON.stringify(await shoppingTools[1].invoke({ category: "accessories", minRamGB: 8 })), /"products":\[\]/);
});

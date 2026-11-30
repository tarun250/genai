import express from "express";
import * as support from "./01-customer-support.js";
import * as interview from "./02-interview-evaluator.js";
import * as career from "./03-career-research.js";
import * as helpdesk from "./04-university-helpdesk.js";
import * as expenses from "./05-expense-assistant.js";
import * as shopping from "./06-shopping-advisor.js";

export function createApp({ gemini, modelName, llm, search }) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json());
  const routes = [
    [support, () => support.createHandler(gemini(), modelName)],
    [interview, () => interview.createHandler(llm())],
    [career, () => career.createHandler(llm(), search())],
    [helpdesk, () => helpdesk.createHandler(llm())],
    [expenses, () => expenses.createHandler(llm())],
    [shopping, () => shopping.createHandler(llm(), search())],
  ];
  for (const [route, makeHandler] of routes) {
    let handler;
    app.post(route.path, async (req, res) => {
      const input = route.schema.safeParse(req.body);
      if (!input.success) {
        const fields = input.error.issues.map(({ path, message }) => ({ field: path.join("."), message }));
        return res.status(400).json({ error: "Invalid request", fields });
      }
      try {
        handler ??= makeHandler();
        return res.json({ response: await handler(input.data) });
      } catch (error) {
        console.error(JSON.stringify({ route: route.path, event: "upstream_failure", type: error?.name }));
        const message = error?.message === "No external search evidence retrieved"
          ? "External search did not return usable evidence." : "Unable to generate a response.";
        return res.status(502).json({ error: message });
      }
    });
  }
  app.use((error, _req, res, next) => {
    if (error.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON" });
    return next(error);
  });
  return app;
}

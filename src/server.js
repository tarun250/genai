import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import { ChatGoogle } from "@langchain/google";
import { TavilySearch } from "@langchain/tavily";
import { z } from "zod";
import { createApp } from "./app.js";
import { loggedTool } from "./shared.js";

const { GEMINI_API_KEY, GEMINI_MODEL, GOOGLE_API_KEY, TAVILY_API_KEY, PORT = 3000 } = process.env;
const apiKey = GEMINI_API_KEY || GOOGLE_API_KEY;
let geminiClient;
let chatModel;
let searchTool;

function googleConfig() {
  if (!apiKey || !GEMINI_MODEL) throw new Error("Gemini is not configured");
  return { apiKey, model: GEMINI_MODEL };
}

const app = createApp({
  modelName: GEMINI_MODEL,
  gemini: () => geminiClient ??= new GoogleGenAI({ apiKey: googleConfig().apiKey }),
  llm: () => chatModel ??= new ChatGoogle({ ...googleConfig(), temperature: 0.2 }),
  search: () => searchTool ??= loggedTool(
    "tavily_search",
    "Search the public web for current market evidence. Use a focused query including the location or product model when available.",
    z.object({ query: z.string().trim().min(1) }),
    ({ query }) => {
      if (!TAVILY_API_KEY) throw new Error("Tavily is not configured");
      tavily ??= new TavilySearch({ tavilyApiKey: TAVILY_API_KEY, maxResults: 4, searchDepth: "advanced" });
      return tavily.invoke({ query });
    },
  ),
});
let tavily;

app.listen(Number(PORT), () => console.info(`Week 1 API listening on port ${PORT}`));

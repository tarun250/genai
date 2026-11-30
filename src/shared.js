import { createAgent, tool } from "langchain";
import { z } from "zod";

export const requiredText = z.string().trim().min(1);
export const promptRequest = z.object({ prompt: requiredText });

export function finalText(message) {
  const text = typeof message?.text === "string" ? message.text : message?.content;
  if (typeof text !== "string" || !text.trim()) throw new Error("Empty AI response");
  return text.trim();
}

export function loggedTool(name, description, schema, run) {
  return tool(async (input) => {
    console.info(JSON.stringify({ tool: name }));
    if (name !== "tavily_search") return run(input);
    try {
      return await run(input);
    } catch {
      return { error: "External search failed. No market evidence was retrieved." };
    }
  }, { name, description, schema });
}

function sourceUrls(message) {
  try {
    const evidence = JSON.parse(message.content);
    return (evidence.results ?? []).map(({ url }) => url).filter((url) => {
      if (typeof url !== "string") return false;
      const parsed = URL.parse(url);
      return parsed && ["https:", "http:"].includes(parsed.protocol);
    });
  } catch {
    return [];
  }
}

export function agentReply(model, tools, systemPrompt, { requireSearch = false, requireInternal = false } = {}) {
  const agent = createAgent({ model, tools, systemPrompt });
  return async (input) => {
    const result = await agent.invoke({
      messages: [{ role: "user", content: JSON.stringify(input) }],
    }, { recursionLimit: 24 });
    const answer = finalText(result.messages.at(-1));
    const calls = result.messages.filter((message) => message.type === "tool");
    if (requireInternal && !calls.some((message) => message.status !== "error"
      && tools.some(({ name }) => name === message.name))) {
      throw new Error("Required lookup did not execute");
    }
    const searches = calls.filter(({ name }) => name === "tavily_search");
    const urls = [...new Set(searches.flatMap(sourceUrls))];
    if ((requireSearch || searches.length) && !urls.length) {
      throw new Error("No external search evidence retrieved");
    }
    if (!tools.some(({ name }) => name === "tavily_search")) return answer;

    // Publish only exact URLs observed in successful search results.
    const prose = answer.replace(/\[([^\]]+)\]\(https?:\/\/[^\s)]+\)/gi, "$1")
      .replace(/https?:\/\/[^\s<>)\]]+/gi, "").trim();
    return urls.length ? `${finalText({ content: prose })}\n\nRetrieved sources:\n${urls.join("\n")}`
      : finalText({ content: prose });
  };
}

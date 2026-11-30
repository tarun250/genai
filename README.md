# AI Engineering Week 1

Six JavaScript and Express APIs for the [Week 1 assignments](https://github.com/mrinal1224/L-D_AI-Batch-2028-B/tree/master/assignments/week-1). Each assignment has its own source module. One server shares request validation, provider clients and response handling.

## Setup

Use Node.js 22 or later. From this directory in PowerShell, run:

```powershell
npm.cmd ci
Copy-Item .env.example .env
```

Set `GEMINI_API_KEY` and `GEMINI_MODEL` in `.env`. Use a Gemini model available to your key that supports function calling. Set `TAVILY_API_KEY` for career research and shopping requests that need web search. The other routes use Gemini alone. Set `PORT` if you want to change the default port of 3000.

```powershell
npm.cmd start
```

On macOS or Linux, use `npm` and `cp` in place of `npm.cmd` and `Copy-Item`.

## API

Send a POST request with `Content-Type: application/json`. A successful request returns HTTP 200 with a single `response` string. Invalid requests return HTTP 400. Upstream failures and empty answers return HTTP 502.

| Assignment | Endpoint | JSON body example |
| --- | --- | --- |
| 01 Customer Support | `/support/reply` | `{"customerName":"Sample Customer","complaint":"The item arrived damaged.","tone":"professional"}` |
| 02 Interview Feedback | `/interview/evaluate` | `{"topic":"JavaScript","difficulty":"beginner","question":"What is a closure?","candidateAnswer":"A function retaining its lexical scope."}` |
| 03 Career Research | `/career/analyze` | `{"targetRole":"Backend Developer","currentSkills":["Node.js"],"experienceLevel":"Fresher","location":"India"}` |
| 04 University Helpdesk | `/helpdesk/chat` | `{"prompt":"When are exams and fees due?"}` |
| 05 Expense Assistant | `/expenses/chat` | `{"prompt":"Can I spend another INR 8,000?"}` |
| 06 Shopping Advisor | `/shopping/chat` | `{"prompt":"Find an in-stock 16GB laptop within INR 60,000."}` |

Support tones are `professional`, `friendly` and `apologetic`. Interviews optionally accept `referenceAnswer`. Career accepts an empty `currentSkills` array and optional `weeksAvailable` from 1 to 12, defaulting to 4. Shopping includes an agent tool for checking the total and stock for a bundle. The university policies, expenses and store catalogue are fictional starter data.

```powershell
Invoke-RestMethod http://localhost:3000/helpdesk/chat -Method Post `
  -ContentType 'application/json' -Body '{"prompt":"When are exams and fees due?"}'
```

## Verification

Run `npm.cmd test` for 41 HTTP requests, with at least six per assignment, plus direct validation and calculation checks. The suite scripts Gemini and Tavily outputs while exercising Express, LangChain's agent loop, input schemas and the real custom tools. API keys are unnecessary for these tests. For a live provider check, configure both keys, start the server and send the same requests listed in [the fixtures](test/fixtures.js).

- Screenshots of local HTTP responses for [customer support](evidence/01.png), [interviews](evidence/02.png), [career research](evidence/03.png), [university helpdesk](evidence/04.png), [expenses](evidence/05.png) and [shopping](evidence/06.png).
- The [test log](evidence/test-run.log) contains tool execution records. The market links and model prose in the screenshots are fixtures.

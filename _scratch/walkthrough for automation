# Worker Agents Plugin — Walkthrough

The `worker-agents` plugin has been fully built, installed, and validated. Here is a summary of everything that was created.

---

## What Was Built

### Plugin Files

| File | Purpose |
|------|---------|
| [plugin.json](file:///d:/OpenRouter_ModelsExploration/.agents/plugins/worker-agents/plugin.json) | Declares the plugin to Antigravity |
| [mcp_config.json](file:///d:/OpenRouter_ModelsExploration/.agents/plugins/worker-agents/mcp_config.json) | Launches `server.py` as a local stdio MCP server |
| [requirements.txt](file:///d:/OpenRouter_ModelsExploration/.agents/plugins/worker-agents/requirements.txt) | Python deps: `mcp`, `openai`, `requests` |
| [server.py](file:///d:/OpenRouter_ModelsExploration/.agents/plugins/worker-agents/server.py) | Full MCP server exposing `list_worker_models` and `ask_worker` |
| [skills/delegate-work/SKILL.md](file:///d:/OpenRouter_ModelsExploration/.agents/plugins/worker-agents/skills/delegate-work/SKILL.md) | Teaches the main agent the 7-step orchestration workflow |

### Tools Exposed to the Main Agent

| Tool | What it does |
|------|-------------|
| `list_worker_models()` | Returns 22 currently available free-tier models from OpenRouter |
| `ask_worker(task, context_files, model)` | Reads specified files from disk, packs them as context, calls the free worker model, and returns the raw code |

---

## Validation Results ✅

Both tools were validated against the live OpenRouter API:

```
TEST 1: list_worker_models
  PASS: 22 free models found
    - inclusionai/ling-3.0-flash-vl:free
    - nex-agi/nex-n2.5-mini:free
    - nex-agi/nex-n2.5-pro:free
    ...

TEST 2: ask_worker
  Using model: inclusionai/ling-3.0-flash-vl:free
  PASS: Worker responded successfully.
  def greet(name: str) -> str:
      return f'Hello, {name}!'
```

---

## How to Activate

> [!IMPORTANT]
> **Restart the Antigravity IDE** to trigger plugin discovery. Antigravity will automatically find the `.agents/plugins/worker-agents/` directory, launch `server.py` via stdio, and register both tools.

After restarting, you can verify it's active by going to **... > MCP Servers** in the Antigravity UI and confirming `worker-agents` is listed.

---

## How to Use

To trigger the orchestration workflow, simply ask the main agent to write significant new code. The `delegate-work` skill will be automatically activated, which instructs the agent to:

1. Call `list_worker_models()` to pick the best free coding model.
2. Call `ask_worker()` with a detailed task and relevant file context.
3. Review the worker's output critically.
4. Iterate with revised instructions if needed (up to 3 rounds).
5. Apply the final approved code to the filesystem.

**Example prompt to trigger the workflow:**
> *"Use the delegate-work skill to add a retry decorator with exponential backoff to `app.py`."*

# Using Flow from AI agents (MCP)

Flow ships an [MCP](https://modelcontextprotocol.io) server so coding agents (Claude Code,
Claude Desktop, Cursor and others) can take part in the delivery loop: pick up or create a
task, move it through the workflow, link the pull request, and read and answer review
comments.

## How it works

- An admin creates an **agent** under *Workspace settings → Agents*. An agent is a separate
  Flow account with the **Member** role, so it gets the permissions a member has. Tasks it
  creates and comments it writes carry its name. (Stage moves are logged without an actor
  today, the same as moves made in the web app.)
- Each agent gets an API key (`flow_ak_…`). Only a SHA-256 hash is stored; the key is shown
  once. Admins can issue additional keys and revoke any of them; a revoked key stops working
  immediately.
- Keys fail closed: they are accepted only on the routes the MCP tools need (tasks,
  comments, stages, pull requests, projects, search and `/auth/me`) and only inside the
  workspace that issued them. Everything else, including system-admin routes and creating
  workspaces, answers 403. Agents cannot be added or invited to other workspaces.
- The MCP server (`mcp/`) runs locally over stdio and calls Flow's REST API with that key, so
  every tool goes through the same validation and permission checks as the web app.

## Setup

```bash
npm install
npm run build -w mcp
```

Create an agent in the app and copy its key, then add the server to your MCP client.

**Claude Code**: add it to your user config so the key never lands in a repository:

```bash
claude mcp add flow --scope user \
  -e FLOW_API_URL=http://localhost:4000/api/v1 \
  -e FLOW_API_KEY=flow_ak_... \
  -- node /path/to/flow/mcp/dist/index.js
```

The equivalent JSON block (Claude Desktop's `claude_desktop_config.json`, or a project
`.mcp.json` if you keep the key out of git):

```json
{
  "mcpServers": {
    "flow": {
      "command": "node",
      "args": ["/path/to/flow/mcp/dist/index.js"],
      "env": {
        "FLOW_API_URL": "http://localhost:4000/api/v1",
        "FLOW_API_KEY": "flow_ak_..."
      }
    }
  }
}
```

## Tools

| Tool | What it does |
|---|---|
| `whoami` | The agent account and workspace the key belongs to |
| `list_projects` | Projects and their keys (`WEB`, `API`, …) |
| `list_my_tasks` | Tasks assigned to the agent (open ones by default) |
| `search_tasks` | Search titles, descriptions and task keys |
| `get_task` | Description, current stage, every stage, comments and linked PRs |
| `create_task` | New task in a project, assigned to the agent unless told otherwise |
| `update_task` | Title, description, priority or overall status |
| `move_task` | Next stage, or a named stage (e.g. `PR Review`), and start it |
| `list_comments` / `add_comment` | Read review feedback and reply in plain text |
| `link_pull_request` | Attach a GitHub PR URL to the task |

Tasks are referenced by key (`WEB-12`) or UUID. The `work_on_task` prompt gives an agent the
whole loop in one step.

## Example loop

1. `create_task(projectKey: "API", title: "Rate-limit login")`, or pick one from `list_my_tasks`.
2. `move_task("API-14", stage: "Development")`.
3. Implement and open a PR, then `link_pull_request("API-14", url)` and
   `add_comment("API-14", "What changed and how it was tested")`.
4. `move_task("API-14", stage: "PR Review")`.
5. When reviewers comment: `list_comments("API-14")`, address each point, reply with
   `add_comment`, and move the task on.

## Limits

- Stdio only; there is no hosted HTTP transport yet.
- Keys have the agent's member permissions; there are no finer-grained scopes.
- Agents pull comments on demand; Flow does not push notifications to them.

import type { AgentPermissionRequest } from "@getpaseo/protocol/agent-types";

/**
 * THOR(ux-v2/R1-10): the approval card's first line names the tool in the UI's language.
 *
 * Providers name tools in their own vocabulary (`Bash`, `shell`, `CodexBash`, `WebFetch`), and the
 * card printed that — plus the provider's whole title, command included — as a bold two-line
 * heading that repeated the argument preview underneath it. The mapping lives here rather than in
 * `permission-request-card.tsx` because the upstream file must not import the lower screen's tree:
 * the takeover card resolves the name and hands it down as a prop.
 *
 * The keys are the tool names with everything but letters and digits dropped and lowercased
 * (`str_replace_editor` → `strreplaceeditor`), so a provider's underscore/hyphen spelling does not
 * need its own entry.
 */
const TOOL_NAME_KEYS: Record<string, string> = {
  bash: "console.approval.tool.runCommand",
  cmd: "console.approval.tool.runCommand",
  codexbash: "console.approval.tool.runCommand",
  executeshell: "console.approval.tool.runCommand",
  gitbash: "console.approval.tool.runCommand",
  gitshell: "console.approval.tool.runCommand",
  powershell: "console.approval.tool.runCommand",
  sh: "console.approval.tool.runCommand",
  shell: "console.approval.tool.runCommand",
  terminal: "console.approval.tool.runCommand",
  zsh: "console.approval.tool.runCommand",

  applydiff: "console.approval.tool.editFile",
  applypatch: "console.approval.tool.editFile",
  codexfilechange: "console.approval.tool.editFile",
  edit: "console.approval.tool.editFile",
  editfile: "console.approval.tool.editFile",
  multiedit: "console.approval.tool.editFile",
  notebookedit: "console.approval.tool.editFile",
  patch: "console.approval.tool.editFile",
  strreplace: "console.approval.tool.editFile",
  strreplaceeditor: "console.approval.tool.editFile",

  createfile: "console.approval.tool.writeFile",
  newfile: "console.approval.tool.writeFile",
  write: "console.approval.tool.writeFile",
  writefile: "console.approval.tool.writeFile",

  notebookread: "console.approval.tool.readFile",
  read: "console.approval.tool.readFile",
  readfile: "console.approval.tool.readFile",

  fetch: "console.approval.tool.networkRequest",
  httprequest: "console.approval.tool.networkRequest",
  webfetch: "console.approval.tool.networkRequest",
  websearch: "console.approval.tool.networkRequest",
};

/**
 * Resolves the name the lower screen prints above a tool request, or `null` when the card's own
 * title is already right for it.
 *
 * A plan request keeps the card's title: its `name` is a protocol id (`ExitPlanMode`) and the
 * provider sends no title, so the upstream "plan" wording is the only sensible first line.
 */
export function resolveApprovalToolTitle(
  request: AgentPermissionRequest,
  t: (key: string) => string,
): string | null {
  if (request.kind === "plan") return null;
  const key = TOOL_NAME_KEYS[normalizeToolName(request.name)];
  if (key) return t(key);
  return unknownToolTitle(request);
}

function normalizeToolName(name: string): string {
  return name.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
}

/**
 * A tool the table does not know keeps the provider's own noun: the part of its title before the
 * colon, without the arguments the title appends to it ("Run command: ls -la" → "Run command").
 */
function unknownToolTitle(request: AgentPermissionRequest): string | null {
  const headline = request.title?.split(":")[0].trim();
  if (headline) return headline;
  return request.name.trim() || null;
}

/**
 * Simple keyword-based retrieval over travel knowledge markdown files.
 * The agent can call this when it decides the user needs tips, visa info, or destination notes.
 */

import { readFile, readdir } from "fs/promises";
import path from "path";

const KNOWLEDGE_DIR = path.join(process.cwd(), "data", "travel_knowledge");
const MAX_SNIPPETS = 5;
const SNIPPET_MAX_LENGTH = 400;

export interface KnowledgeSnippet {
  source: string;
  text: string;
}

/**
 * Search travel knowledge by keyword. Returns matching snippets from markdown files.
 */
export async function searchTravelKnowledge(query: string): Promise<KnowledgeSnippet[]> {
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 1);
  if (terms.length === 0) {
    return [];
  }

  let files: string[];
  try {
    files = await readdir(KNOWLEDGE_DIR);
  } catch {
    return [];
  }

  const mdFiles = files.filter((f) => f.endsWith(".md"));
  const results: KnowledgeSnippet[] = [];

  for (const file of mdFiles) {
    const filePath = path.join(KNOWLEDGE_DIR, file);
    let content: string;
    try {
      content = await readFile(filePath, "utf-8");
    } catch {
      continue;
    }

    const source = file.replace(/\.md$/, "").replace(/-/g, " ");
    const blocks = content.split(/\n(?=#|\n\n)/).filter((b) => b.trim().length > 0);

    for (const block of blocks) {
      const lower = block.toLowerCase();
      const matchCount = terms.filter((t) => lower.includes(t)).length;
      if (matchCount === 0) continue;

      const snippet = block.trim().slice(0, SNIPPET_MAX_LENGTH);
      if (snippet.length < 15) continue;

      results.push({
        source,
        text: snippet + (block.trim().length > SNIPPET_MAX_LENGTH ? "…" : "")
      });
      if (results.length >= MAX_SNIPPETS) break;
    }
    if (results.length >= MAX_SNIPPETS) break;
  }

  return results.slice(0, MAX_SNIPPETS);
}

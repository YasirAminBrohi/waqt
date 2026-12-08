"use client";

import * as React from "react";

interface MarkdownMessageProps {
  content: string;
}

function isSafeHref(href: string): boolean {
  const trimmed = href.trim();
  return (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("#")
  );
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const tokens = text.split(
    /(\[[^\]]+\]\([^)]+\)|`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*]+\*)/g
  );

  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (!token) return null;

    if (token.startsWith("`") && token.endsWith("`") && token.length >= 2) {
      return (
        <code
          key={key}
          className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--accent)] border border-[var(--border-subtle)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }

    if (
      ((token.startsWith("**") && token.endsWith("**")) ||
        (token.startsWith("__") && token.endsWith("__"))) &&
      token.length >= 4
    ) {
      return (
        <strong key={key} className="font-semibold text-[var(--text-primary)]">
          {token.slice(2, -2)}
        </strong>
      );
    }

    if (token.startsWith("~~") && token.endsWith("~~") && token.length >= 4) {
      return (
        <del key={key} className="opacity-70">
          {token.slice(2, -2)}
        </del>
      );
    }

    if (token.startsWith("*") && token.endsWith("*") && token.length >= 2) {
      return (
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }

    const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const [, label, href] = linkMatch;
      if (isSafeHref(href)) {
        const external = href.startsWith("http");
        return (
          <a
            key={key}
            href={href}
            target={external ? "_blank" : undefined}
            rel={external ? "noopener noreferrer" : undefined}
            className="text-[var(--accent)] underline underline-offset-2 hover:opacity-80"
          >
            {label}
          </a>
        );
      }
      return label;
    }

    return <React.Fragment key={key}>{token}</React.Fragment>;
  });
}

function splitTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

export function MarkdownMessage({ content }: MarkdownMessageProps) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(
        <div
          key={`code-${blocks.length}`}
          className="my-2 overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
        >
          {lang && (
            <div className="border-b border-[var(--border-subtle)] px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              {lang}
            </div>
          )}
          <pre className="p-3 text-[11px] font-mono leading-relaxed text-[var(--text-primary)]">
            <code>{codeLines.join("\n")}</code>
          </pre>
        </div>
      );
      continue;
    }

    // Horizontal rule
    if (/^(---|\*\*\*|___)$/.test(line)) {
      blocks.push(
        <hr
          key={`hr-${blocks.length}`}
          className="my-2.5 border-[var(--border-subtle)]"
        />
      );
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const sizeClass =
        level === 1
          ? "text-sm font-bold mt-2 mb-1"
          : level === 2
            ? "text-[13px] font-semibold mt-2 mb-1"
            : "text-xs font-semibold mt-1.5 mb-0.5";
      blocks.push(
        <div
          key={`h-${blocks.length}`}
          className={`${sizeClass} text-[var(--text-primary)] tracking-tight`}
        >
          {renderInline(text, `h-${blocks.length}`)}
        </div>
      );
      i += 1;
      continue;
    }

    // Blockquote
    if (line.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`quote-${blocks.length}`}
          className="my-1.5 border-l-2 border-[var(--accent)] pl-3 text-[var(--text-secondary)] italic space-y-1"
        >
          {quoteLines.map((ql, qIdx) => (
            <p key={qIdx}>{renderInline(ql, `q-${blocks.length}-${qIdx}`)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Markdown table
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      /^\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1].trim())
    ) {
      const headers = splitTableCells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        rows.push(splitTableCells(lines[i]));
        i += 1;
      }
      blocks.push(
        <div
          key={`tbl-${blocks.length}`}
          className="my-2 overflow-x-auto rounded-lg border border-[var(--border-subtle)]"
        >
          <table className="w-full text-left text-[11px] border-collapse">
            <thead className="bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
              <tr>
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="border-b border-[var(--border-subtle)] px-2.5 py-1.5 font-semibold"
                  >
                    {renderInline(h, `th-${blocks.length}-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className="border-b border-[var(--border-subtle)] last:border-b-0"
                >
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-2.5 py-1.5">
                      {renderInline(row[cIdx] ?? "", `td-${blocks.length}-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Unordered list (including task checkboxes)
    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ul
          key={`ul-${blocks.length}`}
          className="my-1 space-y-1 pl-4 list-disc marker:text-[var(--accent)]"
        >
          {items.map((item, idx) => {
            const taskMatch = item.match(/^\[( |x|X)\]\s+(.*)$/);
            if (taskMatch) {
              const checked = taskMatch[1].toLowerCase() === "x";
              return (
                <li key={idx} className="list-none -ml-4 flex items-start gap-1.5">
                  <span
                    className={`mt-0.5 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border text-[9px] ${
                      checked
                        ? "border-emerald-500 bg-emerald-500/20 text-emerald-600 dark:text-emerald-300"
                        : "border-[var(--border-strong)]"
                    }`}
                  >
                    {checked ? "✓" : ""}
                  </span>
                  <span>{renderInline(taskMatch[2], `ul-cb-${blocks.length}-${idx}`)}</span>
                </li>
              );
            }
            return (
              <li key={idx}>{renderInline(item, `ul-${blocks.length}-${idx}`)}</li>
            );
          })}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ol
          key={`ol-${blocks.length}`}
          className="my-1 space-y-1 pl-4 list-decimal marker:text-[var(--accent)] marker:font-medium"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ol-${blocks.length}-${idx}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Regular paragraph (consume consecutive non-special lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith("```") ||
        /^(#{1,4})\s+/.test(next) ||
        next.startsWith(">") ||
        /^[-*•]\s+/.test(next) ||
        /^\d+\.\s+/.test(next) ||
        /^(---|\*\*\*|___)$/.test(next)
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    blocks.push(
      <p key={`p-${blocks.length}`} className="my-1 leading-relaxed">
        {renderInline(paraLines.join(" "), `p-${blocks.length}`)}
      </p>
    );
  }

  return <div className="space-y-1 break-words">{blocks}</div>;
}

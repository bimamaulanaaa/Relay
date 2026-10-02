'use client';

import { Fragment, useMemo, type Key, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

// Chat text → React nodes. Bodies come from customers and from model output,
// so nothing here builds HTML strings: every character reaches the DOM as a
// text node and the only attribute derived from input is a vetted http(s) href.

export type MessageSyntax = 'whatsapp' | 'markdown';

type Fmt = 'b' | 'i' | 'bi' | 's';

type Inline =
    | { t: 'text'; s: string }
    | { t: 'code'; s: string }
    | { t: 'fmt'; f: Fmt; children: Inline[] }
    | { t: 'link'; href: string; children: Inline[] };

interface Delim { t: 'delim'; s: string; f: Fmt; open: boolean; close: boolean; pair: number }
type Tok = Inline | Delim;

interface ListItem { lines: string[]; children: ListNode[]; gap: boolean }
interface ListNode { ordered: boolean; start: number; items: ListItem[] }

type Block =
    | { t: 'line'; s: string }
    | { t: 'heading'; s: string }
    | { t: 'code'; s: string }
    | { t: 'hr' }
    | { t: 'list'; list: ListNode };

// WhatsApp itself only knows the single markers. ** and *** are accepted too
// because older AI replies were stored as Markdown.
const MARKS: Record<MessageSyntax, Record<string, Fmt>> = {
    whatsapp: { '*': 'b', '**': 'b', '***': 'bi', '_': 'i', '~': 's' },
    markdown: { '*': 'i', '_': 'i', '**': 'b', '__': 'b', '***': 'bi', '___': 'bi', '~~': 's' },
};

// Built with RegExp() because the project's TS target predates the u/y flags
// in literals; every browser we ship to supports them at runtime.
const WORD = new RegExp('[\\p{L}\\p{N}]', 'u');
const SPACE = /\s/;
const isWord = (c: string | undefined) => c !== undefined && WORD.test(c);
const isBlank = (c: string | undefined) => c === undefined || SPACE.test(c);

const URL_AT = new RegExp('https?://[^\\s<>"]+', 'iy');
// GFM's rule: sentence punctuation and emphasis markers hugging the end of a
// URL belong to the sentence, not the link.
const URL_TRAILING = '.,:;!?*_~\'"`';
const ESCAPABLE = /[!-/:-@[-`{-~]/;
const MAX_LINK_DEST = 2048;

function safeHref(raw: string): string | null {
    if (!/^https?:\/\//i.test(raw)) return null;
    try {
        const url = new URL(raw);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
        return WORD.test(url.hostname) ? url.href : null;
    } catch {
        return null;
    }
}

function trimUrl(url: string): string {
    let opens = 0;
    let closes = 0;
    for (const ch of url) {
        if (ch === '(') opens++;
        else if (ch === ')') closes++;
    }
    let end = url.length;
    while (end > 0) {
        const ch = url[end - 1];
        if (URL_TRAILING.includes(ch)) end--;
        else if (ch === ')' && closes > opens) { closes--; end--; }
        else break;
    }
    return url.slice(0, end);
}

function findBacktickRun(line: string, from: number, len: number): number {
    let k = line.indexOf('`', from);
    while (k >= 0) {
        let e = k;
        while (line[e] === '`') e++;
        if (e - k === len) return k;
        k = line.indexOf('`', e);
    }
    return -1;
}

function trimCodeSpan(s: string): string {
    return s.length > 2 && s[0] === ' ' && s[s.length - 1] === ' ' && s.trim() ? s.slice(1, -1) : s;
}

// ───── Inline ─────

function parseInline(line: string, syntax: MessageSyntax, links = true): Inline[] {
    const marks = MARKS[syntax];
    const md = syntax === 'markdown';
    const n = line.length;
    const toks: Tok[] = [];
    let plain = 0; // start of the pending run of literal text
    const flush = (to: number) => {
        if (to > plain) toks.push({ t: 'text', s: line.slice(plain, to) });
    };

    // Once a backtick-run length has no closer ahead it never will, so a line
    // full of stray backticks doesn't rescan to the end for each one.
    const noCloser = new Set<number>();
    // Next ']' / '[' after the cursor, recomputed only once the cursor passes them.
    let closeAt = -2;
    let openAt = -2;

    let i = 0;
    while (i < n) {
        const c = line[i];

        if (c === '`') {
            let j = i;
            while (line[j] === '`') j++;
            const len = j - i;
            const end = noCloser.has(len) ? -1 : findBacktickRun(line, j, len);
            if (end < 0) {
                noCloser.add(len);
            } else {
                flush(i);
                toks.push({ t: 'code', s: trimCodeSpan(line.slice(j, end)) });
                plain = j = end + len;
            }
            i = j;
            continue;
        }

        if (c === '*' || c === '_' || c === '~') {
            let j = i;
            while (line[j] === c) j++;
            const f = j - i <= 3 ? marks[line.slice(i, j)] : undefined;
            if (f) {
                // Word-boundary rule keeps 2*3*4, snake_case and a_b_c literal.
                const prev = line[i - 1];
                const next = line[j];
                const open = !isWord(prev) && !isBlank(next);
                const close = !isBlank(prev) && !isWord(next);
                if (open || close) {
                    flush(i);
                    toks.push({ t: 'delim', s: line.slice(i, j), f, open, close, pair: -1 });
                    plain = j;
                }
            }
            i = j;
            continue;
        }

        if (md && c === '\\' && i + 1 < n && ESCAPABLE.test(line[i + 1])) {
            flush(i);
            plain = i + 1;
            i += 2;
            continue;
        }

        if (links && (c === 'h' || c === 'H') && !isWord(line[i - 1])) {
            URL_AT.lastIndex = i;
            const m = URL_AT.exec(line);
            const url = m ? trimUrl(m[0]) : '';
            const href = url && safeHref(url);
            if (href) {
                flush(i);
                toks.push({ t: 'link', href, children: [{ t: 'text', s: url }] });
                i = plain = i + url.length;
                continue;
            }
        }

        if (links && md && c === '[') {
            if (closeAt !== -1 && closeAt <= i) closeAt = line.indexOf(']', i + 1);
            if (openAt !== -1 && openAt <= i) openAt = line.indexOf('[', i + 1);
            const link = closeAt > i && (openAt === -1 || openAt > closeAt) ? linkAt(line, closeAt) : null;
            if (link) {
                flush(i);
                const label = parseInline(line.slice(i + 1, closeAt), syntax, false);
                if (link.href) {
                    toks.push({ t: 'link', href: link.href, children: label.length ? label : [{ t: 'text', s: link.dest }] });
                } else {
                    // Non-http(s) destinations (javascript:, data:, relative…)
                    // keep their label as plain text and lose the link.
                    toks.push(...label);
                }
                i = plain = link.end;
                continue;
            }
        }

        i++;
    }
    flush(n);
    matchDelims(toks);
    return buildInline(toks);
}

// Parses the `(dest "title")` part after a "[label]" whose ']' is at `close`.
function linkAt(line: string, close: number): { dest: string; href: string | null; end: number } | null {
    if (line[close + 1] !== '(') return null;
    let j = close + 2;
    while (line[j] === ' ') j++;
    let dest: string;
    if (line[j] === '<') {
        const e = line.indexOf('>', j + 1);
        if (e < 0) return null;
        dest = line.slice(j + 1, e);
        j = e + 1;
    } else {
        const s = j;
        let depth = 0;
        for (; j < line.length && j - s < MAX_LINK_DEST; j++) {
            const ch = line[j];
            if (ch === ' ' || ch === '\t') break;
            if (ch === '(') depth++;
            else if (ch === ')') {
                if (depth === 0) break;
                depth--;
            }
        }
        dest = line.slice(s, j);
    }
    while (line[j] === ' ') j++;
    if (line[j] === '"' || line[j] === "'") {
        const e = line.indexOf(line[j], j + 1);
        if (e < 0) return null;
        j = e + 1;
        while (line[j] === ' ') j++;
    }
    if (line[j] !== ')') return null;
    return { dest, href: safeHref(dest), end: j + 1 };
}

// Pairs openers with closers using one stack. A closer pops everything above
// its opener, and those skipped openers stay literal — so pairs never cross
// and each delimiter is pushed/popped at most once.
function matchDelims(toks: Tok[]) {
    const stack: number[] = [];
    const openCount = new Map<string, number>();
    toks.forEach((tk, k) => {
        if (tk.t !== 'delim') return;
        if (tk.close && openCount.get(tk.s)) {
            for (;;) {
                const o = stack.pop()!;
                const opener = toks[o] as Delim;
                openCount.set(opener.s, openCount.get(opener.s)! - 1);
                if (opener.s === tk.s) {
                    opener.pair = k;
                    tk.pair = o;
                    break;
                }
            }
        } else if (tk.open) {
            stack.push(k);
            openCount.set(tk.s, (openCount.get(tk.s) ?? 0) + 1);
        }
    });
}

// Customer text is untrusted: a few thousand nested *…* pairs fit easily in
// one WhatsApp message and would overflow the stack in renderInline and React,
// crashing the inbox. Pairs deeper than this stay literal. The cap is applied
// here rather than in matchDelims because its stack also holds unclosed
// openers (e.g. "~5km"), which never nest anything.
const MAX_NESTING = 8;

function buildInline(toks: Tok[]): Inline[] {
    const root: Inline[] = [];
    const parents: Inline[][] = [];
    let cur = root;
    const text = (s: string) => {
        const last = cur[cur.length - 1];
        if (last && last.t === 'text') last.s += s;
        else cur.push({ t: 'text', s });
    };
    toks.forEach((tk, k) => {
        if (tk.t === 'delim') {
            if (tk.pair > k && parents.length >= MAX_NESTING) {
                // Pairs never cross, so un-pairing both ends keeps `parents`
                // balanced; everything nested inside is too deep as well.
                (toks[tk.pair] as Delim).pair = -1;
                tk.pair = -1;
            }
            if (tk.pair < 0) {
                text(tk.s);
            } else if (tk.pair > k) {
                const node: Inline = { t: 'fmt', f: tk.f, children: [] };
                cur.push(node);
                parents.push(cur);
                cur = node.children;
            } else {
                cur = parents.pop()!;
            }
        } else if (tk.t === 'text') {
            text(tk.s);
        } else {
            cur.push(tk);
        }
    });
    return root;
}

// ───── Blocks ─────

function normalize(text: string): string {
    return text.replace(/\r\n?/g, '\n').replace(/^(?:[ \t]*\n)+/, '').trimEnd();
}

// Text between two blocks: the newline that ends a block's own line isn't a
// row of its own, and neither is the one just before the next block starts.
function pushLines(blocks: Block[], s: string, afterBlock: boolean, beforeBlock: boolean) {
    const lines = s.split('\n');
    if (afterBlock && lines[0] === '') lines.shift();
    if (beforeBlock && lines[lines.length - 1] === '') lines.pop();
    for (const line of lines) blocks.push({ t: 'line', s: line });
}

// WhatsApp's ``` can open and close mid-line; only pairs that span lines
// become blocks, single-line ones are left for the inline pass.
function whatsappBlocks(text: string): Block[] {
    const fences: number[] = [];
    for (let k = text.indexOf('```'); k >= 0; k = text.indexOf('```', k + 3)) fences.push(k);

    const blocks: Block[] = [];
    let cursor = 0;
    let afterBlock = false;
    for (let k = 0; k + 1 < fences.length; k += 2) {
        const inner = text.slice(fences[k] + 3, fences[k + 1]);
        if (!inner.includes('\n') || !inner.trim()) continue;
        pushLines(blocks, text.slice(cursor, fences[k]), afterBlock, true);
        blocks.push({ t: 'code', s: inner.replace(/^\n/, '').replace(/\n$/, '') });
        cursor = fences[k + 1] + 3;
        afterBlock = true;
    }
    pushLines(blocks, text.slice(cursor), afterBlock, false);
    return blocks;
}

const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const FENCE_CLOSE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;
const HR = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const HEADING = /^ {0,3}#{1,6}(?:[ \t]+(.*))?$/;
const LIST_ITEM = /^([ \t]*)(?:[-*+]|(\d{1,9})[.)])[ \t]+(.*)$/;

function indentOf(ws: string): number {
    let n = 0;
    for (const ch of ws) n += ch === '\t' ? 4 : 1;
    return n;
}

function headingText(raw: string): string {
    // Drop an optional closing run of #s ("## Title ##"), done by hand because
    // an end-anchored regex backtracks badly on long lines.
    let s = raw.trimEnd();
    let e = s.length;
    while (e > 0 && s[e - 1] === '#') e--;
    if (e === 0 || s[e - 1] === ' ' || s[e - 1] === '\t') s = s.slice(0, e).trimEnd();
    return s;
}

function markdownBlocks(text: string): Block[] {
    const lines = text.split('\n');
    const blocks: Block[] = [];
    let frames: { indent: number; list: ListNode }[] = [];
    let lastItem = null as ListItem | null;
    // Blank lines inside an open list are held back: if the list continues they
    // become spacing between items, otherwise they're emitted as rows.
    let blanks = 0;

    const endList = () => {
        for (; blanks > 0; blanks--) blocks.push({ t: 'line', s: '' });
        frames = [];
        lastItem = null;
    };

    const addItem = (indent: number, ordered: boolean, start: number, s: string) => {
        const item: ListItem = { lines: [s], children: [], gap: blanks > 0 };
        blanks = 0;
        while (frames.length && frames[frames.length - 1].indent > indent) frames.pop();
        let top = frames[frames.length - 1];
        if (top && top.indent === indent && top.list.ordered === ordered) {
            top.list.items.push(item);
        } else {
            if (top && top.indent === indent) {
                frames.pop();
                top = frames[frames.length - 1];
            }
            const list: ListNode = { ordered, start, items: [item] };
            const parent = top?.list.items[top.list.items.length - 1];
            if (parent) parent.children.push(list);
            else blocks.push({ t: 'list', list });
            frames.push({ indent, list });
        }
        lastItem = item;
    };

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (frames.length && !line.trim()) {
            blanks++;
            continue;
        }

        const fence = FENCE_OPEN.exec(line);
        if (fence && !(fence[1][0] === '`' && fence[2].includes('`'))) {
            endList();
            const body: string[] = [];
            // An unclosed fence runs to the end of the message, as in CommonMark.
            for (i++; i < lines.length; i++) {
                const close = FENCE_CLOSE.exec(lines[i]);
                if (close && close[1][0] === fence[1][0] && close[1].length >= fence[1].length) break;
                body.push(lines[i]);
            }
            blocks.push({ t: 'code', s: body.join('\n') });
            continue;
        }

        if (HR.test(line)) {
            endList();
            blocks.push({ t: 'hr' });
            continue;
        }

        const item = LIST_ITEM.exec(line);
        if (item) {
            addItem(indentOf(item[1]), item[2] !== undefined, item[2] !== undefined ? Number(item[2]) : 1, item[3]);
            continue;
        }

        // Indented text right under an item belongs to it. Unindented text ends
        // the list — chat replies don't use Markdown's lazy continuation.
        if (lastItem && (line[0] === ' ' || line[0] === '\t')) {
            for (; blanks > 0; blanks--) lastItem.lines.push('');
            lastItem.lines.push(line.trim());
            continue;
        }

        endList();
        const heading = HEADING.exec(line);
        if (heading) blocks.push({ t: 'heading', s: headingText(heading[1] ?? '') });
        else blocks.push({ t: 'line', s: line });
    }
    endList();
    return blocks;
}

// ───── Rendering ─────

// Tinting with currentColor keeps code readable on every bubble: dark ink on
// light surfaces, light ink in dark mode, white text on the brand bubble.
const CODE_TINT = '[background-color:color-mix(in_srgb,currentColor_12%,transparent)]';
const INLINE_CODE = cn('rounded px-1 py-0.5 font-mono text-[0.9em]', CODE_TINT);
const CODE_BLOCK = cn(
    'my-1 rounded-lg px-3 py-2 font-mono text-[0.85em] leading-snug whitespace-pre-wrap [overflow-wrap:anywhere]',
    CODE_TINT,
);

function renderInline(nodes: Inline[]): ReactNode[] {
    return nodes.map((node, k) => {
        switch (node.t) {
            case 'text':
                return node.s;
            case 'code':
                return <code key={k} className={INLINE_CODE}>{node.s}</code>;
            case 'link':
                return (
                    <a
                        key={k}
                        href={node.href}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="underline underline-offset-2 hover:opacity-80"
                    >
                        {renderInline(node.children)}
                    </a>
                );
            case 'fmt': {
                const inner = renderInline(node.children);
                if (node.f === 'i') return <em key={k}>{inner}</em>;
                if (node.f === 's') return <s key={k}>{inner}</s>;
                return (
                    <strong key={k} className="font-semibold">
                        {node.f === 'bi' ? <em>{inner}</em> : inner}
                    </strong>
                );
            }
        }
    });
}

function renderLines(lines: string[], syntax: MessageSyntax): ReactNode[] {
    return lines.map((line, k) => (
        <Fragment key={k}>
            {k > 0 && <br />}
            {renderInline(parseInline(line, syntax))}
        </Fragment>
    ));
}

function renderList(list: ListNode, syntax: MessageSyntax, depth: number, key: Key): ReactNode {
    const items = list.items.map((item, k) => (
        <li key={k} className={cn('pl-1', item.gap && 'mt-2')}>
            {renderLines(item.lines, syntax)}
            {item.children.map((child, c) => renderList(child, syntax, depth + 1, c))}
        </li>
    ));
    return list.ordered ? (
        <ol key={key} start={list.start} className="list-decimal pl-5">{items}</ol>
    ) : (
        <ul key={key} className={cn('pl-5', depth ? 'list-[circle]' : 'list-disc')}>{items}</ul>
    );
}

function renderBlocks(blocks: Block[], syntax: MessageSyntax): ReactNode[] {
    return blocks.map((block, k) => {
        switch (block.t) {
            case 'line': {
                const nodes = renderInline(parseInline(block.s, syntax));
                // An empty row still needs a line box, otherwise blank lines vanish.
                return <div key={k}>{nodes.length ? nodes : <br />}</div>;
            }
            case 'heading':
                return (
                    <div key={k} className="font-semibold">
                        {block.s ? renderInline(parseInline(block.s, syntax)) : <br />}
                    </div>
                );
            case 'code':
                return <pre key={k} className={CODE_BLOCK}><code>{block.s}</code></pre>;
            case 'hr':
                return <hr key={k} className="my-2 border-current opacity-20" />;
            case 'list':
                return renderList(block.list, syntax, 0, k);
        }
    });
}

/**
 * Renders a chat message with its inline formatting. `whatsapp` follows
 * WhatsApp's markers (*bold* _italic_ ~strike~ `code` ```mono```); `markdown`
 * is for model output shown in-app. Font and colour come from the parent.
 */
export function FormattedText({ text, syntax, className }: { text: string; syntax: MessageSyntax; className?: string }) {
    // Memoised so parent re-renders (e.g. typing in the composer) don't re-parse
    // every message on screen.
    const content = useMemo(() => {
        const src = normalize(text ?? '');
        return renderBlocks(syntax === 'markdown' ? markdownBlocks(src) : whatsappBlocks(src), syntax);
    }, [text, syntax]);

    return <div className={cn('whitespace-pre-wrap [overflow-wrap:anywhere]', className)}>{content}</div>;
}

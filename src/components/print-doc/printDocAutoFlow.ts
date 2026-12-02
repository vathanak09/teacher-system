"use client";

import {
  LessonPrintPage,
  createContinuationPrintPage,
  getPageDimensions,
} from './printDocTypes';
import {
  PRINT_DOC_CONTENT_CSS,
  getPageContentColumnsStyle,
  getPageInnerBorderProps,
} from './PrintDocPageRenderer';

export interface OverflowSplitResult {
  remainingHtml: string;
  overflowHtml: string;
}

function stripTransientAttrs(html: string): string {
  return html
    .replace(/\sdata-selected-img="true"/g, '')
    .replace(/\sdata-active-cell="true"/g, '');
}

/**
 * Returns true if `editorEl` is currently laid out with 2+ CSS columns.
 */
export function isMultiColumnElement(editorEl: HTMLElement | null): boolean {
  if (!editorEl) return false;
  const attrCols = Number(editorEl.getAttribute('data-page-columns') || '0');
  if (attrCols > 1) return true;
  if (typeof window === 'undefined') return false;
  const cs = window.getComputedStyle(editorEl);
  const cc = parseInt(cs.columnCount, 10);
  return Number.isFinite(cc) && cc > 1;
}

/**
 * Unified overflow check supporting BOTH single-column vertical overflow
 * (`scrollHeight > clientHeight`) and multi-column horizontal column overflow
 * (`scrollWidth > clientWidth` when `column-fill: auto` spills into column 3+).
 */
export function isEditorOverflowing(editorEl: HTMLElement | null): boolean {
  if (!editorEl) return false;
  if (editorEl.clientHeight < 30 || editorEl.clientWidth < 30) return false;
  const multiCol = isMultiColumnElement(editorEl);
  if (editorEl.scrollHeight > editorEl.clientHeight + 2) return true;
  if (multiCol && editorEl.scrollWidth > editorEl.clientWidth + 2) return true;
  return false;
}

interface OverflowBounds {
  containerRect: DOMRect;
  multiCol: boolean;
  tolX: number;
  tolY: number;
}

function getOverflowBounds(
  editorEl: HTMLElement,
  pxTolY = 1.5,
  pxTolX = 2.0
): OverflowBounds {
  const containerRect = editorEl.getBoundingClientRect();
  const multiCol = isMultiColumnElement(editorEl);
  const scaleX = editorEl.clientWidth > 0 ? containerRect.width / editorEl.clientWidth : 1;
  const scaleY = editorEl.clientHeight > 0 ? containerRect.height / editorEl.clientHeight : 1;
  return {
    containerRect,
    multiCol,
    tolX: pxTolX * scaleX,
    tolY: pxTolY * scaleY,
  };
}

function doesRectOverflow(rect: DOMRect, bounds: OverflowBounds): boolean {
  if (rect.width <= 0.1 && rect.height <= 0.1) return false;
  if (rect.bottom > bounds.containerRect.bottom + bounds.tolY) return true;
  if (bounds.multiCol && rect.right > bounds.containerRect.right + bounds.tolX) return true;
  return false;
}

function doesRangeOverflow(range: Range, bounds: OverflowBounds): boolean {
  const rects = Array.from(range.getClientRects());
  if (rects.length === 0) {
    return doesRectOverflow(range.getBoundingClientRect(), bounds);
  }
  return rects.some((r) => doesRectOverflow(r, bounds));
}

function doesNodeOverflow(node: Node, bounds: OverflowBounds): boolean {
  if (node.nodeType === Node.ELEMENT_NODE) {
    const el = node as HTMLElement;
    const rects = Array.from(el.getClientRects());
    if (rects.length > 0 && rects.some((r) => doesRectOverflow(r, bounds))) {
      return true;
    }
    return doesRectOverflow(el.getBoundingClientRect(), bounds);
  }
  if (node.nodeType === Node.TEXT_NODE && node.nodeValue && node.nodeValue.trim().length > 0) {
    const r = document.createRange();
    r.selectNodeContents(node);
    return doesRangeOverflow(r, bounds);
  }
  return false;
}

function isPlainContainerDiv(el: HTMLElement): boolean {
  if (el.tagName !== 'DIV') return false;
  if (el.hasAttribute('data-columns') || el.hasAttribute('data-writing-lines')) return false;
  const st = el.style;
  if (st.border && st.border !== 'none') return false;
  if (st.borderTop || st.borderLeft || st.backgroundColor || st.background) return false;
  return Array.from(el.children).some((ch) =>
    ['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'TABLE', 'BLOCKQUOTE', 'HR'].includes(
      ch.tagName
    )
  );
}

/**
 * Flattens plain wrapper <div> containers pasted from external HTML so top-level
 * block elements paginate cleanly line-by-line and paragraph-by-paragraph.
 */
function flattenPlainWrapperDivs(root: HTMLElement): void {
  let changed = true;
  let guard = 0;
  while (changed && guard < 8) {
    changed = false;
    guard += 1;
    const children = Array.from(root.children);
    for (const child of children) {
      if (child instanceof HTMLElement && isPlainContainerDiv(child)) {
        const frag = document.createDocumentFragment();
        while (child.firstChild) {
          frag.appendChild(child.firstChild);
        }
        root.replaceChild(frag, child);
        changed = true;
      }
    }
  }
}

function collectTextNodes(block: HTMLElement): Text[] {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let n = walker.nextNode();
  while (n) {
    if (n.nodeValue && n.nodeValue.length > 0) textNodes.push(n as Text);
    n = walker.nextNode();
  }
  return textNodes;
}

function resolveTextIndex(
  textNodes: Text[],
  globalIdx: number
): { node: Text; offset: number } {
  let acc = 0;
  for (const t of textNodes) {
    if (globalIdx <= acc + t.data.length) {
      return { node: t, offset: Math.max(0, globalIdx - acc) };
    }
    acc += t.data.length;
  }
  const last = textNodes[textNodes.length - 1];
  return { node: last, offset: last.data.length };
}

/**
 * Splits a single overflowing <p> or plain <div> containing text nodes at the exact
 * visual page boundary (bottom edge for 1-col, right column boundary for 2/3-col)
 * using binary search on DOM Range client rects — preserving rich inline formatting!
 */
function splitLongTextBlock(block: HTMLElement, bounds: OverflowBounds): string | null {
  if (block.querySelector('table, img, [data-columns], [data-writing-lines]')) {
    return null;
  }
  const text = block.textContent || '';
  if (text.trim().length < 8) return null;

  const textNodes = collectTextNodes(block);
  if (textNodes.length === 0) return null;

  const totalLen = textNodes.reduce((sum, t) => sum + t.data.length, 0);
  if (totalLen < 8) return null;

  const probe = document.createRange();

  // First check whether even the very first character fits inside bounds
  try {
    const p1 = resolveTextIndex(textNodes, 1);
    probe.setStart(block, 0);
    probe.setEnd(p1.node, p1.offset);
    if (doesRangeOverflow(probe, bounds)) {
      return null;
    }
  } catch {
    return null;
  }

  // Binary search last character index whose Range client rects all fit inside bounds
  let lo = 1;
  let hi = totalLen - 1;
  let best = 0;

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const pos = resolveTextIndex(textNodes, mid);
    try {
      probe.setStart(block, 0);
      probe.setEnd(pos.node, pos.offset);
      if (!doesRangeOverflow(probe, bounds)) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    } catch {
      break;
    }
  }

  if (best < 2 || best >= totalLen - 1) return null;

  // Snap backward slightly to nearest space / Khmer punctuation when possible,
  // unless `best` already lands cleanly right before a <br> line break!
  let splitIdx = best;
  const bestPos = resolveTextIndex(textNodes, best);
  const atBrBoundary =
    bestPos.offset === bestPos.node.data.length &&
    bestPos.node.nextSibling?.nodeName === 'BR';

  if (!atBrBoundary) {
    const fullText = textNodes.map((t) => t.data).join('');
    const searchFloor = Math.max(2, best - 24);
    for (let i = best; i >= searchFloor; i--) {
      const ch = fullText[i];
      if (ch === ' ' || ch === '\u200B' || ch === '។' || ch === '៖' || ch === '.' || ch === ',') {
        splitIdx = i + 1;
        break;
      }
    }
  }

  const splitPos = resolveTextIndex(textNodes, splitIdx);
  const extractRange = document.createRange();
  extractRange.setStart(splitPos.node, splitPos.offset);
  extractRange.setEndAfter(block.lastChild || splitPos.node);

  const extractedFrag = extractRange.extractContents();
  const wrapper = document.createElement(block.tagName.toLowerCase());
  if (block.getAttribute('style')) {
    wrapper.setAttribute('style', block.getAttribute('style') || '');
  }
  wrapper.appendChild(extractedFrag);

  // Strip stray leading <br> on continuation block and stray trailing <br> on remaining block
  while (wrapper.firstChild && wrapper.firstChild.nodeName === 'BR') {
    wrapper.removeChild(wrapper.firstChild);
  }
  while (block.lastChild && block.lastChild.nodeName === 'BR') {
    block.removeChild(block.lastChild);
  }

  const overflowText = (wrapper.textContent || '').trim();
  if (!overflowText) return null;

  return wrapper.outerHTML;
}

/**
 * Splits overflowing trailing items from a <ul> or <ol> into a clean continuation list,
 * keeping at least 1 item on the current page and preserving <ol start="..."> numbering!
 */
function splitOverflowingList(listEl: HTMLElement, bounds: OverflowBounds): string | null {
  const items = Array.from(listEl.children).filter((el) => el.tagName === 'LI') as HTMLElement[];
  if (items.length < 2) return null;

  let splitIdx = -1;
  for (let i = 0; i < items.length; i++) {
    if (doesNodeOverflow(items[i], bounds)) {
      splitIdx = i;
      break;
    }
  }
  if (splitIdx <= 0) return null;

  const movedItems = items.slice(splitIdx);
  if (movedItems.length === 0) return null;

  const newList = document.createElement(listEl.tagName.toLowerCase());
  if (listEl.getAttribute('style')) {
    newList.setAttribute('style', listEl.getAttribute('style') || '');
  }
  if (listEl.tagName === 'OL') {
    const prevStart = parseInt(listEl.getAttribute('start') || '1', 10) || 1;
    newList.setAttribute('start', String(prevStart + splitIdx));
  }

  movedItems.forEach((li) => {
    li.remove();
    newList.appendChild(li);
  });

  return newList.outerHTML;
}

/**
 * Splits overflowing trailing rows from a <table> into a clean continuation <table>
 * keeping at least 1 data row on the current page.
 */
function splitOverflowingTable(table: HTMLTableElement, bounds: OverflowBounds): string | null {
  const allRows = Array.from(table.rows);
  if (allRows.length < 3) return null;

  let splitRowIdx = -1;
  for (let i = 1; i < allRows.length; i++) {
    if (doesNodeOverflow(allRows[i], bounds)) {
      splitRowIdx = i;
      break;
    }
  }
  if (splitRowIdx <= 0) return null;
  if (splitRowIdx === 1 && table.tHead && table.tHead.rows.length > 0) {
    if (allRows.length <= 2) return null;
    splitRowIdx = 2;
  }

  const movedRows = allRows.slice(splitRowIdx);
  if (movedRows.length === 0) return null;

  const newTable = document.createElement('table');
  if (table.getAttribute('style')) newTable.setAttribute('style', table.getAttribute('style') || '');
  if (table.getAttribute('data-table-style')) {
    newTable.setAttribute('data-table-style', table.getAttribute('data-table-style') || '');
  }

  if (table.tHead) {
    newTable.appendChild(table.tHead.cloneNode(true));
  }

  const newTbody = document.createElement('tbody');
  movedRows.forEach((tr) => {
    tr.remove();
    newTbody.appendChild(tr);
  });
  newTable.appendChild(newTbody);

  return newTable.outerHTML;
}

/**
 * Returns true if the current caret sits at or near the trailing edge of `root`,
 * or inside a DOM range that is already overflowing past the visible page bounds.
 * Used to decide whether typing/pasting should automatically follow onto Page 2
 * (Google Docs behavior) vs keeping caret in place when editing mid-page.
 */
export function shouldFollowCaretOnOverflow(root: HTMLElement | null): boolean {
  if (!root) return false;
  const sel = typeof window !== 'undefined' ? window.getSelection() : null;
  if (!sel || sel.rangeCount === 0) return false;
  const r = sel.getRangeAt(0);
  if (!root.contains(r.startContainer)) return false;

  const bounds = getOverflowBounds(root, 1);

  // 1. If the caret itself is already in an overflowing rect (bottom or column 3+), follow!
  const caretRects = Array.from(r.getClientRects());
  const caretRect = caretRects[0] || r.getBoundingClientRect();
  if (doesRectOverflow(caretRect, bounds)) return true;

  // 2. If there is almost no content after the caret inside `root`, user is typing/pasting at the end -> follow!
  try {
    const afterRange = document.createRange();
    afterRange.setStart(r.endContainer, r.endOffset);
    afterRange.setEnd(root, root.childNodes.length);
    const trailingText = afterRange.toString().replace(/[\s\u200B]/g, '');
    if (trailingText.length <= 2 && !afterRange.cloneContents().querySelector('img, table')) {
      return true;
    }
  } catch {
    // fallback
  }

  return false;
}

/**
 * Detects whether the editable paper container has overflowed its physical page bounds
 * (vertically for 1-column, OR horizontally into column 3+ for 2/3-column split pages!)
 * and cleanly extracts overflowing trailing content onto a linked continuation page.
 */
export function extractOverflowFromEditor(
  editorEl: HTMLElement | null
): OverflowSplitResult | null {
  if (!editorEl) return null;
  if (!isEditorOverflowing(editorEl)) return null;

  // Unwrap plain styleless pasted <div> wrappers so child paragraphs paginate cleanly
  flattenPlainWrapperDivs(editorEl);
  if (!isEditorOverflowing(editorEl)) return null;

  const bounds = getOverflowBounds(editorEl, 1);

  const children = Array.from(editorEl.childNodes).filter((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      return Boolean(node.nodeValue && node.nodeValue.trim().length > 0);
    }
    return node.nodeType === Node.ELEMENT_NODE;
  });

  if (children.length === 0) return null;

  // Find the first child node extending beyond the visible paper bounds (bottom or right column)
  let firstOverflowIdx = -1;
  for (let i = 0; i < children.length; i++) {
    if (doesNodeOverflow(children[i], bounds)) {
      firstOverflowIdx = i;
      break;
    }
  }

  // Fallback: if scrollWidth/scrollHeight overflowed due to trailing empty/margin node, move last child
  if (firstOverflowIdx === -1) {
    if (children.length >= 2) {
      firstOverflowIdx = children.length - 1;
    } else {
      return null;
    }
  }

  const overflowParts: string[] = [];

  if (firstOverflowIdx === 0) {
    const firstNode = children[0];
    if (firstNode.nodeType === Node.ELEMENT_NODE) {
      const el = firstNode as HTMLElement;
      let innerOverflow: string | null = null;
      if (el.tagName === 'TABLE') {
        innerOverflow = splitOverflowingTable(el as HTMLTableElement, bounds);
      } else if (el.tagName === 'UL' || el.tagName === 'OL') {
        innerOverflow = splitOverflowingList(el, bounds);
      } else {
        innerOverflow = splitLongTextBlock(el, bounds);
      }
      if (!innerOverflow) {
        // Indivisible single block (e.g. single large image) — if trailing siblings exist, move them; else stop
        if (children.length <= 1) return null;
        for (let j = 1; j < children.length; j++) {
          const trailing = children[j];
          if (trailing.nodeType === Node.ELEMENT_NODE) {
            overflowParts.push((trailing as HTMLElement).outerHTML);
          } else {
            overflowParts.push(`<p>${trailing.textContent || ''}</p>`);
          }
          trailing.parentNode?.removeChild(trailing);
        }
      } else {
        overflowParts.push(innerOverflow);
        for (let j = 1; j < children.length; j++) {
          const trailing = children[j];
          if (trailing.nodeType === Node.ELEMENT_NODE) {
            overflowParts.push((trailing as HTMLElement).outerHTML);
          } else {
            overflowParts.push(`<p>${trailing.textContent || ''}</p>`);
          }
          trailing.parentNode?.removeChild(trailing);
        }
      }
    } else {
      return null;
    }
  } else {
    const targetNode = children[firstOverflowIdx];
    let splitInside = false;
    if (targetNode.nodeType === Node.ELEMENT_NODE) {
      const el = targetNode as HTMLElement;
      let partial: string | null = null;
      if (el.tagName === 'TABLE') {
        partial = splitOverflowingTable(el as HTMLTableElement, bounds);
      } else if (el.tagName === 'UL' || el.tagName === 'OL') {
        partial = splitOverflowingList(el, bounds);
      } else if (
        el.tagName === 'P' ||
        el.tagName === 'BLOCKQUOTE' ||
        (el.tagName === 'DIV' && !el.hasAttribute('data-columns'))
      ) {
        partial = splitLongTextBlock(el, bounds);
      }
      if (partial) {
        overflowParts.push(partial);
        splitInside = true;
      }
    }

    const startMoveIdx = splitInside ? firstOverflowIdx + 1 : firstOverflowIdx;
    for (let j = startMoveIdx; j < children.length; j++) {
      const node = children[j];
      if (node.nodeType === Node.ELEMENT_NODE) {
        overflowParts.push((node as HTMLElement).outerHTML);
      } else {
        overflowParts.push(`<p>${node.textContent || ''}</p>`);
      }
      node.parentNode?.removeChild(node);
    }
  }

  const overflowHtml = stripTransientAttrs(overflowParts.join('')).trim();
  if (!overflowHtml) return null;

  const remainingHtml = stripTransientAttrs(editorEl.innerHTML);
  return {
    remainingHtml: remainingHtml || '<p><br /></p>',
    overflowHtml,
  };
}

/**
 * Places extracted overflow HTML into the next linked nested continuation page of the
 * same template, dimensions, and column layout — automatically creating one if needed.
 */
export function flowOverflowIntoNestedPage(
  pages: LessonPrintPage[],
  currentPageId: string,
  remainingHtml: string,
  overflowHtml: string
): {
  nextPages: LessonPrintPage[];
  targetPageId: string;
  targetTitle: string;
  createdNew: boolean;
} {
  const currentIdx = pages.findIndex((p) => p.id === currentPageId);
  if (currentIdx === -1) {
    return { nextPages: pages, targetPageId: currentPageId, targetTitle: '', createdNew: false };
  }

  const currentPage = pages[currentIdx];
  const rootId = currentPage.parentPageId || currentPage.id;
  const rootPage = pages.find((p) => p.id === rootId) || currentPage;

  const nextPages = pages.map((p) =>
    p.id === currentPageId ? { ...p, html: remainingHtml, updatedAt: Date.now() } : p
  );

  // Check if the immediate next page is already a linked nested continuation of rootId
  const nextSibling = nextPages[currentIdx + 1];
  if (nextSibling && nextSibling.parentPageId === rootId) {
    const existingClean = nextSibling.html.replace(/^<p><br\s*\/?><\/p>$/i, '').trim();
    const mergedHtml = existingClean ? `${overflowHtml}${existingClean}` : overflowHtml;
    nextPages[currentIdx + 1] = {
      ...nextSibling,
      // Keep columns/template/orientation/margins consistent with currentPage
      template: currentPage.template,
      orientation: currentPage.orientation,
      pageColumns: currentPage.pageColumns,
      pageColumnGapMm: currentPage.pageColumnGapMm,
      pageColumnRule: currentPage.pageColumnRule,
      html: mergedHtml,
      updatedAt: Date.now(),
    };
    return {
      nextPages,
      targetPageId: nextSibling.id,
      targetTitle: nextSibling.title,
      createdNew: false,
    };
  }

  const existingChildrenCount = nextPages.filter((p) => p.parentPageId === rootId).length;
  const continuationIndex = existingChildrenCount + 2;
  const newChild = createContinuationPrintPage(
    currentPage,
    rootId,
    continuationIndex,
    overflowHtml
  );
  // Keep root title base & exact currentPage layout settings
  const rootBaseTitle =
    rootPage.title.replace(/\s*\(ទំព័រត\s*\d+\)\s*$/i, '').trim() || 'ទំព័រ Print';
  newChild.title = `${rootBaseTitle} (ទំព័រត ${continuationIndex})`;
  newChild.template = currentPage.template;
  newChild.orientation = currentPage.orientation;
  newChild.pageColumns = currentPage.pageColumns;
  newChild.pageColumnGapMm = currentPage.pageColumnGapMm;
  newChild.pageColumnRule = currentPage.pageColumnRule;

  nextPages.splice(currentIdx + 1, 0, newChild);

  // Ensure continuation numbering stays clean (2, 3, 4...)
  let seq = 2;
  for (let i = 0; i < nextPages.length; i++) {
    if (nextPages[i].parentPageId === rootId) {
      nextPages[i] = {
        ...nextPages[i],
        continuationIndex: seq,
        title: `${rootBaseTitle} (ទំព័រត ${seq})`,
      };
      seq += 1;
    }
  }

  const createdFinal = nextPages.find((p) => p.id === newChild.id) || newChild;
  return {
    nextPages,
    targetPageId: createdFinal.id,
    targetTitle: createdFinal.title,
    createdNew: true,
  };
}

export function isHtmlVisuallyEmpty(html: string): boolean {
  if (!html) return true;
  if (/<(img|table|hr)\b/i.test(html)) return false;
  const stripped = html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\u200B/g, '')
    .trim();
  return stripped.length === 0;
}

export interface PullBackResult {
  pulledAny: boolean;
  updatedCurrentHtml: string;
  remainingNextHtml: string;
  nextIsEmpty: boolean;
}

/**
 * Measures the true visual bottom coordinate of all content inside `editorEl`
 * (for single-column quick-skip check).
 */
function getUsedContentBottom(editorEl: HTMLElement): number {
  const containerRect = editorEl.getBoundingClientRect();
  let maxBottom = containerRect.top;

  const nodes = Array.from(editorEl.childNodes);
  for (const node of nodes) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      const r = el.getBoundingClientRect();
      if (r.height > 0 && r.bottom > maxBottom) {
        maxBottom = r.bottom;
      }
    } else if (node.nodeType === Node.TEXT_NODE && node.nodeValue && node.nodeValue.trim().length > 0) {
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.height > 0 && r.bottom > maxBottom) {
        maxBottom = r.bottom;
      }
    }
  }
  return maxBottom;
}

/**
 * Pulls content back UP from a linked continuation page into `editorEl` whenever
 * deleting lines/rows or changing typography/columns frees space — supports BOTH
 * 1-column AND 2/3-column split pages (pulling into the right column cleanly!).
 */
export function pullBackContentFromNextPage(
  editorEl: HTMLElement | null,
  nextPageHtml: string
): PullBackResult | null {
  if (!editorEl || !nextPageHtml) return null;
  if (editorEl.clientHeight < 30 || editorEl.clientWidth < 30) return null;
  if (isEditorOverflowing(editorEl)) return null;
  if (isHtmlVisuallyEmpty(nextPageHtml)) return null;

  const multiCol = isMultiColumnElement(editorEl);

  // Only do the vertical-gap early exit in 1-column mode!
  // In 2/3-column mode, column 1 can touch bottom while column 2 still has plenty of room.
  if (!multiCol) {
    const containerBottom = editorEl.getBoundingClientRect().bottom;
    const currentUsedBottom = getUsedContentBottom(editorEl);
    if (containerBottom - currentUsedBottom < 4) return null;
  }

  // Hysteresis check: pulled content must stay cleanly inside BOTH vertical & horizontal column bounds.
  // IMPORTANT: In multi-column (2/3 cols), every block in the last column has rect.right === containerRect.right,
  // and column 1 fills down to containerRect.bottom, so tolX/tolY MUST stay positive (never -1)!
  const fitsCleanly = () => {
    if (editorEl.scrollHeight > editorEl.clientHeight + 1.5) return false;
    if (multiCol && editorEl.scrollWidth > editorEl.clientWidth + 1.5) return false;
    const bounds = multiCol
      ? getOverflowBounds(editorEl, 1.0, 2.0)
      : getOverflowBounds(editorEl, -1.0, 1.5);
    const nodes = Array.from(editorEl.childNodes);
    for (const node of nodes) {
      if (doesNodeOverflow(node, bounds)) return false;
    }
    return true;
  };

  // Save current caret selection so pulling at the bottom never jumps the user's cursor
  const sel = typeof window !== 'undefined' ? window.getSelection() : null;
  const savedRange =
    sel && sel.rangeCount > 0 && editorEl.contains(sel.getRangeAt(0).commonAncestorContainer)
      ? sel.getRangeAt(0).cloneRange()
      : null;

  const temp = document.createElement('div');
  temp.innerHTML = nextPageHtml;
  flattenPlainWrapperDivs(temp);
  const queue = Array.from(temp.childNodes).filter((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      return Boolean(node.nodeValue && node.nodeValue.trim().length > 0);
    }
    return node.nodeType === Node.ELEMENT_NODE;
  });

  if (queue.length === 0) return null;

  let pulledAny = false;

  while (queue.length > 0) {
    const first = queue[0];

    // Skip trivial empty <p><br></p> at start of next page
    if (
      first.nodeType === Node.ELEMENT_NODE &&
      isHtmlVisuallyEmpty((first as HTMLElement).outerHTML)
    ) {
      queue.shift();
      pulledAny = true;
      continue;
    }

    // Try appending the whole first node
    const cloned = first.cloneNode(true);
    editorEl.appendChild(cloned);
    if (fitsCleanly()) {
      queue.shift();
      pulledAny = true;
      continue;
    }
    editorEl.removeChild(cloned);

    // Partial pull-back for <ul> / <ol>: pull leading <li> items that fit
    if (
      first.nodeType === Node.ELEMENT_NODE &&
      ((first as HTMLElement).tagName === 'UL' || (first as HTMLElement).tagName === 'OL')
    ) {
      const srcList = first as HTMLElement;
      const listItems = Array.from(srcList.children).filter((el) => el.tagName === 'LI');
      if (listItems.length > 0) {
        const lastChild = editorEl.lastElementChild;
        const mergeTarget =
          lastChild && lastChild.tagName === srcList.tagName ? (lastChild as HTMLElement) : null;
        let targetList: HTMLElement | null = mergeTarget;
        let createdList: HTMLElement | null = null;
        let pulledItems = 0;

        for (const li of listItems) {
          if (!targetList) {
            createdList = document.createElement(srcList.tagName.toLowerCase());
            if (srcList.getAttribute('style')) {
              createdList.setAttribute('style', srcList.getAttribute('style') || '');
            }
            editorEl.appendChild(createdList);
            targetList = createdList;
          }
          const liClone = li.cloneNode(true);
          targetList.appendChild(liClone);
          if (fitsCleanly()) {
            li.remove();
            pulledItems += 1;
            pulledAny = true;
          } else {
            targetList.removeChild(liClone);
            if (createdList && pulledItems === 0) {
              editorEl.removeChild(createdList);
            }
            break;
          }
        }

        const remainingLis = Array.from(srcList.children).filter((el) => el.tagName === 'LI');
        if (remainingLis.length === 0) {
          queue.shift();
          continue;
        } else if (srcList.tagName === 'OL' && pulledItems > 0) {
          const prevStart = parseInt(srcList.getAttribute('start') || '1', 10) || 1;
          srcList.setAttribute('start', String(prevStart + pulledItems));
        }
      }
      break;
    }

    // Partial pull-back for <table>: pull leading body rows that fit
    if (first.nodeType === Node.ELEMENT_NODE && (first as HTMLElement).tagName === 'TABLE') {
      const srcTable = first as HTMLTableElement;
      const srcBody = srcTable.tBodies[0] || srcTable;
      const bodyRows = Array.from(srcBody.children).filter(
        (el): el is HTMLTableRowElement => el.tagName === 'TR'
      );

      if (bodyRows.length > 0) {
        const lastChild = editorEl.lastElementChild;
        const mergeIntoExistingTable =
          lastChild && lastChild.tagName === 'TABLE'
            ? (lastChild as HTMLTableElement)
            : null;
        let targetTbody: HTMLElement | null = mergeIntoExistingTable
          ? mergeIntoExistingTable.tBodies[0] || mergeIntoExistingTable
          : null;
        let createdTable: HTMLTableElement | null = null;

        let pulledRows = 0;
        for (const tr of bodyRows) {
          if (!targetTbody) {
            createdTable = document.createElement('table');
            if (srcTable.getAttribute('style')) {
              createdTable.setAttribute('style', srcTable.getAttribute('style') || '');
            }
            if (srcTable.getAttribute('data-table-style')) {
              createdTable.setAttribute(
                'data-table-style',
                srcTable.getAttribute('data-table-style') || ''
              );
            }
            if (srcTable.tHead) {
              createdTable.appendChild(srcTable.tHead.cloneNode(true));
            }
            targetTbody = document.createElement('tbody');
            createdTable.appendChild(targetTbody);
            editorEl.appendChild(createdTable);
          }

          const rowClone = tr.cloneNode(true);
          targetTbody.appendChild(rowClone);
          if (fitsCleanly()) {
            tr.remove();
            pulledRows += 1;
            pulledAny = true;
          } else {
            targetTbody.removeChild(rowClone);
            if (createdTable && pulledRows === 0) {
              editorEl.removeChild(createdTable);
            }
            break;
          }
        }

        const remainingRows = Array.from(srcBody.children).filter((el) => el.tagName === 'TR');
        if (remainingRows.length === 0) {
          queue.shift();
          continue;
        }
      }
      break;
    }

    // Partial pull-back for simple text block (<p> / plain <div>):
    // Supports <br>-separated lines AND rich formatted continuous paragraphs (preserving spans/bold/colors!)
    if (
      first.nodeType === Node.ELEMENT_NODE &&
      ((first as HTMLElement).tagName === 'P' ||
        ((first as HTMLElement).tagName === 'DIV' &&
          !(first as HTMLElement).hasAttribute('data-columns'))) &&
      !(first as HTMLElement).querySelector('table, img, [data-columns], [data-writing-lines]')
    ) {
      const srcBlock = first as HTMLElement;
      const rawInner = srcBlock.innerHTML;

      // Case 1: Block contains explicit <br> lines — pull leading lines one by one
      if (/<br\s*\/?>/i.test(rawInner)) {
        const lineSegments = rawInner.split(/<br\s*\/?>/i);
        if (lineSegments.length >= 2) {
          const probeEl = document.createElement(srcBlock.tagName.toLowerCase());
          if (srcBlock.getAttribute('style')) {
            probeEl.setAttribute('style', srcBlock.getAttribute('style') || '');
          }
          editorEl.appendChild(probeEl);

          let bestLines = 0;
          for (let count = 1; count <= lineSegments.length; count++) {
            probeEl.innerHTML = lineSegments.slice(0, count).join('<br />');
            if (fitsCleanly()) {
              bestLines = count;
            } else {
              break;
            }
          }

          if (bestLines > 0) {
            probeEl.innerHTML = lineSegments.slice(0, bestLines).join('<br />');
            const restLines = lineSegments.slice(bestLines);
            if (restLines.length > 0 && !isHtmlVisuallyEmpty(restLines.join(''))) {
              srcBlock.innerHTML = restLines.join('<br />');
            } else {
              queue.shift();
            }
            pulledAny = true;
            if (bestLines === lineSegments.length) continue;
            break;
          } else {
            editorEl.removeChild(probeEl);
          }
        }
      }

      // Case 2: Continuous rich paragraph — split using Range so bold/colors/spans survive!
      const probeClone = srcBlock.cloneNode(true) as HTMLElement;
      editorEl.appendChild(probeClone);
      const tightBounds = multiCol
        ? getOverflowBounds(editorEl, 1.0, 2.0)
        : getOverflowBounds(editorEl, -1.0, 1.5);
      const overflowPart = splitLongTextBlock(probeClone, tightBounds);
      if (overflowPart && fitsCleanly() && !isHtmlVisuallyEmpty(probeClone.innerHTML)) {
        const restWrap = document.createElement('div');
        restWrap.innerHTML = overflowPart;
        const nextEl = restWrap.firstElementChild as HTMLElement | null;
        if (nextEl && !isHtmlVisuallyEmpty(nextEl.innerHTML)) {
          srcBlock.innerHTML = nextEl.innerHTML;
        } else {
          queue.shift();
        }
        pulledAny = true;
      } else {
        editorEl.removeChild(probeClone);
      }
    }

    break;
  }

  if (savedRange && sel) {
    try {
      sel.removeAllRanges();
      sel.addRange(savedRange);
    } catch {
      // ignore if range became detached
    }
  }

  if (!pulledAny) return null;

  const remainingParts = queue.map((n) =>
    n.nodeType === Node.ELEMENT_NODE
      ? (n as HTMLElement).outerHTML
      : `<p>${n.textContent || ''}</p>`
  );
  const remainingNextHtml = stripTransientAttrs(remainingParts.join('')).trim();
  const updatedCurrentHtml = stripTransientAttrs(editorEl.innerHTML);

  return {
    pulledAny: true,
    updatedCurrentHtml: updatedCurrentHtml || '<p><br /></p>',
    remainingNextHtml,
    nextIsEmpty: isHtmlVisuallyEmpty(remainingNextHtml),
  };
}

/**
 * Applies pull-back result to the pages list and automatically removes any emptied
 * continuation page (while renumbering remaining continuation pages in the same nested group).
 */
export function applyPullBackToPages(
  pages: LessonPrintPage[],
  currentPageId: string,
  nextPageId: string,
  pullResult: PullBackResult
): { nextPages: LessonPrintPage[]; removedEmptyNext: boolean } {
  const nextPageObj = pages.find((p) => p.id === nextPageId);
  const hasFloatingOnNext = Boolean(nextPageObj?.floatingItems && nextPageObj.floatingItems.length > 0);
  const shouldRemoveNext = pullResult.nextIsEmpty && !hasFloatingOnNext;
  const rootId = nextPageObj?.parentPageId;

  let nextPages = pages
    .filter((p) => !(shouldRemoveNext && p.id === nextPageId))
    .map((p) => {
      if (p.id === currentPageId) {
        return { ...p, html: pullResult.updatedCurrentHtml, updatedAt: Date.now() };
      }
      if (!shouldRemoveNext && p.id === nextPageId) {
        return {
          ...p,
          html: pullResult.remainingNextHtml || '<p><br /></p>',
          updatedAt: Date.now(),
        };
      }
      return p;
    });

  if (shouldRemoveNext && rootId) {
    const rootPage = nextPages.find((p) => p.id === rootId);
    const baseTitle =
      rootPage?.title.replace(/\s*\(ទំព័រត\s*\d+\)\s*$/i, '').trim() || 'ទំព័រ Print';
    let seq = 2;
    nextPages = nextPages.map((p) => {
      if (p.parentPageId !== rootId) return p;
      const updated = {
        ...p,
        continuationIndex: seq,
        title: `${baseTitle} (ទំព័រត ${seq})`,
      };
      seq += 1;
      return updated;
    });
  }

  return { nextPages, removedEmptyNext: shouldRemoveNext };
}

/**
 * Creates a hidden 1:1 exact-geometry measurement sheet matching PrintDocPageRenderer
 * and PrintDocEditor so downstream pages (Page 2 -> Page 3 -> Page 4...) can be
 * cascaded atomically in a single pass with zero flicker — just like Google Docs!
 */
function mountOffscreenMeasureEditor(page: LessonPrintPage): {
  editorEl: HTMLDivElement;
  cleanup: () => void;
} {
  const dims = getPageDimensions(page.template, page.orientation);
  const { outerFrameStyle, hasDoubleInner, innerBorderStyle } = getPageInnerBorderProps(page);
  const hasFrame = page.borderStyle !== 'none';
  const frameOuterGapMm = hasFrame
    ? page.template === 'a4'
      ? 6
      : page.template === 'a5'
      ? 4.5
      : 3
    : 0;
  const innerPadTop = Math.max(2, page.marginTopMm - frameOuterGapMm);
  const innerPadRight = Math.max(2, page.marginRightMm - frameOuterGapMm);
  const innerPadBottom = Math.max(2, page.marginBottomMm - frameOuterGapMm);
  const innerPadLeft = Math.max(2, page.marginLeftMm - frameOuterGapMm);
  const columnsStyle = getPageContentColumnsStyle(page);

  const host = document.createElement('div');
  host.style.cssText =
    'position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none;z-index:-1;';

  const styleTag = document.createElement('style');
  styleTag.textContent = PRINT_DOC_CONTENT_CSS;
  host.appendChild(styleTag);

  const sheet = document.createElement('div');
  sheet.className = 'bsis-print-doc-sheet';
  sheet.style.width = `${dims.widthCm}cm`;
  sheet.style.height = `${dims.heightCm}cm`;
  sheet.style.fontFamily =
    page.fontFamily || "'Kantumruy Pro', 'Battambang', 'Inter', sans-serif";
  sheet.style.fontSize = `${page.fontSizePt || 11}pt`;
  sheet.style.lineHeight = String(page.lineHeight || 1.5);
  sheet.style.letterSpacing = page.letterSpacingPx ? `${page.letterSpacingPx}px` : 'normal';
  if (page.paragraphSpacingPt !== undefined) {
    sheet.style.setProperty('--bsis-para-gap', `${page.paragraphSpacingPt}pt`);
  }
  sheet.style.display = 'flex';
  sheet.style.flexDirection = 'column';
  sheet.style.overflow = 'hidden';
  sheet.style.position = 'relative';
  sheet.style.padding = hasFrame ? `${frameOuterGapMm}mm` : '0';

  const bodyArea = document.createElement('div');
  bodyArea.style.display = 'flex';
  bodyArea.style.flexDirection = 'column';
  bodyArea.style.flex = '1';
  bodyArea.style.minHeight = '0';
  bodyArea.style.width = '100%';
  bodyArea.style.height = '100%';
  bodyArea.style.paddingTop = `${innerPadTop}mm`;
  bodyArea.style.paddingRight = `${innerPadRight}mm`;
  bodyArea.style.paddingBottom = `${innerPadBottom}mm`;
  bodyArea.style.paddingLeft = `${innerPadLeft}mm`;
  bodyArea.style.overflow = 'hidden';

  const hasHeaderBand =
    (Boolean(page.showHeader) &&
      (Boolean(page.headerText && page.headerText.trim()) ||
        Boolean(page.headerImageUrl && page.headerImageUrl.trim()) ||
        (page.headerDividerStyle && page.headerDividerStyle !== 'none'))) ||
    (Boolean(page.showPageNumber) && Boolean(page.pageNumberPosition?.startsWith('header-')));

  if (hasHeaderBand) {
    const hdr = document.createElement('div');
    const hdrImgH = page.showHeader && page.headerImageUrl ? page.headerImageHeightMm || 8 : 0;
    hdr.style.cssText = `font-size:${page.headerFontSizePt ? `${page.headerFontSizePt}pt` : '0.78em'};min-height:${hdrImgH > 0 ? `${hdrImgH}mm` : 'auto'};border-bottom:0.75pt solid #cbd5e1;padding-bottom:1.3mm;margin-bottom:2.4mm;flex-shrink:0;`;
    hdr.textContent = page.headerText || (page.showPageNumber ? 'ទំព័រ 1 / 1' : ' ');
    bodyArea.appendChild(hdr);
  }

  const contentWrap = document.createElement('div');
  contentWrap.style.cssText =
    'flex:1;min-height:0;width:100%;position:relative;overflow:hidden;';

  const editorEl = document.createElement('div');
  editorEl.className = 'bsis-print-doc-content';
  editorEl.setAttribute('data-page-columns', String(page.pageColumns || 1));
  editorEl.style.position = 'absolute';
  editorEl.style.top = '0';
  editorEl.style.right = '0';
  editorEl.style.bottom = '0';
  editorEl.style.left = '0';
  editorEl.style.width = '100%';
  editorEl.style.height = '100%';
  editorEl.style.overflow = 'hidden';
  if (columnsStyle.columnCount) {
    editorEl.style.columnCount = String(columnsStyle.columnCount);
    editorEl.style.columnGap = String(columnsStyle.columnGap || '8mm');
    editorEl.style.columnRule = String(columnsStyle.columnRule || 'none');
    editorEl.style.columnFill = 'auto';
  }
  editorEl.innerHTML = page.html || '<p><br /></p>';
  contentWrap.appendChild(editorEl);
  bodyArea.appendChild(contentWrap);

  const hasFooterBand =
    (Boolean(page.showFooter) &&
      (Boolean(page.footerText && page.footerText.trim()) ||
        Boolean(page.footerImageUrl && page.footerImageUrl.trim()) ||
        (page.footerDividerStyle && page.footerDividerStyle !== 'none'))) ||
    (Boolean(page.showPageNumber) &&
      (!page.pageNumberPosition || page.pageNumberPosition.startsWith('footer-')));

  if (hasFooterBand) {
    const ftr = document.createElement('div');
    const ftrImgH = page.showFooter && page.footerImageUrl ? page.footerImageHeightMm || 7 : 0;
    ftr.style.cssText = `font-size:${page.footerFontSizePt ? `${page.footerFontSizePt}pt` : '0.76em'};min-height:${ftrImgH > 0 ? `${ftrImgH}mm` : 'auto'};border-top:0.75pt solid #cbd5e1;padding-top:1.3mm;margin-top:2.4mm;flex-shrink:0;text-align:center;`;
    ftr.textContent = page.footerText || (page.showPageNumber ? 'ទំព័រ 1 / 1' : ' ');
    bodyArea.appendChild(ftr);
  }

  if (hasFrame) {
    const outer = document.createElement('div');
    outer.style.cssText = 'flex:1;min-height:0;display:flex;flex-direction:column;width:100%;height:100%;';
    Object.assign(outer.style, outerFrameStyle);
    if (hasDoubleInner) {
      const inner = document.createElement('div');
      Object.assign(inner.style, innerBorderStyle);
      inner.appendChild(bodyArea);
      outer.appendChild(inner);
    } else {
      outer.appendChild(bodyArea);
    }
    sheet.appendChild(outer);
  } else {
    sheet.appendChild(bodyArea);
  }

  host.appendChild(sheet);
  document.body.appendChild(host);

  return {
    editorEl,
    cleanup: () => {
      if (host.parentNode) host.parentNode.removeChild(host);
    },
  };
}

export interface CascadeOverflowResult {
  nextPages: LessonPrintPage[];
  lastTargetPageId: string;
  lastTargetTitle: string;
  pagesCreated: number;
  changed: boolean;
}

/**
 * Cascades downward overflow from `startPageId` across Page 2 -> Page 3 -> Page 4...
 * in ONE atomic pass (just like Google Docs!) so pasting 5 pages of text or editing
 * Page 1 never strands overflow hidden off-screen on Page 2.
 */
export function cascadeDownwardOverflow(
  pages: LessonPrintPage[],
  startPageId: string,
  maxSteps = 25
): CascadeOverflowResult {
  let workingPages = pages;
  let currentId = startPageId;
  let lastTargetPageId = startPageId;
  let lastTargetTitle = '';
  let pagesCreated = 0;
  let changed = false;

  for (let step = 0; step < maxSteps; step++) {
    const page = workingPages.find((p) => p.id === currentId);
    if (!page || page.autoFlow === false) break;

    const { editorEl, cleanup } = mountOffscreenMeasureEditor(page);
    let split: OverflowSplitResult | null = null;
    try {
      split = extractOverflowFromEditor(editorEl);
    } finally {
      cleanup();
    }

    if (!split) break;

    const flowed = flowOverflowIntoNestedPage(
      workingPages,
      page.id,
      split.remainingHtml,
      split.overflowHtml
    );
    workingPages = flowed.nextPages;
    lastTargetPageId = flowed.targetPageId;
    lastTargetTitle = flowed.targetTitle;
    if (flowed.createdNew) pagesCreated += 1;
    changed = true;

    if (flowed.targetPageId === currentId) break;
    currentId = flowed.targetPageId;
  }

  return {
    nextPages: workingPages,
    lastTargetPageId,
    lastTargetTitle,
    pagesCreated,
    changed,
  };
}

/**
 * Cascades upward pull-back from `startPageId` through every subsequent linked
 * continuation page (Page 2 <- Page 3 <- Page 4...) removing emptied trailing pages.
 */
export function cascadeUpwardPullBack(
  pages: LessonPrintPage[],
  startPageId: string,
  maxSteps = 25
): { nextPages: LessonPrintPage[]; removedCount: number; changed: boolean } {
  let workingPages = pages;
  const startPage = workingPages.find((p) => p.id === startPageId);
  if (!startPage) return { nextPages: pages, removedCount: 0, changed: false };
  const rootId = startPage.parentPageId || startPage.id;

  let cursorId = startPageId;
  let removedCount = 0;
  let changed = false;

  for (let step = 0; step < maxSteps; step++) {
    const idx = workingPages.findIndex((p) => p.id === cursorId);
    if (idx === -1) break;
    const curr = workingPages[idx];
    const next = workingPages[idx + 1];
    if (!next || next.parentPageId !== rootId) break;

    if (isHtmlVisuallyEmpty(next.html)) {
      const applied = applyPullBackToPages(workingPages, curr.id, next.id, {
        pulledAny: true,
        updatedCurrentHtml: curr.html,
        remainingNextHtml: '',
        nextIsEmpty: true,
      });
      workingPages = applied.nextPages;
      if (applied.removedEmptyNext) {
        removedCount += 1;
        changed = true;
        continue;
      }
      cursorId = next.id;
      continue;
    }

    const { editorEl, cleanup } = mountOffscreenMeasureEditor(curr);
    let pulled: PullBackResult | null = null;
    try {
      pulled = pullBackContentFromNextPage(editorEl, next.html);
    } finally {
      cleanup();
    }

    if (pulled && pulled.pulledAny) {
      const applied = applyPullBackToPages(workingPages, curr.id, next.id, pulled);
      workingPages = applied.nextPages;
      changed = true;
      if (applied.removedEmptyNext) {
        removedCount += 1;
        // Stay on `cursorId` to see if the next page after the removed one can also pull up!
        continue;
      }
    }

    cursorId = next.id;
  }

  return { nextPages: workingPages, removedCount, changed };
}

/**
 * Returns true if the current caret is collapsed at the very start (offset 0)
 * of the first editable content inside `root`.
 */
export function isCaretAtVeryStart(root: HTMLElement | null): boolean {
  if (!root) return false;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return false;
  const r = sel.getRangeAt(0);
  if (!r.collapsed || !root.contains(r.startContainer)) return false;

  const probe = document.createRange();
  probe.setStart(root, 0);
  probe.setEnd(r.startContainer, r.startOffset);
  const beforeText = probe.toString().replace(/\u200B/g, '');
  if (beforeText.length > 0) return false;

  const frag = probe.cloneContents();
  if (frag.querySelector('img, table, hr')) return false;
  return true;
}

"use client";

import {
  LessonPrintPage,
  createContinuationPrintPage,
} from './printDocTypes';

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
 * Splits a single overflowing <p> or plain <div> containing text nodes at the exact
 * visual bottom boundary using binary search on DOM Range geometry.
 */
function splitLongTextBlock(block: HTMLElement, limitBottom: number): string | null {
  // Only split simple text-bearing blocks (not grids/tables/images)
  if (block.querySelector('table, img, [data-columns], [data-writing-lines]')) {
    return null;
  }
  const text = block.textContent || '';
  if (text.trim().length < 24) return null;

  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let n = walker.nextNode();
  while (n) {
    if (n.nodeValue && n.nodeValue.length > 0) textNodes.push(n as Text);
    n = walker.nextNode();
  }
  if (textNodes.length === 0) return null;

  // Flatten character indices across text nodes
  const totalLen = textNodes.reduce((sum, t) => sum + t.data.length, 0);
  if (totalLen < 20) return null;

  const resolvePos = (globalIdx: number): { node: Text; offset: number } => {
    let acc = 0;
    for (const t of textNodes) {
      if (globalIdx <= acc + t.data.length) {
        return { node: t, offset: Math.max(0, globalIdx - acc) };
      }
      acc += t.data.length;
    }
    const last = textNodes[textNodes.length - 1];
    return { node: last, offset: last.data.length };
  };

  // Binary search last character index whose rect bottom <= limitBottom
  let lo = 1;
  let hi = totalLen - 1;
  let best = 0;
  const probe = document.createRange();

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const pos = resolvePos(mid);
    try {
      probe.setStart(block, 0);
      probe.setEnd(pos.node, pos.offset);
      const rect = probe.getBoundingClientRect();
      if (rect.bottom <= limitBottom) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    } catch {
      break;
    }
  }

  if (best < 4 || best >= totalLen - 2) return null;

  // Snap backward slightly to nearest space / Khmer punctuation when possible
  let splitIdx = best;
  const fullText = textNodes.map((t) => t.data).join('');
  const searchFloor = Math.max(4, best - 24);
  for (let i = best; i >= searchFloor; i--) {
    const ch = fullText[i];
    if (ch === ' ' || ch === '\u200B' || ch === '។' || ch === '៖' || ch === '.' || ch === ',') {
      splitIdx = i + 1;
      break;
    }
  }

  const splitPos = resolvePos(splitIdx);
  const extractRange = document.createRange();
  extractRange.setStart(splitPos.node, splitPos.offset);
  extractRange.setEndAfter(block.lastChild || splitPos.node);

  const extractedFrag = extractRange.extractContents();
  const wrapper = document.createElement(block.tagName.toLowerCase());
  if (block.getAttribute('style')) {
    wrapper.setAttribute('style', block.getAttribute('style') || '');
  }
  wrapper.appendChild(extractedFrag);

  const overflowText = (wrapper.textContent || '').trim();
  if (!overflowText) return null;

  return wrapper.outerHTML;
}

/**
 * Splits overflowing trailing rows from a <table> into a clean continuation <table>
 * keeping at least 1 data row on the current page.
 */
function splitOverflowingTable(table: HTMLTableElement, limitBottom: number): string | null {
  const allRows = Array.from(table.rows);
  if (allRows.length < 3) return null;

  let splitRowIdx = -1;
  for (let i = 1; i < allRows.length; i++) {
    const rect = allRows[i].getBoundingClientRect();
    if (rect.bottom > limitBottom) {
      splitRowIdx = i;
      break;
    }
  }
  if (splitRowIdx <= 0) return null;
  // Don't split if it would leave only a header with 0 body rows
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

  // Clone thead if present so continuation table keeps column headers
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
 * Detects whether the editable paper container has vertically overflowed its physical
 * page bounds and cleanly extracts the overflowing trailing content so it can flow
 * automatically onto a linked continuation page of the exact same template & size.
 */
export function extractOverflowFromEditor(
  editorEl: HTMLElement | null
): OverflowSplitResult | null {
  if (!editorEl) return null;
  if (editorEl.clientHeight < 40) return null;
  if (editorEl.scrollHeight <= editorEl.clientHeight + 3) return null;

  const containerRect = editorEl.getBoundingClientRect();
  const limitBottom = containerRect.bottom - 1;

  // Normalize stray top-level text nodes into <p> only if needed
  const children = Array.from(editorEl.childNodes).filter((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      return Boolean(node.nodeValue && node.nodeValue.trim().length > 0);
    }
    return node.nodeType === Node.ELEMENT_NODE;
  });

  if (children.length === 0) return null;

  // Find the first child node extending beyond the visible paper bottom
  let firstOverflowIdx = -1;
  for (let i = 0; i < children.length; i++) {
    const node = children[i];
    let bottom = 0;
    if (node.nodeType === Node.ELEMENT_NODE) {
      bottom = (node as HTMLElement).getBoundingClientRect().bottom;
    } else {
      const r = document.createRange();
      r.selectNodeContents(node);
      bottom = r.getBoundingClientRect().bottom;
    }
    if (bottom > limitBottom) {
      firstOverflowIdx = i;
      break;
    }
  }

  if (firstOverflowIdx === -1) return null;

  const overflowParts: string[] = [];

  // If the first overflowing child is index 0 (single giant block/table), try splitting INSIDE it!
  if (firstOverflowIdx === 0) {
    const firstNode = children[0];
    if (firstNode.nodeType === Node.ELEMENT_NODE) {
      const el = firstNode as HTMLElement;
      let innerOverflow: string | null = null;
      if (el.tagName === 'TABLE') {
        innerOverflow = splitOverflowingTable(el as HTMLTableElement, limitBottom);
      } else {
        innerOverflow = splitLongTextBlock(el, limitBottom);
      }
      if (!innerOverflow) {
        // Indivisible single block (e.g. a single large image) — do not split infinitely
        return null;
      }
      overflowParts.push(innerOverflow);
      // Also pull any subsequent children after index 0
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
      return null;
    }
  } else {
    // Check if the overflowing element at firstOverflowIdx itself partially fits (table or long text)
    const targetNode = children[firstOverflowIdx];
    let splitInside = false;
    if (targetNode.nodeType === Node.ELEMENT_NODE) {
      const el = targetNode as HTMLElement;
      const elRect = el.getBoundingClientRect();
      // Only split inside if top of element is comfortably above limitBottom
      if (elRect.top < limitBottom - 24) {
        let partial: string | null = null;
        if (el.tagName === 'TABLE') {
          partial = splitOverflowingTable(el as HTMLTableElement, limitBottom);
        } else if (el.tagName === 'P' || (el.tagName === 'DIV' && !el.hasAttribute('data-columns'))) {
          partial = splitLongTextBlock(el, limitBottom);
        }
        if (partial) {
          overflowParts.push(partial);
          splitInside = true;
        }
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
 * same template & dimensions — automatically creating one if it does not yet exist.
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

  // Build updated list with currentPage's trimmed remainingHtml
  const nextPages = pages.map((p) =>
    p.id === currentPageId ? { ...p, html: remainingHtml, updatedAt: Date.now() } : p
  );

  // Check if the immediate next page in the list is already a linked nested continuation of rootId
  const nextSibling = nextPages[currentIdx + 1];
  if (nextSibling && nextSibling.parentPageId === rootId) {
    const existingClean =
      nextSibling.html.replace(/^<p><br\s*\/?><\/p>$/i, '').trim();
    const mergedHtml = existingClean ? `${overflowHtml}${existingClean}` : overflowHtml;
    nextPages[currentIdx + 1] = {
      ...nextSibling,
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

  // Otherwise, create a new linked nested continuation page right after currentPage
  const existingChildrenCount = nextPages.filter((p) => p.parentPageId === rootId).length;
  const continuationIndex = existingChildrenCount + 2;
  const newChild = createContinuationPrintPage(
    rootPage,
    rootId,
    continuationIndex,
    overflowHtml
  );
  // Keep exact currentPage template/dimensions in sync
  newChild.template = currentPage.template;
  newChild.orientation = currentPage.orientation;

  nextPages.splice(currentIdx + 1, 0, newChild);

  return {
    nextPages,
    targetPageId: newChild.id,
    targetTitle: newChild.title,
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
 * (unlike `scrollHeight`, which is clamped to >= `clientHeight` by browsers).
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
 * deleting lines/rows or reducing line-height/font-size/margins frees vertical space.
 * Uses exact DOM `getBoundingClientRect()` geometry (works accurately at every zoom).
 */
export function pullBackContentFromNextPage(
  editorEl: HTMLElement | null,
  nextPageHtml: string
): PullBackResult | null {
  if (!editorEl || !nextPageHtml) return null;
  if (editorEl.clientHeight < 40) return null;
  // Do not attempt pull-back if current page is currently overflowing
  if (editorEl.scrollHeight > editorEl.clientHeight + 1) return null;
  if (isHtmlVisuallyEmpty(nextPageHtml)) return null;

  const containerBottom = editorEl.getBoundingClientRect().bottom;
  const currentUsedBottom = getUsedContentBottom(editorEl);
  const freeSpacePx = containerBottom - currentUsedBottom;
  // Require at least a small visible gap at the bottom before pulling content upward
  if (freeSpacePx < 4) return null;

  // Hysteresis check: pulled content must stay cleanly inside containerBottom - 1.5px
  // and must NOT cause scrollHeight to exceed clientHeight
  const fitsCleanly = () => {
    if (editorEl.scrollHeight > editorEl.clientHeight + 1) return false;
    const usedBottom = getUsedContentBottom(editorEl);
    return usedBottom <= editorEl.getBoundingClientRect().bottom - 1.5;
  };

  // Save current caret selection so pulling at the bottom never jumps the user's cursor
  const sel = window.getSelection();
  const savedRange =
    sel && sel.rangeCount > 0 && editorEl.contains(sel.getRangeAt(0).commonAncestorContainer)
      ? sel.getRangeAt(0).cloneRange()
      : null;

  const temp = document.createElement('div');
  temp.innerHTML = nextPageHtml;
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
    // Whole node didn't fit — remove test clone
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

        // If all body rows were pulled, drop the empty table from queue
        const remainingRows = Array.from(srcBody.children).filter((el) => el.tagName === 'TR');
        if (remainingRows.length === 0) {
          queue.shift();
          continue;
        }
      }
      break;
    }

    // Partial pull-back for simple text block (<p> / plain <div>):
    // Supports <br>-separated lines AND Khmer/English space-or-chunk word wrapping!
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

      // Case 2: Single continuous paragraph (including Khmer text with or without spaces)
      const fullText = (srcBlock.textContent || '').trim();
      if (fullText.length >= 6) {
        let tokens = fullText.match(/[^\s\u200B]+[\s\u200B]*/g) || [fullText];
        // Khmer paragraphs often have few spaces; fall back to fine 6-char segments so partial lines pull cleanly!
        if (tokens.length < 3 && fullText.length >= 12) {
          tokens = fullText.match(/.{1,6}/g) || [fullText];
        }
        if (tokens.length >= 2) {
          const probeEl = document.createElement(srcBlock.tagName.toLowerCase());
          if (srcBlock.getAttribute('style')) {
            probeEl.setAttribute('style', srcBlock.getAttribute('style') || '');
          }
          editorEl.appendChild(probeEl);

          let lo = 1;
          let hi = tokens.length - 1;
          let bestCount = 0;

          while (lo <= hi) {
            const mid = Math.floor((lo + hi) / 2);
            probeEl.textContent = tokens.slice(0, mid).join('').trimEnd();
            if (fitsCleanly()) {
              bestCount = mid;
              lo = mid + 1;
            } else {
              hi = mid - 1;
            }
          }

          if (bestCount > 0) {
            probeEl.textContent = tokens.slice(0, bestCount).join('').trimEnd();
            const restText = tokens.slice(bestCount).join('').trimStart();
            if (restText) {
              srcBlock.textContent = restText;
            } else {
              queue.shift();
            }
            pulledAny = true;
          } else {
            editorEl.removeChild(probeEl);
          }
        }
      }
    }

    break;
  }

  // Restore saved caret position smoothly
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

  // Renumber remaining nested continuation pages cleanly (2, 3, ...)
  if (shouldRemoveNext && rootId) {
    let seq = 2;
    nextPages = nextPages.map((p) => {
      if (p.parentPageId !== rootId) return p;
      const baseTitle = p.title.replace(/\s*\(ទំព័រត\s*\d+\)\s*$/i, '').trim() || 'ទំព័រ Print';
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

  // Ensure no images/tables exist before caret
  const frag = probe.cloneContents();
  if (frag.querySelector('img, table, hr')) return false;
  return true;
}


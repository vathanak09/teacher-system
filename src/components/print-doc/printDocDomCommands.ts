"use client";

export type TableInsertPreset = 'grid' | 'header' | 'striped' | 'borderless';
export type TableBorderMode = 'all' | 'outer' | 'horizontal' | 'dashed' | 'borderless';
export type TablePaddingPreset = 'compact' | 'normal' | 'relaxed';
export type ColumnsBlockPreset = '2_equal' | '2_60_40' | '2_40_60' | '3_equal' | '2_boxed' | '3_boxed';
export type CalloutPreset = 'info' | 'note' | 'success' | 'question';
export type ImageAlignMode = 'left' | 'center' | 'right' | 'float-left' | 'float-right' | 'inline';

export interface ActiveTableContext {
  cell: HTMLTableCellElement;
  row: HTMLTableRowElement;
  table: HTMLTableElement;
}

export function isNodeInside(root: HTMLElement | null, node: Node | null): boolean {
  if (!root || !node) return false;
  return root === node || root.contains(node);
}

export function isRangeValidInRoot(root: HTMLElement | null, range: Range | null): boolean {
  if (!root || !range) return false;
  try {
    return (
      range.startContainer.isConnected &&
      range.endContainer.isConnected &&
      isNodeInside(root, range.startContainer) &&
      isNodeInside(root, range.endContainer) &&
      isNodeInside(root, range.commonAncestorContainer)
    );
  } catch {
    return false;
  }
}

/**
 * Resolves the best active Range inside `root`.
 * Critical for mobile browsers: prioritizes a non-collapsed range (either live or saved)
 * over a collapsed caret created when tapping a toolbar button blurs/refocuses contentEditable.
 */
export function getActiveRange(root: HTMLElement | null, fallbackRange: Range | null): Range | null {
  if (!root) return null;
  let liveRange: Range | null = null;
  const sel = typeof window !== 'undefined' ? window.getSelection() : null;
  if (sel && sel.rangeCount > 0) {
    const r = sel.getRangeAt(0);
    if (isRangeValidInRoot(root, r)) {
      liveRange = r;
    }
  }
  const validFallback = isRangeValidInRoot(root, fallbackRange) ? fallbackRange : null;

  // 1. Live non-collapsed selection inside editor
  if (liveRange && !liveRange.collapsed) return liveRange;
  // 2. Saved non-collapsed selection (mobile tap blurred editor / collapsed caret)
  if (validFallback && !validFallback.collapsed) return validFallback;
  // 3. Live collapsed caret
  if (liveRange) return liveRange;
  // 4. Saved collapsed caret
  if (validFallback) return validFallback;
  return null;
}

export function restoreRange(range: Range | null) {
  if (!range) return;
  const sel = typeof window !== 'undefined' ? window.getSelection() : null;
  if (!sel) return;
  try {
    sel.removeAllRanges();
    sel.addRange(range);
  } catch {
    // ignore stale range
  }
}

function getSelectedTextNodes(root: HTMLElement, range: Range): Text[] {
  const nodes: Text[] = [];
  if (range.collapsed) return nodes;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const text = node as Text;
      const len = text.data.length;
      if (len === 0) return NodeFilter.FILTER_REJECT;
      try {
        if (!range.intersectsNode(text)) return NodeFilter.FILTER_REJECT;
        if (text === range.startContainer && range.startOffset >= len) {
          return NodeFilter.FILTER_REJECT;
        }
        if (text === range.endContainer && range.endOffset <= 0) {
          return NodeFilter.FILTER_REJECT;
        }
        const startCmp = range.comparePoint(text, 0);
        const endCmp = range.comparePoint(text, len);
        if (startCmp > 0 || endCmp < 0) return NodeFilter.FILTER_REJECT;
        // Exclude adjacent text nodes touching only the boundary with 0 selected chars
        if (startCmp === 0 && range.comparePoint(text, 1) > 0) {
          return NodeFilter.FILTER_REJECT;
        }
        if (endCmp === 0 && range.comparePoint(text, len - 1) < 0) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      } catch {
        return NodeFilter.FILTER_REJECT;
      }
    },
  });
  let current = walker.nextNode();
  while (current) {
    nodes.push(current as Text);
    current = walker.nextNode();
  }
  return nodes;
}

export type InlineStylePatch = Partial<
  Record<
    | 'fontSize'
    | 'fontFamily'
    | 'color'
    | 'backgroundColor'
    | 'letterSpacing'
    | 'wordSpacing'
    | 'fontWeight'
    | 'fontStyle'
    | 'textDecoration'
    | 'textDecorationLine'
    | 'verticalAlign',
    string
  >
>;

/**
 * Applies arbitrary inline CSS property (exact pt font-size, font-family, color,
 * background-color highlight, letter-spacing, bold, italic, underline, etc.) cleanly across
 * any selection — including selections spanning multiple paragraphs or table cells,
 * and works reliably on mobile browsers even after toolbar taps blur contentEditable!
 */
export function applyInlineStyleToSelection(
  root: HTMLElement,
  fallbackRange: Range | null,
  styles: InlineStylePatch
): Range | null {
  // Resolve & clone BEFORE touching focus so mobile browsers never clobber the selection
  const resolved = getActiveRange(root, fallbackRange);
  if (!resolved) return null;
  const range = resolved.cloneRange();

  if (range.collapsed) {
    root.focus({ preventScroll: true });
    restoreRange(range);
    const span = document.createElement('span');
    Object.entries(styles).forEach(([k, v]) => {
      if (v !== undefined) (span.style as any)[k] = v;
    });
    const zwsp = document.createTextNode('\u200B');
    span.appendChild(zwsp);
    range.insertNode(span);
    const nextRange = document.createRange();
    nextRange.setStart(zwsp, 1);
    nextRange.setEnd(zwsp, 1);
    restoreRange(nextRange);
    return nextRange;
  }

  // Extract boundary offsets before splitting
  const startContainer = range.startContainer;
  const startOffset = range.startOffset;
  const endContainer = range.endContainer;
  const endOffset = range.endOffset;

  const textNodes = getSelectedTextNodes(root, range);
  if (textNodes.length === 0) return range;

  let firstSpan: HTMLElement | null = null;
  let lastSpan: HTMLElement | null = null;

  for (const textNode of textNodes) {
    let targetNode = textNode;
    let sliceStart = 0;
    let sliceEnd = targetNode.data.length;

    if (targetNode === startContainer) {
      sliceStart = startOffset;
    }
    if (targetNode === endContainer) {
      sliceEnd = endOffset;
    }

    if (sliceStart >= sliceEnd) continue;

    // Split off trailing unselected part first so offsets stay valid
    if (sliceEnd < targetNode.data.length) {
      targetNode.splitText(sliceEnd);
    }
    if (sliceStart > 0) {
      targetNode = targetNode.splitText(sliceStart);
    }

    const parent = targetNode.parentElement;
    // Reuse existing single-child inline <span> to avoid deep nested spans
    if (
      parent &&
      parent.tagName === 'SPAN' &&
      parent.childNodes.length === 1 &&
      parent !== root
    ) {
      Object.entries(styles).forEach(([k, v]) => {
        if (v !== undefined) (parent.style as any)[k] = v;
      });
      if (!firstSpan) firstSpan = parent;
      lastSpan = parent;
    } else {
      const span = document.createElement('span');
      Object.entries(styles).forEach(([k, v]) => {
        if (v !== undefined) (span.style as any)[k] = v;
      });
      targetNode.parentNode?.insertBefore(span, targetNode);
      span.appendChild(targetNode);
      if (!firstSpan) firstSpan = span;
      lastSpan = span;
    }
  }

  if (firstSpan && lastSpan) {
    const newRange = document.createRange();
    newRange.setStartBefore(firstSpan);
    newRange.setEndAfter(lastSpan);
    restoreRange(newRange);
    return newRange;
  }

  return range;
}

export type InlineToggleFormat =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strikeThrough'
  | 'subscript'
  | 'superscript';

function hasAncestorTagInRoot(root: HTMLElement, node: Node | null, tags: Set<string>): HTMLElement | null {
  let curr: Node | null = node;
  while (curr && curr !== root) {
    if (curr.nodeType === Node.ELEMENT_NODE) {
      const el = curr as HTMLElement;
      if (tags.has(el.tagName)) return el;
    }
    curr = curr.parentNode;
  }
  return null;
}

function getEffectiveDecorationLines(root: HTMLElement, node: Node): Set<string> {
  const lines = new Set<string>();
  let curr: Node | null = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
  while (curr && curr !== root) {
    if (curr.nodeType === Node.ELEMENT_NODE) {
      const el = curr as HTMLElement;
      if (el.tagName === 'U') lines.add('underline');
      if (el.tagName === 'S' || el.tagName === 'STRIKE' || el.tagName === 'DEL') {
        lines.add('line-through');
      }
      const inlineDec = (el.style.textDecorationLine || el.style.textDecoration || '').toLowerCase();
      if (inlineDec.includes('underline')) lines.add('underline');
      if (inlineDec.includes('line-through')) lines.add('line-through');
      const cs = window.getComputedStyle(el);
      const compDec = (cs.textDecorationLine || '').toLowerCase();
      if (compDec.includes('underline')) lines.add('underline');
      if (compDec.includes('line-through')) lines.add('line-through');
    }
    curr = curr.parentNode;
  }
  return lines;
}

function unwrapElementPreservingChildren(el: HTMLElement) {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) {
    parent.insertBefore(el.firstChild, el);
  }
  parent.removeChild(el);
}

/**
 * Mobile-bulletproof inline format toggle (Bold, Italic, Underline, Strike, Sub, Super).
 * Uses direct DOM styling for selected text so it NEVER fails when mobile browsers
 * blur contentEditable or ignore execCommand after touch interactions.
 */
export function toggleInlineFormatOnSelection(
  root: HTMLElement,
  fallbackRange: Range | null,
  format: InlineToggleFormat
): Range | null {
  const resolved = getActiveRange(root, fallbackRange);
  if (!resolved) return null;
  const range = resolved.cloneRange();

  if (range.collapsed) {
    root.focus({ preventScroll: true });
    restoreRange(range);
    document.execCommand(format, false);
    const after = getActiveRange(root, range);
    return after ? after.cloneRange() : range;
  }

  const textNodes = getSelectedTextNodes(root, range);
  if (textNodes.length === 0) {
    root.focus({ preventScroll: true });
    restoreRange(range);
    document.execCommand(format, false);
    const after = getActiveRange(root, range);
    return after ? after.cloneRange() : range;
  }

  if (format === 'bold') {
    const allBold = textNodes.every((tn) => {
      const el = tn.parentElement;
      if (!el) return false;
      const fw = window.getComputedStyle(el).fontWeight;
      return fw === 'bold' || Number(fw) >= 600;
    });
    return applyInlineStyleToSelection(root, range, { fontWeight: allBold ? '400' : '700' });
  }

  if (format === 'italic') {
    const allItalic = textNodes.every((tn) => {
      const el = tn.parentElement;
      if (!el) return false;
      const fs = window.getComputedStyle(el).fontStyle;
      return fs === 'italic' || fs === 'oblique';
    });
    return applyInlineStyleToSelection(root, range, { fontStyle: allItalic ? 'normal' : 'italic' });
  }

  if (format === 'underline' || format === 'strikeThrough') {
    const targetToken = format === 'underline' ? 'underline' : 'line-through';
    const otherToken = format === 'underline' ? 'line-through' : 'underline';
    const tagSet = format === 'underline' ? new Set(['U']) : new Set(['S', 'STRIKE', 'DEL']);

    const allHaveTarget = textNodes.every((tn) =>
      getEffectiveDecorationLines(root, tn).has(targetToken)
    );
    const anyHasOther = textNodes.some((tn) =>
      getEffectiveDecorationLines(root, tn).has(otherToken)
    );

    if (allHaveTarget) {
      // Check if an ancestor <u>/<s>/<strike> wraps the selection; if so, unwrap via execCommand first
      const hasSemanticTag = textNodes.some((tn) => Boolean(hasAncestorTagInRoot(root, tn, tagSet)));
      if (hasSemanticTag) {
        root.focus({ preventScroll: true });
        restoreRange(range);
        document.execCommand(format, false);
        const afterExec = getActiveRange(root, range);
        const activeAfter = afterExec ? afterExec.cloneRange() : range;
        // Also clear inline textDecorationLine on any spans inside
        return applyInlineStyleToSelection(root, activeAfter, {
          textDecoration: anyHasOther ? otherToken : 'none',
          textDecorationLine: anyHasOther ? otherToken : 'none',
        });
      }
      return applyInlineStyleToSelection(root, range, {
        textDecoration: anyHasOther ? otherToken : 'none',
        textDecorationLine: anyHasOther ? otherToken : 'none',
      });
    } else {
      const nextVal = anyHasOther ? 'underline line-through' : targetToken;
      return applyInlineStyleToSelection(root, range, {
        textDecoration: nextVal,
        textDecorationLine: nextVal,
      });
    }
  }

  if (format === 'subscript' || format === 'superscript') {
    const targetAlign = format === 'subscript' ? 'sub' : 'super';
    const tagSet = format === 'subscript' ? new Set(['SUB']) : new Set(['SUP']);
    const allActive = textNodes.every((tn) => {
      if (hasAncestorTagInRoot(root, tn, tagSet)) return true;
      const el = tn.parentElement;
      if (!el) return false;
      return window.getComputedStyle(el).verticalAlign === targetAlign;
    });
    if (allActive) {
      const hasTag = textNodes.some((tn) => Boolean(hasAncestorTagInRoot(root, tn, tagSet)));
      if (hasTag) {
        root.focus({ preventScroll: true });
        restoreRange(range);
        document.execCommand(format, false);
      }
      return applyInlineStyleToSelection(root, getActiveRange(root, range) || range, {
        verticalAlign: 'baseline',
        fontSize: 'inherit',
      });
    }
    return applyInlineStyleToSelection(root, range, {
      verticalAlign: targetAlign,
      fontSize: '0.75em',
    });
  }

  return range;
}

const INLINE_FORMAT_TAGS = new Set([
  'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL', 'SUB', 'SUP', 'FONT', 'MARK',
]);

/**
 * Strips all inline formatting (bold, italic, underline, colors, font-size, font-family,
 * letter-spacing, highlights, semantic tags) cleanly on both mobile and desktop.
 */
export function clearInlineFormattingOnSelection(
  root: HTMLElement,
  fallbackRange: Range | null
): Range | null {
  const resolved = getActiveRange(root, fallbackRange);
  if (!resolved) return null;
  const range = resolved.cloneRange();

  if (range.collapsed) {
    root.focus({ preventScroll: true });
    restoreRange(range);
    document.execCommand('removeFormat', false);
    const after = getActiveRange(root, range);
    return after ? after.cloneRange() : range;
  }

  // First try native removeFormat for semantic tags like <b>/<i>/<u>
  root.focus({ preventScroll: true });
  restoreRange(range);
  try {
    document.execCommand('removeFormat', false);
  } catch {
    // proceed with DOM cleanup
  }

  const cleanRange = (getActiveRange(root, range) || range).cloneRange();
  const textNodes = getSelectedTextNodes(root, cleanRange);
  if (textNodes.length === 0) return cleanRange;

  const startContainer = cleanRange.startContainer;
  const startOffset = cleanRange.startOffset;
  const endContainer = cleanRange.endContainer;
  const endOffset = cleanRange.endOffset;

  let firstNode: Node | null = null;
  let lastNode: Node | null = null;

  for (const textNode of textNodes) {
    let targetNode = textNode;
    let sliceStart = 0;
    let sliceEnd = targetNode.data.length;
    if (targetNode === startContainer) sliceStart = startOffset;
    if (targetNode === endContainer) sliceEnd = endOffset;
    if (sliceStart >= sliceEnd) continue;

    if (sliceEnd < targetNode.data.length) targetNode.splitText(sliceEnd);
    if (sliceStart > 0) targetNode = targetNode.splitText(sliceStart);

    // Strip inline styles or unwrap single-child formatting ancestors inside root
    let parent = targetNode.parentElement;
    while (
      parent &&
      parent !== root &&
      (parent.tagName === 'SPAN' || INLINE_FORMAT_TAGS.has(parent.tagName))
    ) {
      if (parent.childNodes.length === 1) {
        const grandParent = parent.parentElement;
        unwrapElementPreservingChildren(parent);
        parent = grandParent;
      } else {
        parent.style.fontWeight = '';
        parent.style.fontStyle = '';
        parent.style.textDecoration = '';
        parent.style.textDecorationLine = '';
        parent.style.color = '';
        parent.style.backgroundColor = '';
        parent.style.fontSize = '';
        parent.style.fontFamily = '';
        parent.style.letterSpacing = '';
        parent.style.verticalAlign = '';
        break;
      }
    }

    if (!firstNode) firstNode = targetNode;
    lastNode = targetNode;
  }

  if (firstNode && lastNode) {
    const newRange = document.createRange();
    newRange.setStartBefore(firstNode);
    newRange.setEndAfter(lastNode);
    restoreRange(newRange);
    return newRange;
  }

  return cleanRange;
}

const BLOCK_TAG_NAMES = new Set([
  'P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'TD', 'TH',
]);

function findClosestBlock(root: HTMLElement, node: Node | null): HTMLElement | null {
  let curr: Node | null = node;
  while (curr && curr !== root) {
    if (curr.nodeType === Node.ELEMENT_NODE) {
      const el = curr as HTMLElement;
      if (BLOCK_TAG_NAMES.has(el.tagName) && !el.hasAttribute('data-columns')) {
        return el;
      }
    }
    curr = curr.parentNode;
  }
  return null;
}

const REPLACEABLE_HEADING_BLOCKS = new Set([
  'P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE',
]);

function collectTargetBlocks(root: HTMLElement, range: Range): HTMLElement[] {
  const blocks = new Set<HTMLElement>();
  const startBlock = findClosestBlock(root, range.startContainer);
  const endBlock = findClosestBlock(root, range.endContainer);
  if (startBlock) blocks.add(startBlock);
  if (endBlock) blocks.add(endBlock);

  if (!range.collapsed) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
      acceptNode(node) {
        const el = node as HTMLElement;
        if (!BLOCK_TAG_NAMES.has(el.tagName) || el.hasAttribute('data-columns')) {
          return NodeFilter.FILTER_SKIP;
        }
        try {
          if (range.intersectsNode(el)) return NodeFilter.FILTER_ACCEPT;
        } catch {
          return NodeFilter.FILTER_SKIP;
        }
        return NodeFilter.FILTER_SKIP;
      },
    });
    let curr = walker.nextNode();
    while (curr) {
      blocks.add(curr as HTMLElement);
      curr = walker.nextNode();
    }
  }

  // Filter out outer ancestor blocks if a more specific inner block (e.g. TD or inner P) is already included
  const list = Array.from(blocks);
  const leafBlocks = list.filter(
    (b) => !list.some((other) => other !== b && b.contains(other))
  );

  // If text sits directly inside `root` with no block wrapper (common after Ctrl+A delete on mobile),
  // wrap the contiguous inline children in a <p> so block styling always works.
  if (leafBlocks.length === 0 && root.childNodes.length > 0) {
    const p = document.createElement('p');
    const directChildren = Array.from(root.childNodes);
    const hasOnlyInline = directChildren.every(
      (n) =>
        n.nodeType === Node.TEXT_NODE ||
        (n.nodeType === Node.ELEMENT_NODE && !BLOCK_TAG_NAMES.has((n as HTMLElement).tagName))
    );
    if (hasOnlyInline) {
      directChildren.forEach((n) => p.appendChild(n));
      root.appendChild(p);
      return [p];
    }
  }

  return leafBlocks;
}

export function applyBlockStyleToSelection(
  root: HTMLElement,
  fallbackRange: Range | null,
  styles: Partial<Record<'lineHeight' | 'marginBottom' | 'marginTop' | 'letterSpacing' | 'wordSpacing' | 'textAlign' | 'paddingLeft', string>>
): Range | null {
  const resolved = getActiveRange(root, fallbackRange);
  if (!resolved) return null;
  const range = resolved.cloneRange();

  const blocks = collectTargetBlocks(root, range);
  if (blocks.length === 0) {
    return null;
  }

  blocks.forEach((blk) => {
    Object.entries(styles).forEach(([k, v]) => {
      if (v !== undefined) (blk.style as any)[k] = v;
    });
  });

  if (isRangeValidInRoot(root, range)) {
    restoreRange(range);
    return range;
  }
  const fallback = document.createRange();
  fallback.selectNodeContents(blocks[blocks.length - 1]);
  restoreRange(fallback);
  return fallback;
}

export function applyAlignmentToSelection(
  root: HTMLElement,
  fallbackRange: Range | null,
  align: 'left' | 'center' | 'right' | 'justify'
): Range | null {
  const res = applyBlockStyleToSelection(root, fallbackRange, { textAlign: align });
  if (res) return res;
  const resolved = getActiveRange(root, fallbackRange)?.cloneRange() ?? null;
  root.focus({ preventScroll: true });
  if (resolved) restoreRange(resolved);
  const cmdMap = {
    left: 'justifyLeft',
    center: 'justifyCenter',
    right: 'justifyRight',
    justify: 'justifyFull',
  };
  document.execCommand(cmdMap[align], false);
  const after = getActiveRange(root, resolved);
  return after ? after.cloneRange() : resolved;
}

export function applyIndentToSelection(
  root: HTMLElement,
  fallbackRange: Range | null,
  direction: 'indent' | 'outdent'
): Range | null {
  const resolved = getActiveRange(root, fallbackRange);
  if (!resolved) return null;
  const range = resolved.cloneRange();
  const blocks = collectTargetBlocks(root, range);

  // Inside list items, try native execCommand first
  const hasListItem = blocks.some((b) => b.tagName === 'LI');
  if (hasListItem) {
    const beforeHtml = root.innerHTML;
    root.focus({ preventScroll: true });
    restoreRange(range);
    document.execCommand(direction, false);
    if (root.innerHTML !== beforeHtml) {
      const after = getActiveRange(root, range);
      return after ? after.cloneRange() : range;
    }
  }

  // Pure-DOM indent/outdent on blocks (100% reliable on mobile)
  blocks.forEach((blk) => {
    const currentPx = parseFloat(window.getComputedStyle(blk).paddingLeft) || 0;
    const currentPt = Math.round((currentPx * 72) / 96);
    const nextPt = direction === 'indent' ? Math.min(144, currentPt + 18) : Math.max(0, currentPt - 18);
    blk.style.paddingLeft = nextPt > 0 ? `${nextPt}pt` : '';
  });

  if (isRangeValidInRoot(root, range)) {
    restoreRange(range);
    return range;
  }
  return null;
}

export function toggleListOnSelection(
  root: HTMLElement,
  fallbackRange: Range | null,
  listType: 'ul' | 'ol'
): Range | null {
  const resolved = getActiveRange(root, fallbackRange);
  if (!resolved) return null;
  const range = resolved.cloneRange();
  const beforeHtml = root.innerHTML;

  // Attempt native command first with pre-cloned range restored after focus
  root.focus({ preventScroll: true });
  restoreRange(range);
  try {
    document.execCommand(listType === 'ul' ? 'insertUnorderedList' : 'insertOrderedList', false);
  } catch {
    // fallback below
  }
  if (root.innerHTML !== beforeHtml) {
    const after = getActiveRange(root, range);
    return after ? after.cloneRange() : range;
  }

  // Pure-DOM fallback if mobile browser ignored execCommand
  const blocks = collectTargetBlocks(root, range);
  if (blocks.length === 0) return range;

  const firstList = blocks[0].tagName === 'LI' ? blocks[0].parentElement : null;
  if (firstList && firstList.tagName.toLowerCase() === listType) {
    // Unwrap list items back to <p>
    const frag = document.createDocumentFragment();
    let lastP: HTMLElement | null = null;
    Array.from(firstList.children).forEach((li) => {
      const p = document.createElement('p');
      while (li.firstChild) p.appendChild(li.firstChild);
      frag.appendChild(p);
      lastP = p;
    });
    firstList.parentNode?.replaceChild(frag, firstList);
    if (lastP) {
      const nr = document.createRange();
      nr.selectNodeContents(lastP);
      restoreRange(nr);
      return nr;
    }
    return null;
  }

  // Wrap selected blocks into a new <ul> or <ol>
  const listEl = document.createElement(listType);
  const firstBlock = blocks[0];
  firstBlock.parentNode?.insertBefore(listEl, firstBlock);
  let lastLi: HTMLElement | null = null;
  blocks.forEach((blk) => {
    const li = document.createElement('li');
    while (blk.firstChild) li.appendChild(blk.firstChild);
    if (!li.firstChild) li.innerHTML = '<br />';
    listEl.appendChild(li);
    blk.remove();
    lastLi = li;
  });
  if (lastLi) {
    const nr = document.createRange();
    nr.selectNodeContents(listEl);
    restoreRange(nr);
    return nr;
  }
  return null;
}

export function insertHtmlAtCaret(
  root: HTMLElement,
  fallbackRange: Range | null,
  html: string
): Range | null {
  // Resolve & clone BEFORE calling focus() so mobile selection isn't reset
  let range = getActiveRange(root, fallbackRange)?.cloneRange() ?? null;
  root.focus({ preventScroll: true });
  if (!range) {
    range = document.createRange();
    range.selectNodeContents(root);
    range.collapse(false);
  }
  restoreRange(range);

  range.deleteContents();
  const temp = document.createElement('div');
  temp.innerHTML = html;
  const frag = document.createDocumentFragment();
  let lastNode: Node | null = null;
  while (temp.firstChild) {
    lastNode = frag.appendChild(temp.firstChild);
  }
  range.insertNode(frag);

  if (lastNode) {
    const nextRange = document.createRange();
    nextRange.setStartAfter(lastNode);
    nextRange.collapse(true);
    restoreRange(nextRange);
    return nextRange;
  }
  return range;
}

export function applyHeadingFormat(
  root: HTMLElement,
  fallbackRange: Range | null,
  styleKey: 'p' | 'title' | 'subtitle' | 'h1' | 'h2' | 'h3' | 'h4' | 'blockquote'
): Range | null {
  // Resolve & clone BEFORE mutating DOM so native mobile <select> blur never loses selection
  const resolved = getActiveRange(root, fallbackRange);
  if (!resolved) return null;
  const range = resolved.cloneRange();
  const wasCollapsed = range.collapsed;

  const targetTag =
    styleKey === 'title' ? 'h1' : styleKey === 'subtitle' ? 'p' : styleKey;

  const blocks = collectTargetBlocks(root, range);
  if (blocks.length === 0) {
    root.focus({ preventScroll: true });
    restoreRange(range);
    document.execCommand('formatBlock', false, targetTag);
    return getActiveRange(root, range)?.cloneRange() ?? range;
  }

  const converted: HTMLElement[] = [];
  for (const blk of blocks) {
    if (REPLACEABLE_HEADING_BLOCKS.has(blk.tagName) && blk !== root) {
      const replacement = document.createElement(targetTag);
      if (blk.style.textAlign) replacement.style.textAlign = blk.style.textAlign;
      if (blk.style.lineHeight) replacement.style.lineHeight = blk.style.lineHeight;
      if (blk.style.paddingLeft) replacement.style.paddingLeft = blk.style.paddingLeft;
      while (blk.firstChild) {
        replacement.appendChild(blk.firstChild);
      }
      if (!replacement.firstChild) replacement.innerHTML = '<br />';
      blk.parentNode?.replaceChild(replacement, blk);
      converted.push(replacement);
    } else {
      converted.push(blk);
    }
  }

  if (styleKey === 'title') {
    converted.forEach((el) => {
      el.style.lineHeight = '1.25';
      el.style.marginBottom = '6pt';
      el.style.fontSize = '22pt';
      el.style.fontWeight = '800';
    });
  } else if (styleKey === 'subtitle') {
    converted.forEach((el) => {
      el.style.fontSize = '14pt';
      el.style.color = '#475569';
      el.style.fontWeight = '500';
    });
  } else if (styleKey === 'p') {
    // Reset explicit title/subtitle inline overrides when switching back to Normal
    converted.forEach((el) => {
      el.style.fontSize = '';
      el.style.fontWeight = '';
      el.style.color = '';
      el.style.marginBottom = '';
    });
  }

  if (converted.length > 0) {
    const newRange = document.createRange();
    if (wasCollapsed) {
      newRange.selectNodeContents(converted[converted.length - 1]);
      newRange.collapse(false);
    } else {
      newRange.setStart(converted[0], 0);
      newRange.setEnd(converted[converted.length - 1], converted[converted.length - 1].childNodes.length);
    }
    restoreRange(newRange);
    return newRange;
  }

  return range;
}

export function getActiveTableContext(
  root: HTMLElement | null,
  fallbackRange: Range | null
): ActiveTableContext | null {
  if (!root) return null;
  const range = getActiveRange(root, fallbackRange);
  if (!range) return null;
  let curr: Node | null = range.startContainer;
  let cell: HTMLTableCellElement | null = null;
  let row: HTMLTableRowElement | null = null;
  let table: HTMLTableElement | null = null;

  while (curr && curr !== root) {
    if (curr.nodeType === Node.ELEMENT_NODE) {
      const el = curr as HTMLElement;
      if (!cell && (el.tagName === 'TD' || el.tagName === 'TH')) {
        cell = el as HTMLTableCellElement;
      } else if (!row && el.tagName === 'TR') {
        row = el as HTMLTableRowElement;
      } else if (!table && el.tagName === 'TABLE') {
        table = el as HTMLTableElement;
        break;
      }
    }
    curr = curr.parentNode;
  }

  if (cell && row && table) {
    return { cell, row, table };
  }
  return null;
}

export function buildTableHtml(
  rows: number,
  cols: number,
  preset: TableInsertPreset = 'header'
): string {
  const safeRows = Math.max(1, Math.min(30, rows));
  const safeCols = Math.max(1, Math.min(12, cols));
  const colWidthPct = (100 / safeCols).toFixed(2);
  const isBorderless = preset === 'borderless';
  const cellBorder = isBorderless ? 'border: none;' : 'border: 1px solid #475569;';
  const cellPad = isBorderless ? 'padding: 4px 6px;' : 'padding: 5px 8px;';

  const rowHtmls: string[] = [];
  for (let r = 0; r < safeRows; r++) {
    const isHeaderRow = r === 0 && (preset === 'header' || preset === 'striped');
    const isStripedRow = preset === 'striped' && r > 0 && r % 2 === 0;
    const cells: string[] = [];
    for (let c = 0; c < safeCols; c++) {
      const bg = isHeaderRow
        ? 'background-color: #e2e8f0; font-weight: 700;'
        : isStripedRow
        ? 'background-color: #f8fafc;'
        : '';
      const tag = isHeaderRow ? 'th' : 'td';
      const label = isHeaderRow ? `ក្បាល ${c + 1}` : '<br />';
      cells.push(
        `<${tag} style="${cellBorder} ${cellPad} width: ${colWidthPct}%; text-align: left; ${bg}">${label}</${tag}>`
      );
    }
    rowHtmls.push(`<tr>${cells.join('')}</tr>`);
  }

  const attr = isBorderless ? ' data-table-style="borderless"' : '';
  return `<table${attr} style="width: 100%; border-collapse: collapse; margin: 6pt 0;"><tbody>${rowHtmls.join('')}</tbody></table><p><br /></p>`;
}

function getRowVisualColCount(row: HTMLTableRowElement): number {
  let total = 0;
  Array.from(row.cells).forEach((c) => {
    total += c.colSpan || 1;
  });
  return Math.max(1, total);
}

function cloneCellShell(refCell: HTMLTableCellElement, asTd = true): HTMLTableCellElement {
  const created = document.createElement(asTd ? 'td' : refCell.tagName.toLowerCase()) as HTMLTableCellElement;
  created.style.border = refCell.style.border || '1px solid #475569';
  created.style.padding = refCell.style.padding || '5px 8px';
  created.style.textAlign = refCell.style.textAlign || 'left';
  created.style.verticalAlign = refCell.style.verticalAlign || 'top';
  created.innerHTML = '<br />';
  return created;
}

export function addTableRow(ctx: ActiveTableContext, position: 'above' | 'below') {
  const { cell, row } = ctx;
  const colCount = getRowVisualColCount(row);
  const newRow = document.createElement('tr');
  for (let i = 0; i < colCount; i++) {
    newRow.appendChild(cloneCellShell(cell, true));
  }
  if (position === 'above') {
    row.parentNode?.insertBefore(newRow, row);
  } else {
    row.parentNode?.insertBefore(newRow, row.nextSibling);
  }
}

export function addTableColumn(ctx: ActiveTableContext, position: 'left' | 'right') {
  const { cell, table } = ctx;
  const targetColIdx = cell.cellIndex;
  const rows = Array.from(table.rows);
  rows.forEach((tr) => {
    const refCell = tr.cells[Math.min(targetColIdx, tr.cells.length - 1)] || cell;
    const isHeader = refCell.tagName === 'TH';
    const created = cloneCellShell(refCell, !isHeader);
    if (isHeader) {
      created.style.backgroundColor = refCell.style.backgroundColor || '#e2e8f0';
      created.style.fontWeight = '700';
      created.textContent = 'ក្បាលថ្មី';
    }
    const insertIdx = position === 'left' ? targetColIdx : targetColIdx + 1;
    if (insertIdx >= tr.cells.length) {
      tr.appendChild(created);
    } else {
      tr.insertBefore(created, tr.cells[insertIdx]);
    }
  });
}

export function deleteTableRow(ctx: ActiveTableContext) {
  const { row, table } = ctx;
  if (table.rows.length <= 1) {
    table.remove();
  } else {
    row.remove();
  }
}

export function deleteTableColumn(ctx: ActiveTableContext) {
  const { cell, table } = ctx;
  const idx = cell.cellIndex;
  const rows = Array.from(table.rows);
  const maxCols = Math.max(...rows.map((r) => r.cells.length));
  if (maxCols <= 1) {
    table.remove();
    return;
  }
  rows.forEach((tr) => {
    if (tr.cells[idx]) {
      tr.cells[idx].remove();
    }
  });
}

export function mergeTableCellRight(ctx: ActiveTableContext): boolean {
  const { cell } = ctx;
  const next = cell.nextElementSibling as HTMLTableCellElement | null;
  if (!next || (next.tagName !== 'TD' && next.tagName !== 'TH')) return false;
  if ((cell.rowSpan || 1) !== (next.rowSpan || 1)) return false;
  const nextText = next.innerHTML.replace(/^<br\s*\/?>$/i, '').trim();
  if (nextText) {
    const curClean = cell.innerHTML.replace(/^<br\s*\/?>$/i, '').trim();
    cell.innerHTML = curClean ? `${curClean} ${nextText}` : nextText;
  }
  cell.colSpan = (cell.colSpan || 1) + (next.colSpan || 1);
  next.remove();
  return true;
}

export function mergeTableCellDown(ctx: ActiveTableContext): boolean {
  const { cell, row, table } = ctx;
  const rowIdx = row.rowIndex;
  const span = cell.rowSpan || 1;
  const targetRow = table.rows[rowIdx + span];
  if (!targetRow) return false;
  const below = targetRow.cells[cell.cellIndex] as HTMLTableCellElement | undefined;
  if (!below) return false;
  if ((below.colSpan || 1) !== (cell.colSpan || 1)) return false;

  const belowText = below.innerHTML.replace(/^<br\s*\/?>$/i, '').trim();
  if (belowText) {
    const curClean = cell.innerHTML.replace(/^<br\s*\/?>$/i, '').trim();
    cell.innerHTML = curClean ? `${curClean}<br />${belowText}` : belowText;
  }
  cell.rowSpan = span + (below.rowSpan || 1);
  below.remove();
  return true;
}

export function splitTableCell(ctx: ActiveTableContext): boolean {
  const { cell, row, table } = ctx;
  const cSpan = cell.colSpan || 1;
  const rSpan = cell.rowSpan || 1;
  if (cSpan <= 1 && rSpan <= 1) return false;

  cell.colSpan = 1;
  cell.rowSpan = 1;

  for (let c = 1; c < cSpan; c++) {
    row.insertBefore(cloneCellShell(cell, cell.tagName === 'TD'), cell.nextSibling);
  }

  for (let r = 1; r < rSpan; r++) {
    const tr = table.rows[row.rowIndex + r];
    if (!tr) continue;
    for (let c = 0; c < cSpan; c++) {
      const refIdx = Math.min(cell.cellIndex + c, tr.cells.length);
      const created = cloneCellShell(cell, true);
      if (refIdx >= tr.cells.length) tr.appendChild(created);
      else tr.insertBefore(created, tr.cells[refIdx]);
    }
  }
  return true;
}

export function applyTableBorders(
  table: HTMLTableElement,
  mode: TableBorderMode,
  borderColor = '#475569',
  borderWidthPx = 1
) {
  const w = `${Math.max(0.5, borderWidthPx)}px`;
  if (mode === 'borderless') {
    table.setAttribute('data-table-style', 'borderless');
    table.style.border = 'none';
    Array.from(table.querySelectorAll('td, th')).forEach((el) => {
      const c = el as HTMLTableCellElement;
      c.style.border = 'none';
    });
    return;
  }

  table.removeAttribute('data-table-style');
  const styleLine = mode === 'dashed' ? `${w} dashed ${borderColor}` : `${w} solid ${borderColor}`;

  if (mode === 'outer') {
    table.style.border = styleLine;
    Array.from(table.querySelectorAll('td, th')).forEach((el) => {
      (el as HTMLTableCellElement).style.border = 'none';
    });
  } else if (mode === 'horizontal') {
    table.style.border = 'none';
    Array.from(table.querySelectorAll('td, th')).forEach((el) => {
      const c = el as HTMLTableCellElement;
      c.style.border = 'none';
      c.style.borderTop = styleLine;
      c.style.borderBottom = styleLine;
    });
  } else {
    table.style.border = 'none';
    Array.from(table.querySelectorAll('td, th')).forEach((el) => {
      (el as HTMLTableCellElement).style.border = styleLine;
    });
  }
}

export function applyTablePadding(table: HTMLTableElement, preset: TablePaddingPreset) {
  const pad =
    preset === 'compact' ? '2px 5px' : preset === 'relaxed' ? '8px 12px' : '5px 8px';
  Array.from(table.querySelectorAll('td, th')).forEach((el) => {
    (el as HTMLTableCellElement).style.padding = pad;
  });
}

export function applyTableZebraStriping(table: HTMLTableElement, enable: boolean) {
  Array.from(table.rows).forEach((tr, idx) => {
    if (idx === 0) return;
    Array.from(tr.cells).forEach((c) => {
      c.style.backgroundColor = enable && idx % 2 === 0 ? '#f1f5f9' : '';
    });
  });
}

export function toggleTableHeaderRow(table: HTMLTableElement) {
  const firstRow = table.rows[0];
  if (!firstRow) return;
  const isAlreadyHeader =
    firstRow.cells[0]?.style.fontWeight === '700' ||
    firstRow.cells[0]?.tagName === 'TH';
  Array.from(firstRow.cells).forEach((c) => {
    if (isAlreadyHeader) {
      c.style.backgroundColor = '';
      c.style.fontWeight = '400';
      c.style.color = '';
    } else {
      c.style.backgroundColor = '#e2e8f0';
      c.style.fontWeight = '700';
      c.style.color = '#0f172a';
    }
  });
}

export function equalizeTableColumns(table: HTMLTableElement) {
  const firstRow = table.rows[0];
  if (!firstRow || firstRow.cells.length === 0) return;
  const pct = `${(100 / firstRow.cells.length).toFixed(2)}%`;
  Array.from(table.rows).forEach((tr) => {
    Array.from(tr.cells).forEach((c) => {
      if ((c.colSpan || 1) === 1) c.style.width = pct;
    });
  });
}

export function buildColumnsBlockHtml(preset: ColumnsBlockPreset): string {
  const boxStyle =
    'border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 9px; background-color: #f8fafc;';
  const plainStyle = 'padding: 2px 4px;';

  if (preset === '2_equal') {
    return `<div data-columns="2" style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 6pt 0;"><div style="${plainStyle}"><p>ជួរឈរទី ១...</p></div><div style="${plainStyle}"><p>ជួរឈរទី ២...</p></div></div><p><br /></p>`;
  }
  if (preset === '2_60_40') {
    return `<div data-columns="2" style="display: grid; grid-template-columns: 3fr 2fr; gap: 10px; margin: 6pt 0;"><div style="${plainStyle}"><p>ផ្នែកធំ (60%)...</p></div><div style="${plainStyle}"><p>ផ្នែកតូច (40%)...</p></div></div><p><br /></p>`;
  }
  if (preset === '2_40_60') {
    return `<div data-columns="2" style="display: grid; grid-template-columns: 2fr 3fr; gap: 10px; margin: 6pt 0;"><div style="${plainStyle}"><p>ផ្នែកតូច (40%)...</p></div><div style="${plainStyle}"><p>ផ្នែកធំ (60%)...</p></div></div><p><br /></p>`;
  }
  if (preset === '3_equal') {
    return `<div data-columns="3" style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin: 6pt 0;"><div style="${plainStyle}"><p>ជួរឈរទី ១...</p></div><div style="${plainStyle}"><p>ជួរឈរទី ២...</p></div><div style="${plainStyle}"><p>ជួរឈរទី ៣...</p></div></div><p><br /></p>`;
  }
  if (preset === '2_boxed') {
    return `<div data-columns="2" style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 6pt 0;"><div style="${boxStyle}"><p><strong>ផ្នែកទី ១</strong></p><p>សរសេរខ្លឹមសារទីនេះ...</p></div><div style="${boxStyle}"><p><strong>ផ្នែកទី ២</strong></p><p>សរសេរខ្លឹមសារទីនេះ...</p></div></div><p><br /></p>`;
  }
  return `<div data-columns="3" style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin: 6pt 0;"><div style="${boxStyle}"><p><strong>ផ្នែកទី ១</strong></p><p>ខ្លឹមសារ...</p></div><div style="${boxStyle}"><p><strong>ផ្នែកទី ២</strong></p><p>ខ្លឹមសារ...</p></div><div style="${boxStyle}"><p><strong>ផ្នែកទី ៣</strong></p><p>ខ្លឹមសារ...</p></div></div><p><br /></p>`;
}

export function buildCalloutHtml(preset: CalloutPreset): string {
  const map: Record<CalloutPreset, { bg: string; border: string; titleColor: string; title: string }> = {
    info: { bg: '#eff6ff', border: '#2563eb', titleColor: '#1d4ed8', title: 'ចំណាំសំខាន់ (Note)' },
    note: { bg: '#fffbeb', border: '#d97706', titleColor: '#b45309', title: 'សំគាល់ / គន្លឹះ (Tip)' },
    success: { bg: '#ecfdf5', border: '#059669', titleColor: '#047857', title: 'ឧទាហរណ៍ (Example)' },
    question: { bg: '#f5f3ff', border: '#7c3aed', titleColor: '#6d28d9', title: 'សំណួរអនុវត្តន៍ (Exercise)' },
  };
  const cfg = map[preset];
  return `<div data-callout="${preset}" style="border: 1px solid ${cfg.border}; border-left: 4px solid ${cfg.border}; background-color: ${cfg.bg}; border-radius: 6px; padding: 6pt 10pt; margin: 6pt 0;"><p style="margin: 0 0 3pt 0; font-weight: 700; color: ${cfg.titleColor};">${cfg.title}</p><p style="margin: 0;">សរសេរខ្លឹមសារនៅទីនេះ...</p></div><p><br /></p>`;
}

export function buildWritingLinesHtml(count: number, style: 'dotted' | 'solid' = 'dotted'): string {
  const safe = Math.max(1, Math.min(20, count));
  const lineCss = style === 'dotted' ? '1px dotted #64748b' : '1px solid #94a3b8';
  const rows = Array.from({ length: safe })
    .map(() => `<div style="border-bottom: ${lineCss}; height: 22pt; width: 100%;"></div>`)
    .join('');
  return `<div data-writing-lines="${safe}" style="margin: 4pt 0 8pt 0;">${rows}</div><p><br /></p>`;
}

export function applyImageStyle(
  img: HTMLImageElement,
  patch: {
    widthPct?: number;
    align?: ImageAlignMode;
    borderRadiusPx?: number;
    bordered?: boolean;
  }
) {
  if (patch.widthPct !== undefined) {
    img.style.width = `${Math.max(10, Math.min(100, patch.widthPct))}%`;
    img.style.height = 'auto';
  }
  if (patch.align !== undefined) {
    img.style.float = 'none';
    if (patch.align === 'inline') {
      img.style.display = 'inline-block';
      img.style.margin = '2pt 4pt';
      img.style.verticalAlign = 'middle';
    } else if (patch.align === 'left') {
      img.style.display = 'block';
      img.style.margin = '6pt auto 6pt 0';
    } else if (patch.align === 'center') {
      img.style.display = 'block';
      img.style.margin = '6pt auto';
    } else if (patch.align === 'right') {
      img.style.display = 'block';
      img.style.margin = '6pt 0 6pt auto';
    } else if (patch.align === 'float-left') {
      img.style.display = 'block';
      img.style.float = 'left';
      img.style.margin = '2pt 10pt 6pt 0';
    } else if (patch.align === 'float-right') {
      img.style.display = 'block';
      img.style.float = 'right';
      img.style.margin = '2pt 0 6pt 10pt';
    }
  }
  if (patch.borderRadiusPx !== undefined) {
    img.style.borderRadius = patch.borderRadiusPx >= 50 ? '50%' : `${patch.borderRadiusPx}px`;
  }
  if (patch.bordered !== undefined) {
    img.style.border = patch.bordered ? '1.5px solid #cbd5e1' : 'none';
    img.style.padding = patch.bordered ? '2px' : '0';
    img.style.backgroundColor = patch.bordered ? '#ffffff' : 'transparent';
  }
}

export const DOC_TEXT_COLORS = [
  '#000000', '#0f172a', '#334155', '#64748b', '#94a3b8', '#ffffff',
  '#991b1b', '#dc2626', '#ea580c', '#d97706', '#ca8a04', '#65a30d',
  '#15803d', '#047857', '#0f766e', '#0369a1', '#1d4ed8', '#1e3a8a',
  '#4338ca', '#6d28d9', '#7e22ce', '#a21caf', '#be185d', '#9f1239',
];

export const DOC_HIGHLIGHT_COLORS = [
  'transparent', '#fef08a', '#fde047', '#fed7aa', '#fecaca', '#fbcfe8',
  '#e9d5ff', '#ddd6fe', '#bfdbfe', '#bae6fd', '#a7f3d0', '#bbf7d0',
  '#d9f99d', '#e2e8f0', '#f1f5f9', '#dcfce7', '#ffedd5', '#fee2e2',
];

export const DOC_FONT_SIZES_PT = [
  3, 3.5, 4, 4.5, 5, 5.5, 6, 7, 8, 9, 10, 10.5, 11, 12, 13, 14, 16, 18, 20, 22, 24, 28, 32, 36, 48, 60, 72,
];

export const DOC_LINE_HEIGHTS = [0.85, 1.0, 1.15, 1.3, 1.5, 1.75, 2.0, 2.5, 3.0];

export const DOC_LETTER_SPACINGS_PX = [-1, -0.5, 0, 0.5, 1, 1.5, 2, 3, 4, 6];

export const DOC_SPECIAL_SYMBOLS = [
  '៖', '។', 'ៗ', '«', '»', '៛', '□', '■', '○', '△', '•', '◦',
  '→', '←', '↔', '⇒', '×', '÷', '±', '≈', '≠', '≤', '≥', '∞',
  '°', '½', '¼', '¾', '²', '³', '√', 'π', '●', '◆', '▲', '§',
];

export interface FormatBrushStyle {
  fontFamily?: string;
  fontSizePt?: number;
  color?: string;
  backgroundColor?: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  letterSpacing?: string;
  textAlign?: 'left' | 'center' | 'right' | 'justify';
}

function isTransparentCssBg(bg: string): boolean {
  const s = String(bg || '').replace(/\s+/g, '').toLowerCase();
  return !s || s === 'transparent' || s === 'rgba(0,0,0,0)' || s === 'initial' || s === 'inherit';
}

/**
 * Captures complete character & alignment formatting from the active selection/caret
 * inside `root` (MS Word Format Painter).
 */
export function captureFormatBrushFromSelection(
  root: HTMLElement | null,
  fallbackRange: Range | null
): FormatBrushStyle | null {
  if (!root || typeof window === 'undefined') return null;
  const resolved = getActiveRange(root, fallbackRange);
  let targetEl: HTMLElement | null = null;

  if (resolved) {
    let node: Node | null = resolved.startContainer;
    if (node.nodeType === Node.ELEMENT_NODE && resolved.startOffset < node.childNodes.length) {
      const child = node.childNodes[resolved.startOffset];
      if (child) node = child;
    }
    targetEl = node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement;
  }

  if (!targetEl || !isNodeInside(root, targetEl)) {
    targetEl = (root.firstElementChild as HTMLElement) || root;
  }

  const cs = window.getComputedStyle(targetEl);
  const pxSize = parseFloat(cs.fontSize);
  const fontSizePt = Number.isFinite(pxSize) && pxSize > 0 ? Number((pxSize * 0.75).toFixed(1)) : undefined;

  // Walk up inside root to detect any highlight backgroundColor on inline spans
  let bg = '';
  let walk: HTMLElement | null = targetEl;
  while (walk && walk !== root) {
    const wCs = window.getComputedStyle(walk);
    if (!isTransparentCssBg(wCs.backgroundColor)) {
      // Ignore table/callout containers; capture highlight spans or highlighted text
      if (walk.tagName === 'SPAN' || walk.tagName === 'MARK' || walk.style.backgroundColor) {
        bg = wCs.backgroundColor;
        break;
      }
    }
    walk = walk.parentElement;
  }

  const fwNum = Number(cs.fontWeight);
  const bold = cs.fontWeight === 'bold' || (Number.isFinite(fwNum) && fwNum >= 600);
  const italic = cs.fontStyle === 'italic' || cs.fontStyle === 'oblique';
  const dec = `${cs.textDecorationLine || ''} ${cs.textDecoration || ''}`.toLowerCase();
  const underline = dec.includes('underline');
  const strike = dec.includes('line-through');

  const block = findClosestBlock(root, targetEl);
  let textAlign: FormatBrushStyle['textAlign'];
  if (block) {
    const bAlign = window.getComputedStyle(block).textAlign;
    if (bAlign === 'left' || bAlign === 'center' || bAlign === 'right' || bAlign === 'justify') {
      textAlign = bAlign;
    }
  }

  return {
    fontFamily: cs.fontFamily || undefined,
    fontSizePt,
    color: cs.color || undefined,
    backgroundColor: bg || 'transparent',
    bold,
    italic,
    underline,
    strike,
    letterSpacing: cs.letterSpacing && cs.letterSpacing !== 'normal' ? cs.letterSpacing : 'normal',
    textAlign,
  };
}

/**
 * Expands a collapsed caret inside a word to the surrounding word boundary (just like
 * single-clicking a word with MS Word's Format Painter!).
 */
function expandRangeToWordIfCollapsed(root: HTMLElement, range: Range): Range {
  if (!range.collapsed) return range;
  const node = range.startContainer;
  if (node.nodeType !== Node.TEXT_NODE) return range;
  const text = (node as Text).data || '';
  if (!text.trim()) return range;

  const isBoundary = (ch: string) => /[\s\u200B.,;:!?()[\]{}"'«»។៖/]/.test(ch);
  let start = Math.min(range.startOffset, text.length);
  let end = start;
  while (start > 0 && !isBoundary(text[start - 1])) start -= 1;
  while (end < text.length && !isBoundary(text[end])) end += 1;

  if (end > start) {
    const expanded = document.createRange();
    expanded.setStart(node, start);
    expanded.setEnd(node, end);
    return expanded;
  }
  return range;
}

/**
 * Applies captured MS Word Format Brush styling onto the active selection (or clicked word),
 * preserving clean DOM structure and optionally applying block alignment when whole block is selected.
 */
export function applyFormatBrushToSelection(
  root: HTMLElement,
  fallbackRange: Range | null,
  brush: FormatBrushStyle
): Range | null {
  const resolved = getActiveRange(root, fallbackRange);
  if (!resolved) return null;

  const targetRange = expandRangeToWordIfCollapsed(root, resolved.cloneRange());
  if (targetRange.collapsed) return targetRange;

  // Check whether selection covers the entire containing block (to also paint alignment cleanly)
  const startBlock = findClosestBlock(root, targetRange.startContainer);
  const endBlock = findClosestBlock(root, targetRange.endContainer);
  const coversMultipleBlocks = Boolean(startBlock && endBlock && startBlock !== endBlock);
  const coversFullSingleBlock = Boolean(
    startBlock &&
      startBlock === endBlock &&
      targetRange.toString().trim().length >= Math.max(1, (startBlock.textContent || '').trim().length - 1)
  );

  // Strip conflicting semantic tags first, then apply exact inline CSS styles cleanly
  const cleanedRange = clearInlineFormattingOnSelection(root, targetRange) || targetRange;

  const decParts: string[] = [];
  if (brush.underline) decParts.push('underline');
  if (brush.strike) decParts.push('line-through');

  const patch: InlineStylePatch = {
    fontWeight: brush.bold ? '700' : '400',
    fontStyle: brush.italic ? 'italic' : 'normal',
    textDecoration: decParts.length > 0 ? decParts.join(' ') : 'none',
    backgroundColor: brush.backgroundColor || 'transparent',
    letterSpacing: brush.letterSpacing || 'normal',
  };
  if (brush.fontFamily) patch.fontFamily = brush.fontFamily;
  if (brush.fontSizePt) patch.fontSize = `${brush.fontSizePt}pt`;
  if (brush.color) patch.color = brush.color;

  const styledRange = applyInlineStyleToSelection(root, cleanedRange, patch);

  if (brush.textAlign && (coversMultipleBlocks || coversFullSingleBlock)) {
    applyAlignmentToSelection(root, styledRange || cleanedRange, brush.textAlign);
  }

  return styledRange;
}

/**
 * Total character length of all text nodes inside a print-doc content container.
 */
export function getContainerTextLength(root: HTMLElement): number {
  let total = 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    total += (node as Text).data.length;
    node = walker.nextNode();
  }
  return total;
}

/**
 * Converts a DOM (node, offset) point inside `root` into a deterministic character index.
 */
export function pointToCharOffset(root: HTMLElement, targetNode: Node, targetOffset: number): number {
  let count = 0;
  let found = false;

  const walk = (node: Node) => {
    if (found) return;
    if (node === targetNode && node.nodeType === Node.TEXT_NODE) {
      count += Math.max(0, Math.min(targetOffset, (node as Text).data.length));
      found = true;
      return;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      count += (node as Text).data.length;
      return;
    }
    const children = node.childNodes;
    for (let i = 0; i < children.length; i++) {
      if (node === targetNode && i === targetOffset) {
        found = true;
        return;
      }
      walk(children[i]);
      if (found) return;
    }
    if (node === targetNode) {
      found = true;
    }
  };

  walk(root);
  return count;
}

/**
 * Resolves a character offset pair [startChar, endChar] inside `root` back into a DOM Range.
 */
export function charOffsetsToRange(
  root: HTMLElement,
  startChar: number,
  endChar: number
): Range | null {
  const s = Math.max(0, startChar);
  const e = Math.max(s, endChar);

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let acc = 0;
  let startNode: Node | null = null;
  let startOffset = 0;
  let endNode: Node | null = null;
  let endOffset = 0;
  let lastTextNode: Text | null = null;

  let curr = walker.nextNode() as Text | null;
  while (curr) {
    const len = curr.data.length;
    lastTextNode = curr;
    if (!startNode) {
      if (acc + len > s || (s === e && acc + len >= s)) {
        startNode = curr;
        startOffset = Math.max(0, Math.min(len, s - acc));
      }
    }
    if (startNode && !endNode) {
      if (acc + len >= e) {
        endNode = curr;
        endOffset = Math.max(0, Math.min(len, e - acc));
        break;
      }
    }
    acc += len;
    curr = walker.nextNode() as Text | null;
  }

  const range = document.createRange();
  if (!lastTextNode) {
    range.selectNodeContents(root);
    if (s === e) range.collapse(true);
    return range;
  }

  if (!startNode) {
    startNode = lastTextNode;
    startOffset = lastTextNode.data.length;
  }
  if (!endNode) {
    endNode = lastTextNode;
    endOffset = lastTextNode.data.length;
  }

  try {
    range.setStart(startNode, startOffset);
    range.setEnd(endNode, endOffset);
    return range;
  } catch {
    return null;
  }
}

/**
 * Hit-tests a viewport (clientX, clientY) point against a page's content container
 * and returns a character offset, clamping gracefully to top/bottom margins.
 */
export function getCaretOffsetFromClientPoint(
  container: HTMLElement,
  clientX: number,
  clientY: number
): number | null {
  if (typeof document === 'undefined') return null;

  let hitNode: Node | null = null;
  let hitOffset = 0;

  const docAny = document as any;
  if (typeof docAny.caretPositionFromPoint === 'function') {
    const pos = docAny.caretPositionFromPoint(clientX, clientY);
    if (pos && pos.offsetNode) {
      hitNode = pos.offsetNode;
      hitOffset = pos.offset || 0;
    }
  } else if (typeof document.caretRangeFromPoint === 'function') {
    const r = document.caretRangeFromPoint(clientX, clientY);
    if (r) {
      hitNode = r.startContainer;
      hitOffset = r.startOffset;
    }
  }

  if (hitNode && container.contains(hitNode)) {
    return pointToCharOffset(container, hitNode, hitOffset);
  }

  const rect = container.getBoundingClientRect();
  if (clientY <= rect.top + 8) return 0;
  if (clientY >= rect.bottom - 8) return getContainerTextLength(container);
  return clientY < rect.top + rect.height / 2 ? 0 : getContainerTextLength(container);
}

/**
 * Extracts serialized HTML and plain text covered by a character range inside a container.
 */
export function extractHtmlAndTextInCharRange(
  container: HTMLElement,
  startChar: number,
  endChar: number
): { html: string; text: string } {
  const range = charOffsetsToRange(container, startChar, endChar);
  if (!range || range.collapsed) return { html: '', text: '' };
  const text = range.toString();
  const wrapper = document.createElement('div');
  wrapper.appendChild(range.cloneContents());
  wrapper
    .querySelectorAll('[data-selected-img="true"], [data-active-cell="true"]')
    .forEach((el) => {
      el.removeAttribute('data-selected-img');
      el.removeAttribute('data-active-cell');
    });
  return { html: wrapper.innerHTML, text };
}

/**
 * Runs a DOM formatting/deletion mutation safely on an isolated editable clone attached
 * alongside `sourceContainer` so inherited page typography is preserved without touching
 * React-owned inactive page DOM trees.
 */
export function runDomMutationInSandbox(
  sourceContainer: HTMLElement,
  startChar: number,
  endChar: number,
  mutator: (sandboxRoot: HTMLElement, range: Range) => void
): string {
  const sandbox = document.createElement('div');
  sandbox.className = sourceContainer.className || 'bsis-print-doc-content';
  const colAttr = sourceContainer.getAttribute('data-page-columns');
  if (colAttr) sandbox.setAttribute('data-page-columns', colAttr);
  sandbox.contentEditable = 'true';
  sandbox.style.position = 'absolute';
  sandbox.style.left = '0px';
  sandbox.style.top = '0px';
  sandbox.style.width = `${Math.max(120, sourceContainer.clientWidth || 500)}px`;
  sandbox.style.opacity = '0';
  sandbox.style.zIndex = '-1';
  sandbox.style.pointerEvents = 'none';
  sandbox.innerHTML = sourceContainer.innerHTML;

  const hostParent = sourceContainer.parentElement || document.body;
  hostParent.appendChild(sandbox);

  try {
    const range = charOffsetsToRange(sandbox, startChar, endChar);
    if (range) {
      mutator(sandbox, range);
    }
    sandbox
      .querySelectorAll('[data-selected-img="true"], [data-active-cell="true"]')
      .forEach((el) => {
        el.removeAttribute('data-selected-img');
        el.removeAttribute('data-active-cell');
      });
    return sandbox.innerHTML;
  } finally {
    sandbox.remove();
  }
}

/**
 * Deletes the character slice [startChar, endChar] from a container's HTML using the sandbox.
 */
export function deleteCharRangeInContainer(
  sourceContainer: HTMLElement,
  startChar: number,
  endChar: number
): string {
  return runDomMutationInSandbox(sourceContainer, startChar, endChar, (sandbox, range) => {
    range.deleteContents();
    // Clean completely emptied text nodes/blocks cleanly
    if (!sandbox.textContent?.trim() && !sandbox.querySelector('img, table, hr')) {
      sandbox.innerHTML = '<p><br /></p>';
    }
  });
}

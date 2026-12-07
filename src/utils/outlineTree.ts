export interface OutlineTreeSourceItem {
  id: string;
  text: string;
  level: number; // 0 = Title, 1..6 = H1..H6
}

export interface OutlineTreeNode<T extends OutlineTreeSourceItem> {
  item: T;
  depth: number;
  parentId: string | null;
  children: OutlineTreeNode<T>[];
  descendantCount: number;
}

export interface VisibleOutlineRow<T extends OutlineTreeSourceItem> {
  item: T;
  depth: number;
  hasChildren: boolean;
  descendantCount: number;
  isCollapsed: boolean;
  isActive: boolean;
  hasActiveDescendant: boolean;
}

/**
 * Converts a flat heading list into a nested tree in document order using a monotonic level stack.
 */
export function buildOutlineTree<T extends OutlineTreeSourceItem>(
  items: T[]
): OutlineTreeNode<T>[] {
  if (!Array.isArray(items) || items.length === 0) return [];

  const roots: OutlineTreeNode<T>[] = [];
  const stack: OutlineTreeNode<T>[] = [];

  for (const item of items) {
    while (stack.length > 0 && stack[stack.length - 1].item.level >= item.level) {
      stack.pop();
    }

    const parent = stack.length > 0 ? stack[stack.length - 1] : null;
    const node: OutlineTreeNode<T> = {
      item,
      depth: parent ? parent.depth + 1 : 0,
      parentId: parent ? parent.item.id : null,
      children: [],
      descendantCount: 0,
    };

    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
    stack.push(node);
  }

  const countDescendants = (node: OutlineTreeNode<T>): number => {
    let total = 0;
    for (const child of node.children) {
      total += 1 + countDescendants(child);
    }
    node.descendantCount = total;
    return total;
  };

  for (const root of roots) {
    countDescendants(root);
  }

  return roots;
}

/**
 * Returns the IDs of all nodes that contain at least one nested child outline.
 */
export function collectAllParentOutlineIds<T extends OutlineTreeSourceItem>(
  roots: OutlineTreeNode<T>[]
): Set<string> {
  const result = new Set<string>();
  const visit = (node: OutlineTreeNode<T>) => {
    if (node.children.length > 0) {
      result.add(node.item.id);
      for (const child of node.children) {
        visit(child);
      }
    }
  };
  for (const root of roots) {
    visit(root);
  }
  return result;
}

/**
 * Smart default collapse state:
 * - Multiple top-level roots: collapse all parent headings so only top-level outlines show first.
 * - Single root (e.g. one Document Title/H1): keep that single root open and collapse inner parent headings.
 */
export function getDefaultCollapsedOutlineIds<T extends OutlineTreeSourceItem>(
  roots: OutlineTreeNode<T>[]
): Set<string> {
  if (!roots || roots.length === 0) return new Set<string>();

  if (roots.length === 1 && roots[0].children.length > 0) {
    const innerCollapsed = new Set<string>();
    const collectFromChildren = (node: OutlineTreeNode<T>) => {
      if (node.children.length > 0) {
        innerCollapsed.add(node.item.id);
        for (const child of node.children) {
          collectFromChildren(child);
        }
      }
    };
    for (const child of roots[0].children) {
      collectFromChildren(child);
    }
    return innerCollapsed;
  }

  return collectAllParentOutlineIds(roots);
}

/**
 * Immutable toggle helper for a Set of collapsed parent outline IDs.
 */
export function toggleOutlineCollapseId(prev: Set<string>, id: string): Set<string> {
  const next = new Set(prev);
  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  return next;
}

/**
 * Flattens visible nodes for rendering, honoring collapsed parents and revealing matches during search.
 */
export function flattenVisibleOutlineNodes<T extends OutlineTreeSourceItem>(
  roots: OutlineTreeNode<T>[],
  collapsedIds: Set<string>,
  activeId: string | null,
  searchQuery?: string
): VisibleOutlineRow<T>[] {
  if (!roots || roots.length === 0) return [];

  const trimmedQuery = String(searchQuery || '').trim().toLowerCase();
  if (trimmedQuery) {
    const matches: VisibleOutlineRow<T>[] = [];
    const searchVisit = (node: OutlineTreeNode<T>) => {
      if (node.item.text.toLowerCase().includes(trimmedQuery)) {
        matches.push({
          item: node.item,
          depth: node.depth,
          hasChildren: node.children.length > 0,
          descendantCount: node.descendantCount,
          isCollapsed: false,
          isActive: activeId !== null && node.item.id === activeId,
          hasActiveDescendant: false,
        });
      }
      for (const child of node.children) {
        searchVisit(child);
      }
    };
    for (const root of roots) {
      searchVisit(root);
    }
    return matches;
  }

  const activeDescendantMap = new WeakMap<OutlineTreeNode<T>, boolean>();
  const computeActiveSubtree = (node: OutlineTreeNode<T>): boolean => {
    let anyChildActive = false;
    for (const child of node.children) {
      if (computeActiveSubtree(child)) {
        anyChildActive = true;
      }
    }
    activeDescendantMap.set(node, anyChildActive);
    return (activeId !== null && node.item.id === activeId) || anyChildActive;
  };
  for (const root of roots) {
    computeActiveSubtree(root);
  }

  const rows: VisibleOutlineRow<T>[] = [];
  const visit = (node: OutlineTreeNode<T>) => {
    const hasChildren = node.children.length > 0;
    const isCollapsed = hasChildren && collapsedIds.has(node.item.id);
    const isActive = activeId !== null && node.item.id === activeId;
    const hasActiveDescendant = Boolean(isCollapsed && activeDescendantMap.get(node));

    rows.push({
      item: node.item,
      depth: node.depth,
      hasChildren,
      descendantCount: node.descendantCount,
      isCollapsed,
      isActive,
      hasActiveDescendant,
    });

    if (!isCollapsed) {
      for (const child of node.children) {
        visit(child);
      }
    }
  };

  for (const root of roots) {
    visit(root);
  }

  return rows;
}

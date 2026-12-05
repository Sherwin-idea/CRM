"use client";

import { useId, useMemo, useState, useTransition } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export type KanbanItem = { id: string; column: string; position: number };
export type KanbanColumn = { id: string; title: string; footer?: React.ReactNode; tone?: "default" | "success" | "muted" };

type Props<T extends KanbanItem> = {
  columns: KanbanColumn[];
  items: T[];
  renderCard: (item: T) => React.ReactNode;
  /** Saves the move. Return { error } to undo it on screen. */
  onMove: (id: string, column: string, position: number) => Promise<{ error: string } | void>;
  /** Shown under each column title (e.g. count and total value). */
  columnSummary?: (columnId: string, items: T[]) => React.ReactNode;
};

/**
 * A drag-and-drop board. Drop a card onto another card to place it just above that card,
 * or onto empty space in a column to put it at the bottom. Works with mouse and touch
 * (on phones: press and hold a card for a moment, then drag).
 */
export function Kanban<T extends KanbanItem>({ columns, items: initial, renderCard, onMove, columnSummary }: Props<T>) {
  const [items, setItems] = useState(initial);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [, start] = useTransition();
  const dndId = useId();
  // When the server sends fresh data (after a save or refresh), show it.
  const [lastInitial, setLastInitial] = useState(initial);
  if (initial !== lastInitial) {
    setLastInitial(initial);
    setItems(initial);
  }

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const byColumn = useMemo(() => {
    const map = new Map<string, T[]>(columns.map((c) => [c.id, []]));
    for (const it of items) map.get(it.column)?.push(it);
    for (const list of map.values()) list.sort((a, b) => a.position - b.position);
    return map;
  }, [items, columns]);

  const active = items.find((i) => i.id === activeId) ?? null;

  function handleEnd(e: DragEndEvent) {
    setActiveId(null);
    const dragged = items.find((i) => i.id === e.active.id);
    const overId = e.over?.id ? String(e.over.id) : null;
    if (!dragged || !overId || overId === dragged.id) return;

    let column: string;
    let position: number;
    if (overId.startsWith("col:")) {
      // Dropped on a column's empty space → bottom of that column.
      column = overId.slice(4);
      const list = (byColumn.get(column) ?? []).filter((i) => i.id !== dragged.id);
      position = list.length ? list[list.length - 1].position + 1 : 0;
    } else {
      // Dropped on a card → just above it.
      const target = items.find((i) => i.id === overId);
      if (!target) return;
      column = target.column;
      const list = (byColumn.get(column) ?? []).filter((i) => i.id !== dragged.id);
      const idx = list.findIndex((i) => i.id === target.id);
      const before = idx > 0 ? list[idx - 1].position : target.position - 2;
      position = (before + target.position) / 2;
    }
    if (column === dragged.column && position === dragged.position) return;

    const previous = items;
    setItems((cur) => cur.map((i) => (i.id === dragged.id ? { ...i, column, position } : i)));
    start(async () => {
      const r = await onMove(dragged.id, column, position);
      if (r?.error) {
        setItems(previous);
        toast.error(r.error);
      }
    });
  }

  return (
    <DndContext
      id={dndId} // stable id so server and browser HTML match (avoids a hydration warning)
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))}
      onDragCancel={() => setActiveId(null)}
      onDragEnd={handleEnd}
    >
      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0">
        {columns.map((col) => (
          <Column key={col.id} column={col} summary={columnSummary?.(col.id, byColumn.get(col.id) ?? [])}>
            {(byColumn.get(col.id) ?? []).map((it) => (
              <Card key={it.id} id={it.id} hidden={it.id === activeId}>
                {renderCard(it)}
              </Card>
            ))}
          </Column>
        ))}
      </div>
      <DragOverlay>{active ? <div className="rotate-2 cursor-grabbing opacity-90 shadow-lg">{renderCard(active)}</div> : null}</DragOverlay>
    </DndContext>
  );
}

function Column({ column, summary, children }: { column: KanbanColumn; summary?: React.ReactNode; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${column.id}` });
  return (
    <section
      ref={setNodeRef}
      className={cn(
        "flex w-72 shrink-0 snap-start flex-col gap-2 rounded-xl border bg-muted/40 p-2 transition-colors",
        isOver && "border-primary/60 bg-muted",
        column.tone === "success" && "bg-emerald-50/60 dark:bg-emerald-500/5",
      )}
    >
      <header className="px-1 pt-1">
        <h2 className="text-sm font-semibold">{column.title}</h2>
        {summary && <p className="text-xs text-muted-foreground">{summary}</p>}
      </header>
      <div className="flex min-h-24 flex-1 flex-col gap-2">{children}</div>
      {column.footer}
    </section>
  );
}

function Card({ id, hidden, children }: { id: string; hidden: boolean; children: React.ReactNode }) {
  const { setNodeRef: dragRef, attributes, listeners } = useDraggable({ id });
  const { setNodeRef: dropRef } = useDroppable({ id });
  return (
    <div
      ref={(node) => {
        dragRef(node);
        dropRef(node);
      }}
      {...attributes}
      {...listeners}
      className={cn("touch-manipulation outline-none", hidden && "opacity-30")}
    >
      {children}
    </div>
  );
}

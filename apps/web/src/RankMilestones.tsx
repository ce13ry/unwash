import { useLayoutEffect, useRef, useState } from 'react';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type Modifier,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Button } from './design/primitives';

type Milestone = { id: string; goal: string };

const instructions = {
  draggable:
    'To pick up a milestone, press Space or Enter. Use the arrow keys to move it. Press Space or Enter to drop it, or Escape to cancel.',
};
const autoScroll = { threshold: { x: 0, y: 0.2 } };
const verticalOnly: Modifier[] = [({ transform }) => ({ ...transform, x: 0 })];

export function RankMilestones({
  eligible,
  ranking,
  saving,
  dragging,
  onDraggingChange,
  onSubmit,
}: {
  eligible: Milestone[];
  ranking: string[] | null;
  saving: boolean;
  dragging: boolean;
  onDraggingChange: (dragging: boolean) => void;
  onSubmit: (ranking: string[]) => void;
}) {
  const goals = new Map(eligible.map(({ id, goal }) => [id, goal]));
  const [order, setOrder] = useState(ranking ?? Array.from(goals.keys()));
  const usedHandle = useRef<HTMLButtonElement>(null);
  const justPickedUp = useRef(false);
  const sensors = useSensors(
    // A tap or a small slip on the handle is not a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      scrollBehavior: 'auto',
    }),
  );

  // Moving a row in the page drops focus from the handle inside it.
  useLayoutEffect(() => {
    usedHandle.current?.focus();
    usedHandle.current = null;
  }, [order]);

  function describe(id: UniqueIdentifier, action: string, at = id) {
    const position = order.indexOf(String(at)) + 1;
    return `${goals.get(String(id))} ${action} position ${position} of ${order.length}.`;
  }

  function drop({ active, over, activatorEvent }: DragEndEvent) {
    onDraggingChange(false);
    if (!over || over.id === active.id) return;
    const { target } = activatorEvent;
    usedHandle.current =
      target instanceof Element ? target.closest('button') : null;
    setOrder(
      arrayMove(
        order,
        order.indexOf(String(active.id)),
        order.indexOf(String(over.id)),
      ),
    );
  }

  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      justPickedUp.current = true;
      return `Picked up. ${describe(active.id, 'At')}`;
    },
    onDragOver: ({ active, over }) => {
      // The first update repeats the starting position over the pickup message.
      const repeatsPickup = justPickedUp.current && over?.id === active.id;
      justPickedUp.current = false;
      return over && !repeatsPickup
        ? describe(active.id, 'Over', over.id)
        : undefined;
    },
    onDragEnd: ({ active, over }) =>
      describe(active.id, 'Moved to', (over ?? active).id),
    onDragCancel: ({ active }) => describe(active.id, 'Returned to'),
  };

  return (
    <div className="preference-form">
      {order.length > 1 ? (
        <>
          <p>Drag a milestone by its handle to change the order.</p>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            modifiers={verticalOnly}
            autoScroll={autoScroll}
            accessibility={{
              announcements,
              screenReaderInstructions: instructions,
            }}
            onDragStart={() => onDraggingChange(true)}
            onDragEnd={drop}
            onDragCancel={() => onDraggingChange(false)}
          >
            <SortableContext
              items={order}
              strategy={verticalListSortingStrategy}
            >
              {/* Safari hides an unmarked list from screen readers. */}
              <ol className="plan-rank" role="list">
                {order.map((id, index) => (
                  <SortableMilestone
                    key={id}
                    id={id}
                    goal={goals.get(id) ?? ''}
                    position={index + 1}
                    saving={saving}
                  />
                ))}
              </ol>
            </SortableContext>
          </DndContext>
        </>
      ) : order.length ? (
        <ol className="plan-rank" role="list">
          {order.map((id) => (
            <li key={id}>
              <span className="plan-rank-goal">{goals.get(id)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p>There are no milestones in this range.</p>
      )}
      <Button disabled={saving || dragging} onClick={() => onSubmit(order)}>
        {saving ? 'Saving…' : 'Save learning plan'}
      </Button>
    </div>
  );
}

function SortableMilestone({
  id,
  goal,
  position,
  saving,
}: {
  id: string;
  goal: string;
  position: number;
  saving: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: saving });
  return (
    <li
      ref={setNodeRef}
      className={isDragging ? 'plan-rank-dragged' : undefined}
      style={{
        // The library also scales rows, which would stretch longer goals.
        transform: transform
          ? `translate3d(0, ${transform.y}px, 0)`
          : undefined,
        transition,
      }}
    >
      <span className="plan-rank-position">{position}</span>
      <span className="plan-rank-goal">{goal}</span>
      <button
        {...attributes}
        {...listeners}
        ref={setActivatorNodeRef}
        type="button"
        className="plan-rank-handle"
        aria-label={`Reorder: ${goal}`}
        disabled={saving}
      >
        <span aria-hidden="true">⠿</span>
      </button>
    </li>
  );
}

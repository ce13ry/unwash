import { useLayoutEffect, useRef } from 'react';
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

export type Milestone = { id: string; goal: string };

const instructions = {
  draggable:
    'To pick up a milestone, press Space or Enter. Use the arrow keys to move it. Press Space or Enter to drop it, or Escape to cancel.',
};
const autoScroll = { threshold: { x: 0, y: 0.2 } };
const verticalOnly: Modifier[] = [({ transform }) => ({ ...transform, x: 0 })];

/** A list that learners reorder by dragging blocks or with the keyboard. */
export function MilestoneOrder({
  milestones,
  disabled,
  onDraggingChange,
  onReorder,
}: {
  milestones: Milestone[];
  disabled: boolean;
  onDraggingChange: (dragging: boolean) => void;
  onReorder: (milestones: Milestone[]) => void;
}) {
  const order = milestones.map(({ id }) => id);
  const goals = new Map(milestones.map(({ id, goal }) => [id, goal]));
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
  }, [milestones]);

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
    onReorder(
      arrayMove(
        milestones,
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

  if (milestones.length < 2)
    return (
      <ol className="plan-rank" role="list">
        {milestones.map(({ id, goal }) => (
          <li key={id}>
            <span className="plan-rank-goal">{goal}</span>
          </li>
        ))}
      </ol>
    );
  return (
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
        <SortableContext items={order} strategy={verticalListSortingStrategy}>
          {/* Safari hides an unmarked list from screen readers. */}
          <ol className="plan-rank" role="list">
            {milestones.map(({ id, goal }, index) => (
              <SortableMilestone
                key={id}
                id={id}
                goal={goal}
                position={index + 1}
                disabled={disabled}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
    </>
  );
}

function SortableMilestone({
  id,
  goal,
  position,
  disabled,
}: {
  id: string;
  goal: string;
  position: number;
  disabled: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled });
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
        disabled={disabled}
      >
        <span aria-hidden="true">⠿</span>
      </button>
    </li>
  );
}

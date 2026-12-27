import { useState } from 'react';
import { Button } from './design/primitives';
import { MilestoneOrder, type Milestone } from './MilestoneOrder';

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
  const [milestones, setMilestones] = useState(() =>
    ranking
      ? ranking.flatMap((id) => eligible.filter((item) => item.id === id))
      : eligible,
  );
  return (
    <div className="preference-form">
      {milestones.length ? (
        <MilestoneOrder
          milestones={milestones}
          disabled={saving}
          onDraggingChange={onDraggingChange}
          onReorder={setMilestones}
        />
      ) : (
        <p>There are no milestones in this range.</p>
      )}
      <Button
        disabled={saving || dragging}
        onClick={() => onSubmit(milestones.map(({ id }) => id))}
      >
        {saving ? 'Saving…' : 'Save learning plan'}
      </Button>
    </div>
  );
}

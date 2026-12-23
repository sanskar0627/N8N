"use client";

import { ArrowRightIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useEditor } from "@/features/editor/context";

export const NextStepButton = ({
  nodeId,
  onClose,
}: {
  nodeId: string;
  onClose: () => void;
}) => {
  const { getCanvas, openPicker } = useEditor();
  const [hasNextStep] = useState(() =>
    getCanvas().edges.some((edge) => edge.source === nodeId),
  );
  if (hasNextStep) {
    return (
      <Button type="button" onClick={onClose}>
        Done
      </Button>
    );
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={onClose}>
        Done
      </Button>
      <Button
        type="button"
        onClick={() => {
          onClose();
          openPicker({ sourceId: nodeId });
        }}
      >
        Add next step
        <ArrowRightIcon aria-hidden />
      </Button>
    </>
  );
};

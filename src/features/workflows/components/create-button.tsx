"use client";

import dynamic from "next/dynamic";
import { Suspense, useEffect, useState } from "react";
import { EntityCreateButton } from "@/components/entity-components";

const TemplateDialog = dynamic(() =>
  import("./template-picker").then((module) => module.TemplateDialog),
);

export const WorkflowsCreateButton = ({ disabled }: { disabled?: boolean }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsReady(true), 1_500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      <EntityCreateButton
        label="New workflow"
        onClick={() => {
          setIsReady(true);
          setIsOpen(true);
        }}
        disabled={disabled}
      />
      {isReady && (
        <Suspense fallback={null}>
          <TemplateDialog open={isOpen} onOpenChange={setIsOpen} />
        </Suspense>
      )}
    </>
  );
};

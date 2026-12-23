import { asRecord } from "@/features/executions/lib/record";
import {
  collectNodeTemplates,
  readTemplate,
} from "@/features/executions/lib/template-variables";
import { getStepVariable } from "@/features/executions/lib/variable-name";
import type {
  PlanConnection,
  PlanNode,
} from "@/features/executions/lib/workflow-plan";

const findUsedNames = (node: PlanNode) => {
  const names = new Set<string>();
  let usesEverything = false;

  for (const template of collectNodeTemplates(asRecord(node.data))) {
    try {
      const { references, readsWholeContext } = readTemplate(template);
      for (const { parts } of references) names.add(parts[0]);
      usesEverything ||= readsWholeContext;
    } catch {}
  }
  return { names, usesEverything };
};

export const findStepDependencies = (
  nodes: PlanNode[],
  connections: PlanConnection[],
) => {
  const incoming = new Map<string, Set<string>>(
    nodes.map(({ id }) => [id, new Set()]),
  );
  for (const { fromNodeId, toNodeId } of connections) {
    if (incoming.has(fromNodeId)) incoming.get(toNodeId)?.add(fromNodeId);
  }

  const earlierByName = new Map<string, string[]>();
  const earlierIds: string[] = [];
  const upstream = new Map<string, Set<string>>();
  const waitsFor = new Map<string, Set<string>>();
  const sees = new Map<string, Set<string>>();

  for (const node of nodes) {
    const parents = incoming.get(node.id) ?? new Set<string>();
    const ancestors = new Set(parents);
    for (const parent of parents) {
      for (const id of upstream.get(parent) ?? []) ancestors.add(id);
    }
    upstream.set(node.id, ancestors);

    const { names, usesEverything } = findUsedNames(node);
    const used = usesEverything
      ? earlierIds
      : [...names].flatMap((name) => earlierByName.get(name) ?? []);
    waitsFor.set(node.id, new Set([...parents, ...used]));
    sees.set(node.id, new Set([...ancestors, ...used]));

    earlierIds.push(node.id);
    const variable = getStepVariable(node);
    if (variable) {
      earlierByName.set(variable, [
        ...(earlierByName.get(variable) ?? []),
        node.id,
      ]);
    }
  }

  const read = (sets: Map<string, Set<string>>) => (nodeId: string) =>
    sets.get(nodeId) ?? new Set<string>();
  return { waitsFor: read(waitsFor), sees: read(sees) };
};

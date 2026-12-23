import type { AiModel, AiProviderId } from "../providers";
import { findModel, isFromVendor } from "./model-ids";

export type ModelGroup = { label: string; models: AiModel[] };

const SUGGESTED = "Suggested";

export const formatContext = (tokens: number | undefined) => {
  if (!tokens) return null;
  if (tokens < 1_000) return String(tokens);
  return tokens < 1_000_000
    ? `${Math.floor(tokens / 1_000)}K`
    : `${Math.floor(tokens / 100_000) / 10}M`;
};

const splitName = ({ id, name }: AiModel) => {
  const [maker, ...rest] = name.split(": ");
  if (rest.length > 0) return { maker, name: rest.join(": ") };
  const slug = id.replace(/^~/, "").split("/")[0];
  return { maker: slug.charAt(0).toUpperCase() + slug.slice(1), name };
};

const groupByMaker = (models: readonly AiModel[]): ModelGroup[] => {
  const groups = new Map<string, AiModel[]>();
  for (const model of models) {
    const { maker, name } = splitName(model);
    const group = groups.get(maker) ?? [];
    group.push({ ...model, name });
    groups.set(maker, group);
  }
  return [...groups]
    .map(([label, group]) => ({ label, models: group }))
    .sort((left, right) => left.label.localeCompare(right.label, "en"));
};

export const limitToVendor = (
  models: readonly AiModel[],
  vendor: AiProviderId | undefined,
) =>
  vendor
    ? models
        .filter(({ id }) => isFromVendor(id, vendor))
        .map((model) => ({ ...model, name: splitName(model).name }))
    : models;

export const pickSuggested = (
  models: readonly AiModel[],
  suggested: readonly AiModel[],
) =>
  suggested.flatMap(({ id }) => {
    const model = findModel(models, id);
    return model ? [model] : [];
  });

export const groupModels = (
  models: readonly AiModel[],
  suggested: readonly AiModel[],
  isMixed: boolean,
): ModelGroup[] => {
  const top = pickSuggested(models, suggested);
  const topIds = new Set(top.map(({ id }) => id));
  const others = models.filter(({ id }) => !topIds.has(id));
  return [
    { label: SUGGESTED, models: top },
    ...(isMixed
      ? groupByMaker(others)
      : [{ label: "All models", models: others }]),
  ].filter((group) => group.models.length > 0);
};

const simplify = (value: string) =>
  value.toLowerCase().replace(/[^\p{L}\p{N}.]+/gu, " ");

export const filterGroups = (
  groups: readonly ModelGroup[],
  search: string,
  isFreeOnly: boolean,
): ModelGroup[] => {
  const words = simplify(search).split(" ").filter(Boolean);
  if (words.length === 0 && !isFreeOnly) return [...groups];
  return groups
    .map(({ label, models }) => ({
      label,
      models: models.filter((model) => {
        if (isFreeOnly && !model.isFree) return false;
        const text = simplify(`${model.name} ${model.id} ${label}`);
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter((group) => group.models.length > 0);
};

export const chooseOfferedModel = (
  models: readonly AiModel[],
  preferred: string,
  suggested: readonly AiModel[],
): AiModel | undefined =>
  findModel(models, preferred) ??
  pickSuggested(models, suggested)[0] ??
  models[0];

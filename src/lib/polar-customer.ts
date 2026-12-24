import { isOwnerAccount } from "@/lib/owner-accounts";
import { polarClient } from "@/lib/polar";
import {
  createCustomerStateCache,
  type PlanLookup,
} from "@/lib/polar-state-cache";
import { hasTrial } from "@/lib/pro-trial";

export type PolarUser = {
  id: string;
  email: string;
  name?: string | null;
  emailVerified: boolean;
};

const isPolarNotFound = (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes("ResourceNotFound") ||
    message.includes('"detail":"Not found"')
  );
};

const isPolarEmailTaken = (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes("already exists") ||
    message.includes("PolarRequestValidationError")
  );
};

const findCustomerByEmail = async (email: string) => {
  const page = await polarClient.customers.list({
    email,
    limit: 1,
  });
  const items = "result" in page && page.result?.items ? page.result.items : [];

  return items[0] ?? null;
};

const getStateByCustomerId = (customerId: string) =>
  polarClient.customers.getState({ id: customerId });

const linkAndGetState = async (customerId: string, userId: string) => {
  try {
    await polarClient.customers.update({
      id: customerId,
      customerUpdate: { externalId: userId },
    });
    return await polarClient.customers.getStateExternal({
      externalId: userId,
    });
  } catch (error) {
    console.warn("[polar] customer link failed", error);
    return getStateByCustomerId(customerId);
  }
};

const FREE_PLAN_STATE = { id: null, activeSubscriptions: [] };

export const canAdoptCustomerByEmail = (user: { emailVerified: boolean }) =>
  user.emailVerified;

const adoptExistingCustomer = async (user: PolarUser) => {
  if (!canAdoptCustomerByEmail(user)) return FREE_PLAN_STATE;

  const existing = await findCustomerByEmail(user.email);
  if (!existing) return null;

  if (!existing.externalId || existing.externalId === user.id) {
    return linkAndGetState(existing.id, user.id);
  }

  return getStateByCustomerId(existing.id);
};

type CustomerState = Pick<
  Awaited<ReturnType<typeof polarClient.customers.getStateExternal>>,
  "activeSubscriptions"
> & { id: string | null };

const loadCustomerState = async (
  user: PolarUser,
): Promise<CustomerState | null> => {
  if (!process.env.POLAR_ACCESS_TOKEN) return null;

  try {
    return await polarClient.customers.getStateExternal({
      externalId: user.id,
    });
  } catch (error) {
    if (!isPolarNotFound(error)) {
      console.warn("[polar] customer state failed", error);
      return null;
    }
  }

  try {
    await polarClient.customers.create({
      email: user.email,
      name: user.name || user.email,
      externalId: user.id,
    });

    return await polarClient.customers.getStateExternal({
      externalId: user.id,
    });
  } catch (error) {
    if (!isPolarEmailTaken(error)) {
      console.warn("[polar] customer create failed", error);
      return null;
    }
  }

  try {
    return await adoptExistingCustomer(user);
  } catch (error) {
    console.warn("[polar] customer adopt failed", error);
    return null;
  }
};

export const hasActivePolarSubscription = (
  customer: Pick<CustomerState, "activeSubscriptions"> | null,
) => Boolean(customer?.activeSubscriptions?.length);

export const customerStates = createCustomerStateCache(
  loadCustomerState,
  hasActivePolarSubscription,
);

export const getPolarCustomerState = (user: PolarUser) =>
  customerStates.get(user);

export const hasActivePlan = async (
  user: PolarUser,
  lookup: PlanLookup = { recheckInactive: true },
): Promise<"active" | "inactive" | "unknown"> => {
  if (isOwnerAccount(user) || (await hasTrial(user.id))) return "active";
  if (!process.env.POLAR_ACCESS_TOKEN) return "inactive";

  const state = await customerStates.get(user, lookup);

  if (!state) return "unknown";
  return hasActivePolarSubscription(state) ? "active" : "inactive";
};

export const isConfirmedFree = async (user: PolarUser, lookup?: PlanLookup) =>
  Boolean(process.env.POLAR_ACCESS_TOKEN) &&
  (await hasActivePlan(user, lookup)) === "inactive";

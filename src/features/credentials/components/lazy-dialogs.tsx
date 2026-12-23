"use client";

import dynamic from "next/dynamic";
import { type ComponentProps, useEffect, useState } from "react";

const loadAddDialog = () => import("./add-credential-dialog");
const loadEditDialog = () => import("./edit-credential-dialog");

const AddDialog = dynamic(
  () => loadAddDialog().then((module) => module.AddCredentialDialog),
  { ssr: false },
);
const EditDialog = dynamic(
  () => loadEditDialog().then((module) => module.EditCredentialDialog),
  { ssr: false },
);

const WARM_UP_MS = 1_000;

export const useWarmCredentialDialogs = () => {
  useEffect(() => {
    const timer = setTimeout(() => {
      for (const load of [loadAddDialog, loadEditDialog])
        load().catch(() => {});
    }, WARM_UP_MS);
    return () => clearTimeout(timer);
  }, []);
};

const useWasOpened = (open: boolean) => {
  const [wasOpened, setWasOpened] = useState(open);
  if (open && !wasOpened) setWasOpened(true);
  return wasOpened || open;
};

export const LazyAddCredentialDialog = (
  props: ComponentProps<typeof AddDialog>,
) => (useWasOpened(props.open) ? <AddDialog {...props} /> : null);

export const LazyEditCredentialDialog = (
  props: ComponentProps<typeof EditDialog>,
) => (useWasOpened(props.open) ? <EditDialog {...props} /> : null);

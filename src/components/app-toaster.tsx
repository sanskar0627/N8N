"use client";

import { Toaster } from "sonner";

const BELOW_PAGE_ACTIONS = { top: 104 };

export const AppToaster = () => (
  <Toaster
    position="top-right"
    offset={BELOW_PAGE_ACTIONS}
    mobileOffset={BELOW_PAGE_ACTIONS}
  />
);

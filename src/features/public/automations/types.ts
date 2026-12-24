export type Change = { title: string; text: string };

export type AutomationContent = {
  slug: string;
  title: string;
  description: string;
  answer: string;
  whenToUse: string[];
  stepNotes: Record<string, string>;
  personalize?: string;
  tryIt: string;
  changes: Change[];
  goodToKnow: string[];
  related: string[];
};

export type AutomationLibrary = Record<string, AutomationContent>;

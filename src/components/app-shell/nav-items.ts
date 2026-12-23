import {
  FolderOpenIcon,
  HistoryIcon,
  HomeIcon,
  KeyIcon,
  LayoutTemplateIcon,
} from "lucide-react";

export const NAV_ITEMS = [
  { title: "Home", icon: HomeIcon, url: "/home" },
  { title: "Workflows", icon: FolderOpenIcon, url: "/workflows" },
  { title: "Templates", icon: LayoutTemplateIcon, url: "/templates" },
  { title: "Credentials", icon: KeyIcon, url: "/credentials" },
  { title: "Runs", icon: HistoryIcon, url: "/executions" },
];

"use client";

import React from "react";
import { Menu } from "lucide-react";
import { useTranslation } from "@/context";
import styles from "./Topbar.module.css";

export interface TopbarProps {
  onToggleSidebar: () => void;
  isSidebarCollapsed: boolean;
}

/** Only a menu button, shown on small screens where the sidebar is hidden. */
export function Topbar({ onToggleSidebar, isSidebarCollapsed }: TopbarProps) {
  const { t } = useTranslation();
  return (
    <header className={styles.topbar}>
      <button
        type="button"
        className={styles.hamburgerBtn}
        onClick={onToggleSidebar}
        aria-label={t("nav.toggleMenu")}
        aria-expanded={!isSidebarCollapsed}
      >
        <Menu size={19} />
      </button>
    </header>
  );
}

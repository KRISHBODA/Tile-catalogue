"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Grid2X2,
  BookOpen,
  History,
  Layers,
  LogOut,
  Menu,
  FileText,
  Users,
  Presentation,
} from "lucide-react";
import { useAuth, useTranslation } from "@/context";
import { usePdfBasket } from "@/features/catalogue";
import { APP_ROUTES } from "@/constants/routes.constants";
import styles from "./Sidebar.module.css";

export interface SidebarProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const path = usePathname();
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const basket = usePdfBasket();
  const basketCount = basket.ids.length;
  const basketLabel = t("nav.pdfBasketCount", { count: basketCount });

  const navItems = [
    {
      label: t("nav.productManager") || "Product Manager",
      href: "/products",
      icon: Grid2X2,
      badge: null,
    },
    {
      label: t("nav.clients"),
      href: APP_ROUTES.CLIENTS,
      icon: Users,
      badge: null,
    },
    {
      label: t("nav.showroom"),
      href: APP_ROUTES.SHOWROOM,
      icon: Presentation,
      badge: null,
    },
    {
      label: t("nav.catalogueBuilder") || "Catalogue Builder",
      href: "/catalogues/builder",
      icon: Layers,
      badge: null,
    },
    {
      label: t("nav.catalogueHistory") || "Catalogue History",
      href: "/catalogues/history",
      icon: History,
      badge: null,
    },
  ];

  const userInitials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "SA";

  return (
    <>
      {isMobileOpen && <div className={styles.overlay} onClick={onCloseMobile} />}

      <aside
        className={`${styles.sidebar} ${isCollapsed ? styles.collapsed : ""} ${
          isMobileOpen ? styles.mobileOpen : ""
        }`}
      >
        {/* Header / Brand with 3-Horizontal Lines Menu Button */}
        <div
          className={`${styles.header} ${isCollapsed ? styles.headerCollapsed : ""}`}
        >
          {isCollapsed ? (
            <button
              type="button"
              className={styles.hamburgerBtnRail}
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <Menu size={20} />
            </button>
          ) : (
            <>
              <Link
                href="/products"
                className={styles.brand}
                onClick={onCloseMobile}
              >
                <div className={styles.logoIcon}>
                  <Layers size={26} />
                </div>

                <div className={styles.brandText}>
                  <span className={styles.brandName}>Tile Catalogue</span>
                  <span className={styles.brandSub}>THE MATERIAL WORKSPACE</span>
                </div>
              </Link>

              {/* 3 Horizontal Lines Toggle Button inside Left Sidebar Header */}
              <button
                type="button"
                className={styles.hamburgerBtn}
                onClick={onToggleCollapse}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
              >
                <Menu size={18} />
              </button>
            </>
          )}
        </div>

        {/* Navigation Section */}
        <div className={styles.navScroll}>
          <div className={styles.sectionLabel}>
            {isCollapsed ? "•••" : "WORKSPACE"}
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = path === item.href;

            return (
              <Link
                key={item.label}
                href={item.href}
                onClick={onCloseMobile}
                className={`${styles.navItem} ${isActive ? styles.active : ""}`}
                title={isCollapsed ? item.label : undefined}
              >
                <span className={styles.navIcon}>
                  <Icon size={20} />
                </span>

                {!isCollapsed && (
                  <>
                    <span className={styles.navLabel}>{item.label}</span>
                    {item.badge && (
                      <span className={styles.badgeSoon}>{item.badge}</span>
                    )}
                  </>
                )}
              </Link>
            );
          })}
        </div>

        {/* Footer: User Profile + Bottom Left Sign Out Button */}
        <div className={styles.footer}>
          {/* Designs ticked in the Product list wait here until the catalogue is built. */}
          <Link
            href={APP_ROUTES.CATALOGUES.BUILDER}
            onClick={onCloseMobile}
            className={`${styles.createPdfButton} ${basketCount ? styles.createPdfReady : ""}`}
            aria-label={`${t("nav.createPdf")} · ${basketLabel}`}
            title={basketLabel}
          >
            <FileText size={16} />
            {!isCollapsed && <span className={styles.createPdfText}>{t("nav.createPdf")}</span>}
            {basketCount > 0 && <span className={styles.createPdfCount}>{basketCount}</span>}
          </Link>

          <div className={styles.userCard}>
            <div className={styles.avatar}>
              <span>{userInitials}</span>
            </div>

            {!isCollapsed && (
              <div className={styles.userInfo}>
                <span className={styles.userName}>
                  {user?.name || "Super Admin"}
                </span>
                <span className={styles.userRole}>
                  {user?.role?.name || "SUPER ADMIN"}
                </span>
              </div>
            )}
          </div>

          {/* Left-Bottom Sign Out Button */}
          <button
            type="button"
            className={styles.signOutButton}
            onClick={logout}
            aria-label={t("auth.logout")}
            title={t("auth.logout")}
          >
            <LogOut size={16} />
            {!isCollapsed && (
              <span className={styles.signOutText}>{t("auth.logout")}</span>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}

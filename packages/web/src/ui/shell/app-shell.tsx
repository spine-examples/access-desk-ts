/*
 * Copyright 2026 CodeMatters, Lda.
 *
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file
 * except in compliance with the License. You may obtain a copy of the License at
 *
 * https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND,
 * either express or implied. See the License for the specific language governing permissions
 * and limitations under the License.
 */

import { useState, type ReactElement, type ReactNode } from "react";
import { ScrollRestoration, useLocation } from "react-router";
import { PhoneMenu } from "./phone-menu.js";
import type { Destination, Account } from "./shell-types.js";
import { SideNav } from "./side-nav.js";
import { TopBar } from "./top-bar.js";
import styles from "./shell.module.css";

/** The place in the browser's storage that remembers whether the menu is collapsed. */
const COLLAPSED = "access-desk.menu-collapsed";

/** The props of the frame around the pages of a signed-in person. */
interface AppShellProps {
  /** The pages the menu leads to. */
  readonly destinations: readonly Destination[];
  /** The account of the signed-in person. */
  readonly account: Account;
  /** The alert above the workspace, when there is one. */
  readonly alert?: ReactNode;
  /** Signs the person out. */
  readonly onSignOut: () => void;
  /** The page and its side panel. */
  readonly children: ReactNode;
}

/**
 * Draws the frame around the pages of a signed-in person: the top bar, the menu, and the workspace.
 *
 * The workspace holds the page's surface and the side sheet next to it, or
 * the sheet over the whole screen where the two do not fit side by side. On
 * a wide screen the menu stays at the side, as tall as the screen, and
 * collapses to its pictures; the top bar and the menu stay in place, and
 * the workspace scrolls alone. On a phone the menu opens over the page from
 * the top bar. An alert, when there is one, shows above the workspace on
 * every screen.
 *
 * Each page starts at its top. On a phone the browser's back button also
 * returns to the place the person left on a page.
 */
export function AppShell({
  destinations,
  account,
  alert,
  onSignOut,
  children,
}: AppShellProps): ReactElement {
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [menuOpen, setMenuOpen] = useState(false);
  const toggle = () => {
    const next = !collapsed;
    writeCollapsed(next);
    setCollapsed(next);
  };
  return (
    <div className={styles.frame}>
      <TopBar
        account={account}
        onSignOut={onSignOut}
        onOpenMenu={() => {
          setMenuOpen(true);
        }}
      />
      {alert === undefined ? null : <div className={styles.alert}>{alert}</div>}
      <div className={styles.body}>
        <SideNav destinations={destinations} collapsed={collapsed} onToggle={toggle} />
        {/* The workspace scrolls alone on a wide screen, so each page has a workspace of its own. */}
        <div key={pathname} className={styles.workspace}>
          {children}
        </div>
      </div>
      <PhoneMenu
        open={menuOpen}
        destinations={destinations}
        account={account}
        onClose={() => {
          setMenuOpen(false);
        }}
      />
      <ScrollRestoration />
    </div>
  );
}

/** Reads whether the person collapsed the menu the last time. */
function readCollapsed(): boolean {
  return localStorage.getItem(COLLAPSED) === "true";
}

/** Remembers whether the person collapsed the menu. */
function writeCollapsed(collapsed: boolean): void {
  localStorage.setItem(COLLAPSED, String(collapsed));
}

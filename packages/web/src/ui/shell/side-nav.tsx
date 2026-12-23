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

import type { ReactElement } from "react";
import { Classes } from "../classes.js";
import { Icon } from "../icon/icon.js";
import { NavItem } from "./nav-item.js";
import type { Destination } from "./shell-types.js";
import styles from "./shell.module.css";

/** The props of the menu at the side of a wide screen. */
interface SideNavProps {
  /** The pages the menu leads to. */
  readonly destinations: readonly Destination[];
  /** Whether the menu is collapsed to its pictures. */
  readonly collapsed: boolean;
  /** Collapses the menu, or expands it again. */
  readonly onToggle: () => void;
}

/**
 * Draws the menu at the side of a wide screen, expanded or collapsed to its pictures.
 *
 * The pictures stay in place either way. The menu narrows to them, and its
 * edge cuts off the names of its pages.
 */
export function SideNav({ destinations, collapsed, onToggle }: SideNavProps): ReactElement {
  return (
    <div className={Classes.join(styles.drawer, collapsed && styles.drawerCollapsed)}>
      <nav aria-label="Main" className={styles.navigation}>
        {destinations.map((destination) => (
          <NavItem key={destination.to} destination={destination} collapsed={collapsed} />
        ))}
      </nav>
      <button
        type="button"
        className={Classes.join(styles.item, styles.collapse)}
        aria-label={collapsed ? "Expand the menu" : undefined}
        aria-expanded={!collapsed}
        onClick={onToggle}
      >
        <Icon name={collapsed ? "expand" : "collapse"} size={22} />
        <span className={styles.itemLabel}>Collapse menu</span>
      </button>
    </div>
  );
}

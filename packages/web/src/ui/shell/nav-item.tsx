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

import { useRef, useState, type ReactElement } from "react";
import { NavLink } from "react-router";
import { Classes } from "../classes.js";
import { Floating } from "../floating/floating.js";
import type { AnchorPlacement } from "../floating/use-anchor-position.js";
import { Icon } from "../icon/icon.js";
import type { Destination } from "./shell-types.js";
import styles from "./shell.module.css";

/** The place of the name of a page in the collapsed menu: beside its picture. */
const BESIDE: AnchorPlacement = { side: "beside" };

/** The props of one page of the menu. */
interface NavItemProps {
  /** The page. */
  readonly destination: Destination;
  /** Whether the menu is collapsed to its pictures. */
  readonly collapsed?: boolean;
  /** Takes the person following the link to the page. */
  readonly onFollow?: () => void;
}

/**
 * Draws one page of the menu: its picture and its name.
 *
 * In the collapsed menu the name hides, and shows beside the picture while
 * the pointer rests on it or it has the keyboard focus.
 */
export function NavItem({ destination, collapsed = false, onFollow }: NavItemProps): ReactElement {
  const link = useRef<HTMLAnchorElement>(null);
  const [pointed, setPointed] = useState(false);
  const show = () => {
    setPointed(true);
  };
  const hide = () => {
    setPointed(false);
  };
  return (
    <>
      <NavLink
        ref={link}
        to={destination.to}
        end={destination.to === "/"}
        aria-label={collapsed ? destination.label : undefined}
        className={({ isActive }) => Classes.join(styles.item, isActive && styles.current)}
        onPointerEnter={show}
        onPointerLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={() => {
          hide();
          onFollow?.();
        }}
      >
        <Icon name={destination.icon} size={22} />
        <span className={styles.itemLabel}>{destination.label}</span>
        {destination.count === undefined || destination.count === 0 ? null : (
          <span className={styles.itemCount}>{destination.count}</span>
        )}
      </NavLink>
      {collapsed && pointed ? (
        <Floating anchor={link} placement={BESIDE} aria-hidden="true" className={styles.nameBeside}>
          {destination.label}
        </Floating>
      ) : null}
    </>
  );
}

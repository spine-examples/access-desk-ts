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

import { useEffect, useEffectEvent, useState, type ReactElement } from "react";
import { BrandMark } from "../icon/brand-mark.js";
import { Button } from "../button/button.js";
import { Classes } from "../classes.js";
import { useModalDialog } from "../dialog/use-modal-dialog.js";
import { Icon } from "../icon/icon.js";
import { NavItem } from "./nav-item.js";
import type { Destination, Account } from "./shell-types.js";
import styles from "./shell.module.css";

/** The time the menu on a phone takes to slide out, in milliseconds, as its style draws it. */
const MENU_LEAVING_MS = 220;

/** The props of the menu that opens over the page on a phone. */
interface PhoneMenuProps {
  /** Whether the menu is open. */
  readonly open: boolean;
  /** The pages the menu leads to. */
  readonly destinations: readonly Destination[];
  /** The account of the signed-in person. */
  readonly account: Account;
  /** Closes the menu, once it has slid out. */
  readonly onClose: () => void;
}

/**
 * Draws the menu that opens over the page on a phone.
 *
 * It slides in from the side, and slides out when the person follows a
 * link, presses Escape, or taps beside it. A tap on the empty part of the
 * menu keeps it open. Its head names the organization the person works in.
 */
export function PhoneMenu({ open, destinations, account, onClose }: PhoneMenuProps): ReactElement {
  const dialog = useModalDialog(open);
  const [leaving, setLeaving] = useState(false);
  const slidOut = useEffectEvent(() => {
    onClose();
  });
  useEffect(() => {
    if (!leaving) {
      return undefined;
    }
    const timer = setTimeout(() => {
      slidOut();
    }, MENU_LEAVING_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [leaving]);
  const close = () => {
    if (!open || leaving) {
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onClose();
      return;
    }
    setLeaving(true);
  };
  return (
    <dialog
      ref={dialog}
      aria-label="Main menu"
      className={Classes.join(styles.phoneMenu, leaving && styles.phoneMenuLeaving)}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          close();
        }
      }}
      onCancel={(event) => {
        if (event.target === event.currentTarget) {
          event.preventDefault();
          close();
        }
      }}
      onClose={(event) => {
        if (event.target !== event.currentTarget) {
          return;
        }
        setLeaving(false);
        // The browser may close the menu on Escape while the page still holds it open.
        if (open) {
          onClose();
        }
      }}
    >
      <div className={styles.phoneMenuInner}>
        <div className={styles.phoneMenuHeader}>
          <BrandMark size={32} />
          <span className={styles.phoneMenuName}>Access Desk</span>
          <Button look="round" aria-label="Close the menu" onClick={close}>
            <Icon name="close" size={22} />
          </Button>
        </div>
        <p className={styles.phoneMenuOrganization}>{account.organization}</p>
        <nav aria-label="Main" className={styles.navigation}>
          {destinations.map((destination) => (
            <NavItem key={destination.to} destination={destination} onFollow={close} />
          ))}
        </nav>
      </div>
    </dialog>
  );
}

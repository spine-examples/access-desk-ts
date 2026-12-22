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
import { Link } from "react-router";
import { BrandMark } from "../icon/brand-mark.js";
import { Button } from "../button/button.js";
import { Icon } from "../icon/icon.js";
import { AccountMenu } from "./account-menu.js";
import type { Account } from "./shell-types.js";
import styles from "./shell.module.css";

/** The props of the bar above the page. */
interface TopBarProps {
  /** The account of the signed-in person. */
  readonly account: Account;
  /** Signs the person out. */
  readonly onSignOut: () => void;
  /** Opens the menu over the page on a phone. */
  readonly onOpenMenu: () => void;
}

/** Draws the bar above the page: the name of the application and the account. */
export function TopBar({ account, onSignOut, onOpenMenu }: TopBarProps): ReactElement {
  return (
    <header className={styles.topBar}>
      <div className={styles.start}>
        <Button
          look="round"
          className={styles.phoneOnly}
          aria-label="Open the menu"
          onClick={onOpenMenu}
        >
          <Icon name="panel" size={22} />
        </Button>
        <Link to="/" className={styles.brand}>
          <BrandMark size={32} />
          <span className={styles.brandName}>Access Desk</span>
        </Link>
      </div>
      <div className={styles.account}>
        <span className={styles.organization}>{account.organization}</span>
        <AccountMenu account={account} onSignOut={onSignOut} />
      </div>
    </header>
  );
}

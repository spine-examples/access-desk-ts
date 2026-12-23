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

import { useId, type ReactElement } from "react";
import { Button } from "../button/button.js";
import { AccountAvatar } from "./account-avatar.js";
import type { Account } from "./shell-types.js";
import styles from "./shell.module.css";

/** The props of the menu of the person's account. */
interface AccountMenuProps {
  /** The account of the signed-in person. */
  readonly account: Account;
  /** Signs the person out. */
  readonly onSignOut: () => void;
}

/**
 * Draws the picture of the person's account, and the menu it opens: the name, the email, and signing out.
 *
 * The menu floats under the top bar and closes on Escape or on a click beside it.
 */
export function AccountMenu({ account, onSignOut }: AccountMenuProps): ReactElement {
  const menu = useId();
  return (
    <>
      <Button
        look="round"
        popoverTarget={menu}
        aria-label={`Account of ${account.name}, ${account.email}`}
      >
        <AccountAvatar account={account} />
      </Button>
      <div id={menu} popover="auto" className={styles.menu}>
        <p className={styles.menuName}>{account.name}</p>
        <p className={styles.menuEmail}>{account.email}</p>
        <Button look="outlined" onClick={onSignOut}>
          Sign out
        </Button>
      </div>
    </>
  );
}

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

import { useState, type ReactElement } from "react";
import type { Account } from "./shell-types.js";
import styles from "./shell.module.css";

/** The props of the picture of the person's account. */
interface AccountAvatarProps {
  /** The account of the signed-in person. */
  readonly account: Account;
}

/**
 * Draws the picture of the person's account.
 *
 * Without a picture, or when it does not load, it draws the initials of the
 * person's name instead. The picture is asked for without the address of
 * the page.
 */
export function AccountAvatar({ account }: AccountAvatarProps): ReactElement {
  const [broken, setBroken] = useState<string>();
  const { picture } = account;
  return (
    <span className={styles.avatar}>
      {picture === undefined || picture === broken ? (
        initialsOf(account.name)
      ) : (
        <img
          src={picture}
          alt=""
          width={36}
          height={36}
          referrerPolicy="no-referrer"
          onError={() => {
            setBroken(picture);
          }}
        />
      )}
    </span>
  );
}

/** Finds the initials of a name, for the picture of the account. */
function initialsOf(name: string): string {
  const initials = name
    .split(/\s+/u)
    .filter((part) => part !== "")
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase())
    .join("");
  return initials === "" ? "?" : initials;
}
